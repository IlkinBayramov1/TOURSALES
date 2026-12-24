import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES, ADMIN_STAFF_ROLES, isAdminStaffRole } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import notificationsService from '../notifications/notifications.service.js';
import { ledgerService } from '../finance/ledger.service.js';
import {
  REQUESTER_TYPES,
  TURN_OWNERS,
  TICKET_STATUSES,
  normalizeDepartment,
  isClosedTicketStatus,
  getDefaultDepartmentsConfig,
} from './tickets.constants.js';
import {
  SUMMARY_REF_SELECT,
  assertTicketParticipant,
  computeFirstResponseDueAt,
  getOrCreateSupportSettings,
  parseSupportDepartments,
  recordSupportAudit,
  serializeTicket,
} from './tickets.helpers.js';

const requireLeadOrSuperAdmin = (user) => {
  if (!user || (user.role !== ROLES.SUPERADMIN && user.role !== ROLES.SUPPORT_LEAD)) {
    throw ApiError.forbidden('Bu əməliyyat yalnız Support Rəhbəri və ya SuperAdmin üçün icazəlidir.');
  }
};

const requireSuperAdminOnly = (user) => {
  if (!user || user.role !== ROLES.SUPERADMIN) {
    throw ApiError.forbidden('Bu əməliyyat yalnız SuperAdmin üçün icazəlidir.');
  }
};

class TicketsAdminService {
  // ---------------- Settings & Departments (Yalnız SuperAdmin dəyişir) ----------------
  async getSupportSettings(currentUser) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti ayarları oxuya bilər.');
    }
    const s = await getOrCreateSupportSettings();
    let departmentsConfig = getDefaultDepartmentsConfig();
    if (s.departmentsConfigJson) {
      try {
        const parsed = JSON.parse(s.departmentsConfigJson);
        if (parsed && typeof parsed === 'object') {
          departmentsConfig = parsed;
        }
      } catch {
        // default
      }
    }
    return {
      ...s,
      departmentsConfig,
    };
  }

  async updateSupportSettings(currentUser, payload = {}) {
    requireSuperAdminOnly(currentUser);
    const existing = await getOrCreateSupportSettings();

    const data = {
      updatedById: currentUser.id,
    };

    const numFields = [
      ['urgentSlaHours', 1, 168],
      ['highSlaHours', 1, 168],
      ['mediumSlaHours', 1, 336],
      ['lowSlaHours', 1, 720],
      ['autoWarnDays', 1, 30],
      ['autoCloseDays', 1, 30],
      ['autoUrgentBeforeDepartureHours', 1, 168],
    ];

    for (const [field, minVal, maxVal] of numFields) {
      if (payload[field] !== undefined) {
        const val = Number(payload[field]);
        if (!Number.isFinite(val) || val < minVal || val > maxVal) {
          throw ApiError.badRequest(`${field} dəyəri ${minVal} ilə ${maxVal} arasında olmalıdır.`);
        }
        data[field] = Math.round(val);
      }
    }

    if (payload.departmentsConfig !== undefined) {
      data.departmentsConfigJson =
        typeof payload.departmentsConfig === 'string'
          ? payload.departmentsConfig
          : JSON.stringify(payload.departmentsConfig);
    }

    const updated = await prisma.supportSetting.update({
      where: { id: 'DEFAULT' },
      data,
    });

    await recordSupportAudit({
      ticketId: 'SETTINGS-DEFAULT',
      action: 'SUPPORT_SETTINGS_UPDATED',
      performedByUser: currentUser,
      oldValues: existing,
      newValues: updated,
    });

    return this.getSupportSettings(currentUser);
  }

  // ---------------- Staff Management (İşçilər — Yalnız SuperAdmin dəyişir) ----------------
  async listSupportStaff(currentUser, { minimalForAssign = false } = {}) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti işçi siyahısını görə bilər.');
    }
    if (!minimalForAssign) {
      requireSuperAdminOnly(currentUser);
    } else if (currentUser.role === ROLES.SUPPORT_AGENT) {
      throw ApiError.forbidden('Bilet təyin etmə yalnız Rəhbər və SuperAdmin üçün icazəlidir.');
    }

    const staff = await prisma.user.findMany({
      where: {
        role: { in: ADMIN_STAFF_ROLES },
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        role: true,
        status: true,
        supportDepartments: true,
        refundApprovalLimit: true,
        lastLoginAt: true,
        createdAt: true,
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'asc' }],
    });

    return staff.map((u) => ({
      ...u,
      supportDepartmentsList: parseSupportDepartments(u.supportDepartments),
      refundApprovalLimit:
        u.refundApprovalLimit !== null && u.refundApprovalLimit !== undefined
          ? Number(u.refundApprovalLimit)
          : null,
    }));
  }

  async createSupportStaff(currentUser, payload = {}) {
    requireSuperAdminOnly(currentUser);
    const { name, email, password, role, supportDepartments, refundApprovalLimit } = payload;

    if (!name || !String(name).trim() || !email || !String(email).trim() || !password || String(password).length < 6) {
      throw ApiError.badRequest('Ad, e-poçt və minimum 6 simvollu şifrə daxil edilməlidir.');
    }

    const allowedRoles = [ROLES.SUPPORT_AGENT, ROLES.SUPPORT_LEAD, ROLES.SUPERADMIN];
    if (!allowedRoles.includes(role)) {
      throw ApiError.badRequest('Rol yalnız SupportAgent, SupportLead və ya SuperAdmin ola bilər.');
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw ApiError.badRequest('Bu e-poçt ünvanı artıq sistemdə mövcuddur.');
    }

    const hashedPassword = await bcrypt.hash(String(password), 10);
    const userId = await generateUniqueId('U', 'user');
    const parsedDepts = parseSupportDepartments(supportDepartments);

    const created = await prisma.user.create({
      data: {
        id: userId,
        name: String(name).trim(),
        email: normalizedEmail,
        password: hashedPassword,
        hashAlgorithm: 'BCRYPT',
        role,
        status: 'Active',
        supportDepartments: role === ROLES.SUPPORT_AGENT ? JSON.stringify(parsedDepts) : null,
        refundApprovalLimit:
          role === ROLES.SUPPORT_LEAD && refundApprovalLimit !== undefined && refundApprovalLimit !== '' && refundApprovalLimit !== null
            ? Number(refundApprovalLimit)
            : null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        supportDepartments: true,
        refundApprovalLimit: true,
        createdAt: true,
      },
    });

    await recordSupportAudit({
      ticketId: `STAFF-${created.id}`,
      action: 'SUPPORT_STAFF_CREATED',
      performedByUser: currentUser,
      newValues: { id: created.id, email: created.email, role: created.role, departments: parsedDepts },
    });

    return {
      ...created,
      supportDepartmentsList: parseSupportDepartments(created.supportDepartments),
      refundApprovalLimit: created.refundApprovalLimit ? Number(created.refundApprovalLimit) : null,
    };
  }

  async updateSupportStaff(currentUser, staffId, payload = {}) {
    requireSuperAdminOnly(currentUser);
    const target = await prisma.user.findUnique({ where: { id: staffId } });
    if (!target || target.deletedAt || !isAdminStaffRole(target.role)) {
      throw ApiError.notFound('Support əməkdaşı tapılmadı.');
    }

    const data = {};
    if (payload.name !== undefined && String(payload.name).trim()) {
      data.name = String(payload.name).trim();
    }
    if (payload.status && ['Active', 'Suspended'].includes(payload.status)) {
      if (target.id === currentUser.id && payload.status === 'Suspended') {
        throw ApiError.badRequest('Öz hesabınızı dayandıra bilməzsiniz.');
      }
      data.status = payload.status;
    }
    if (payload.role && [ROLES.SUPPORT_AGENT, ROLES.SUPPORT_LEAD, ROLES.SUPERADMIN].includes(payload.role)) {
      if (target.id === currentUser.id && payload.role !== ROLES.SUPERADMIN) {
        throw ApiError.badRequest('Öz SuperAdmin rolunuzu aşağı sala bilməzsiniz.');
      }
      data.role = payload.role;
    }
    const effectiveRole = data.role || target.role;
    if (payload.supportDepartments !== undefined) {
      data.supportDepartments =
        effectiveRole === ROLES.SUPPORT_AGENT
          ? JSON.stringify(parseSupportDepartments(payload.supportDepartments))
          : null;
    }
    if (payload.refundApprovalLimit !== undefined) {
      data.refundApprovalLimit =
        effectiveRole === ROLES.SUPPORT_LEAD &&
        payload.refundApprovalLimit !== '' &&
        payload.refundApprovalLimit !== null
          ? Number(payload.refundApprovalLimit)
          : null;
    }
    if (payload.password && String(payload.password).length >= 6) {
      data.password = await bcrypt.hash(String(payload.password), 10);
      data.hashAlgorithm = 'BCRYPT';
    }

    const updated = await prisma.user.update({
      where: { id: staffId },
      data,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        supportDepartments: true,
        refundApprovalLimit: true,
      },
    });

    await recordSupportAudit({
      ticketId: `STAFF-${staffId}`,
      action: 'SUPPORT_STAFF_UPDATED',
      performedByUser: currentUser,
      oldValues: {
        role: target.role,
        status: target.status,
        departments: parseSupportDepartments(target.supportDepartments),
        refundApprovalLimit: target.refundApprovalLimit ? Number(target.refundApprovalLimit) : null,
      },
      newValues: {
        role: updated.role,
        status: updated.status,
        departments: parseSupportDepartments(updated.supportDepartments),
        refundApprovalLimit: updated.refundApprovalLimit ? Number(updated.refundApprovalLimit) : null,
      },
    });

    return {
      ...updated,
      supportDepartmentsList: parseSupportDepartments(updated.supportDepartments),
      refundApprovalLimit: updated.refundApprovalLimit ? Number(updated.refundApprovalLimit) : null,
    };
  }

  // ---------------- Global Support Canned Responses ----------------
  async listCannedResponses(currentUser) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti hazır cavabları görə bilər.');
    }
    return prisma.supportCannedResponse.findMany({
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async createCannedResponse(currentUser, { title, shortcut, content, department = null }) {
    requireSuperAdminOnly(currentUser);
    if (!title || !String(title).trim() || !content || !String(content).trim()) {
      throw ApiError.badRequest('Başlıq və şablon mətni tələb olunur.');
    }
    const id = await generateUniqueId('SCR', 'supportCannedResponse');
    const created = await prisma.supportCannedResponse.create({
      data: {
        id,
        title: String(title).trim(),
        shortcut: shortcut ? String(shortcut).trim() : null,
        content: String(content).trim(),
        department: department ? String(department).trim().toUpperCase() : null,
        createdById: currentUser.id,
      },
    });
    await recordSupportAudit({
      ticketId: `CANNED-${created.id}`,
      action: 'CANNED_RESPONSE_CREATED',
      performedByUser: currentUser,
      newValues: { title: created.title, department: created.department },
    });
    return created;
  }

  async deleteCannedResponse(currentUser, id) {
    requireSuperAdminOnly(currentUser);
    const existing = await prisma.supportCannedResponse.findUnique({ where: { id } });
    if (!existing) throw ApiError.notFound('Hazır cavab şablonu tapılmadı.');
    await prisma.supportCannedResponse.delete({ where: { id } });
    await recordSupportAudit({
      ticketId: `CANNED-${id}`,
      action: 'CANNED_RESPONSE_DELETED',
      performedByUser: currentUser,
      oldValues: { title: existing.title },
    });
    return { deleted: true };
  }

  // ---------------- Ticket Operations ----------------
  async assignTicket(ticketId, currentUser, assigneeId) {
    requireLeadOrSuperAdmin(currentUser);
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Bilet tapılmadı.');
    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı bilet yenidən təyin edilə bilməz.');
    }

    const assignee = await prisma.user.findUnique({ where: { id: assigneeId } });
    if (!assignee || assignee.deletedAt || assignee.status === 'Suspended' || !isAdminStaffRole(assignee.role)) {
      throw ApiError.badRequest('Etibarlı aktiv Support işçisi seçin.');
    }

    const now = new Date();
    const shouldMoveToInProgress = [
      TICKET_STATUSES.OPEN,
      TICKET_STATUSES.CUSTOMER_REPLY,
      TICKET_STATUSES.AGENCY_REPLY,
    ].includes(ticket.status);

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        assignedAdminId: assignee.id,
        claimedAt: ticket.claimedAt || now,
        status: shouldMoveToInProgress ? TICKET_STATUSES.IN_PROGRESS : ticket.status,
      },
    });

    const msgId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: msgId,
        ticketId,
        senderId: currentUser.id,
        senderRole: 'ADMIN',
        message: `[TƏYİNAT]: Bilet ${assignee.name || assignee.email} adlı əməkdaşa təyin edildi.`,
        isInternalNote: true,
        visibility: 'INTERNAL_NOTE',
      },
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: 'TICKET_ASSIGNED',
      performedByUser: currentUser,
      oldValues: { assignedAdminId: ticket.assignedAdminId },
      newValues: { assignedAdminId: assignee.id, assigneeName: assignee.name },
    });

    try {
      await notificationsService.send({
        userId: assignee.id,
        email: assignee.email,
        type: 'TICKET_ASSIGNED',
        title: `Sizə yeni bilet təyin edildi: #${ticket.ticketNumber}`,
        message: ticket.subject,
      });
    } catch {
      // ignore
    }

    return { id: ticketId, assignedAdminId: assignee.id };
  }

  async changeDepartment(ticketId, currentUser, newDepartment) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti şöbə dəyişə bilər.');
    }
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Bilet tapılmadı.');
    assertTicketParticipant(ticket, currentUser);

    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı biletin şöbəsi dəyişdirilə bilməz.');
    }

    const reqType = ticket.requesterType || REQUESTER_TYPES.CUSTOMER;
    const normalized = normalizeDepartment(newDepartment, reqType);

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        department: normalized,
        category: normalized,
      },
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: 'DEPARTMENT_CHANGED',
      performedByUser: currentUser,
      oldValues: { department: ticket.department },
      newValues: { department: normalized },
    });

    return { id: ticketId, department: normalized };
  }

  async changePriority(ticketId, currentUser, newPriority) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti bilet prioritetini dəyişə bilər.');
    }
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Bilet tapılmadı.');
    assertTicketParticipant(ticket, currentUser);

    const allowed = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
    const normalizedPriority = String(newPriority || '').trim().toUpperCase();
    if (!allowed.includes(normalizedPriority)) {
      throw ApiError.badRequest('Prioritet LOW, MEDIUM, HIGH və ya URGENT olmalıdır.');
    }

    const settings = await getOrCreateSupportSettings();
    const newDueAt = ticket.firstResponseAt
      ? ticket.firstResponseDueAt
      : computeFirstResponseDueAt(normalizedPriority, settings, ticket.createdAt);

    await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        priority: normalizedPriority,
        firstResponseDueAt: newDueAt,
      },
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: 'PRIORITY_CHANGED',
      performedByUser: currentUser,
      oldValues: { priority: ticket.priority, firstResponseDueAt: ticket.firstResponseDueAt },
      newValues: { priority: normalizedPriority, firstResponseDueAt: newDueAt },
    });

    return { id: ticketId, priority: normalizedPriority, firstResponseDueAt: newDueAt };
  }

  async mergeTickets(sourceTicketId, currentUser, targetTicketId) {
    requireLeadOrSuperAdmin(currentUser);
    if (!targetTicketId || sourceTicketId === targetTicketId) {
      throw ApiError.badRequest('Birləşdirmək üçün fərqli hədəf bilet seçilməlidir.');
    }

    const [source, target] = await Promise.all([
      prisma.supportTicket.findUnique({ where: { id: sourceTicketId } }),
      prisma.supportTicket.findUnique({ where: { id: targetTicketId } }),
    ]);

    if (!source || !target) throw ApiError.notFound('Mənbə və ya hədəf bilet tapılmadı.');
    if (isClosedTicketStatus(source.status) || isClosedTicketStatus(target.status)) {
      throw ApiError.badRequest('Bağlı biletlər birləşdirilə bilməz.');
    }
    if ((source.requesterType || 'CUSTOMER') !== (target.requesterType || 'CUSTOMER')) {
      throw ApiError.badRequest('Yalnız eyni növbəyə (Müştəri-Müştəri və ya Agentlik-Agentlik) aid biletlər birləşdirilə bilər.');
    }
    const sameOwner =
      source.requesterType === 'AGENCY'
        ? source.companyId && source.companyId === target.companyId
        : source.userId === target.userId;
    if (!sameOwner) {
      throw ApiError.forbidden('Yalnız eyni açana (müştəri və ya şirkət) aid təkrar biletlər birləşdirilə bilər.');
    }

    const now = new Date();
    const closeReason = `Təkrar bilet olduğu üçün ${target.ticketNumber} nömrəli biletə birləşdirildi.`;

    await prisma.$transaction(async (tx) => {
      await tx.supportTicket.update({
        where: { id: sourceTicketId },
        data: {
          status: TICKET_STATUSES.CLOSED,
          turnOwner: TURN_OWNERS.NONE,
          mergedIntoTicketId: target.id,
          closedAt: now,
          closedByRole: 'SUPPORT',
          resolutionReason: closeReason,
          unreadByRequester: true,
        },
      });

      const tmSourceId = await generateUniqueId('TM', 'ticketMessage');
      await tx.ticketMessage.create({
        data: {
          id: tmSourceId,
          ticketId: sourceTicketId,
          senderId: 'SYSTEM',
          senderRole: 'ADMIN',
          message: `Bu bilet #${target.ticketNumber} nömrəli əsas müraciətlə birləşdirilərək bağlandı.`,
          isInternalNote: false,
          visibility: 'PUBLIC',
        },
      });

      const tmTargetId = await generateUniqueId('TM', 'ticketMessage');
      await tx.ticketMessage.create({
        data: {
          id: tmTargetId,
          ticketId: target.id,
          senderId: currentUser.id,
          senderRole: 'ADMIN',
          message: `[BİRLƏŞDİRMƏ]: #${source.ticketNumber} ("${source.subject}") bu biletə birləşdirildi.\nİlkin mətn: ${source.description}`,
          isInternalNote: true,
          visibility: 'INTERNAL_NOTE',
        },
      });

      await recordSupportAudit(
        {
          ticketId: target.id,
          companyId: target.companyId,
          action: 'TICKETS_MERGED',
          performedByUser: currentUser,
          oldValues: { sourceTicketId, sourceTicketNumber: source.ticketNumber },
          newValues: { targetTicketId: target.id, targetTicketNumber: target.ticketNumber },
        },
        tx
      );
    });

    return { sourceTicketId, targetTicketId: target.id };
  }

  /**
   * "Agentlikdən soruş" axını:
   * 1. Müştəri biletinə bağlı agentlik üçün AYRICA AGENCY bileti yaradır.
   * 2. Agentlik biletində YALNIZ sifariş nömrəsi və Support-un sualı olur (müştəri şikayəti/PII yoxdur!).
   * 3. İki bilet yalnız Admin panelində bir-birinə bağlı görünür (sourceCustomerTicketId).
   */
  async askAgencyFromCustomerTicket(customerTicketId, currentUser, { question, priority = 'HIGH' }) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti agentlikdən sorğu aça bilər.');
    }
    if (!question || !String(question).trim()) {
      throw ApiError.badRequest('Agentliyə göndəriləcək sual mətni tələb olunur.');
    }

    const customerTicket = await prisma.supportTicket.findUnique({
      where: { id: customerTicketId },
      include: { company: { select: { id: true, name: true } } },
    });
    if (!customerTicket) throw ApiError.notFound('Müştəri bileti tapılmadı.');
    assertTicketParticipant(customerTicket, currentUser);

    if ((customerTicket.requesterType || REQUESTER_TYPES.CUSTOMER) !== REQUESTER_TYPES.CUSTOMER) {
      throw ApiError.badRequest('Yalnız müştəri biletlərindən agentlik sorğusu açmaq mümkündür.');
    }
    if (!customerTicket.companyId) {
      throw ApiError.badRequest('Bu müştəri bileti hər hansı turizm agentliyinə bağlı deyil.');
    }
    if (isClosedTicketStatus(customerTicket.status)) {
      throw ApiError.badRequest('Bağlı bilet üzrə agentlik sorğusu açmaq olmaz.');
    }

    const settings = await getOrCreateSupportSettings();
    const safePriority = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(priority || '').toUpperCase())
      ? String(priority).toUpperCase()
      : 'HIGH';
    const orderRef = customerTicket.bookingId || 'Sifariş göstərilməyib';
    const inquirySubject = customerTicket.bookingId
      ? `Sifariş #${customerTicket.bookingId} üzrə Support sorğusu`
      : 'Xidmət və Sifariş üzrə Support sorğusu';
    const sanitizedQuestion = `Sifariş №: ${orderRef}\n\nSupport sorğusu:\n${String(question).trim()}`;

    const newTicketId = await generateUniqueId('TCK', 'supportTicket');
    const now = new Date();
    const dueAt = computeFirstResponseDueAt(safePriority, settings, now);

    const createdAgencyTicket = await prisma.$transaction(async (tx) => {
      const agencyTicket = await tx.supportTicket.create({
        data: {
          id: newTicketId,
          ticketNumber: newTicketId,
          userId: currentUser.id,
          companyId: customerTicket.companyId,
          requesterType: REQUESTER_TYPES.AGENCY,
          department: 'ORDER_CUSTOMER_ISSUE',
          category: 'ORDER_CUSTOMER_ISSUE',
          bookingId: customerTicket.bookingId || null,
          tourId: customerTicket.tourId || null,
          sourceCustomerTicketId: customerTicket.id,
          assignedAdminId: customerTicket.assignedAdminId || currentUser.id,
          claimedAt: now,
          priority: safePriority,
          status: TICKET_STATUSES.ANSWERED, // Support sual verib, növbə Agentlikdədir!
          turnOwner: TURN_OWNERS.REQUESTER,
          firstResponseAt: now,
          firstResponseDueAt: dueAt,
          answeredAt: now,
          unreadByRequester: true,
          lastReadByRequesterAt: null,
          subject: inquirySubject,
          description: sanitizedQuestion,
        },
        include: {
          company: { select: { id: true, name: true } },
          assignedAdmin: { select: { id: true, name: true, email: true } },
        },
      });

      const tmAgencyId = await generateUniqueId('TM', 'ticketMessage');
      await tx.ticketMessage.create({
        data: {
          id: tmAgencyId,
          ticketId: agencyTicket.id,
          senderId: currentUser.id,
          senderRole: 'ADMIN',
          message: sanitizedQuestion,
          isInternalNote: false,
          visibility: 'PUBLIC',
        },
      });

      const tmTraceId = await generateUniqueId('TM', 'ticketMessage');
      await tx.ticketMessage.create({
        data: {
          id: tmTraceId,
          ticketId: customerTicket.id,
          senderId: currentUser.id,
          senderRole: 'ADMIN',
          message: `[AGENTLİKDƏN SORĞU AÇILDI → #${agencyTicket.ticketNumber}]: "${String(question).trim()}"`,
          isInternalNote: true,
          visibility: 'INTERNAL_NOTE',
        },
      });

      await recordSupportAudit(
        {
          ticketId: customerTicket.id,
          companyId: customerTicket.companyId,
          action: 'AGENCY_INQUIRY_OPENED',
          performedByUser: currentUser,
          newValues: {
            agencyTicketId: agencyTicket.id,
            agencyTicketNumber: agencyTicket.ticketNumber,
            bookingId: customerTicket.bookingId,
          },
        },
        tx
      );

      return agencyTicket;
    });

    const serializedAgency = serializeTicket(createdAgencyTicket, { includeAdminMeta: false });
    try {
      notificationsService.broadcastTicketCreated(serializedAgency);
      const companyOwners = await prisma.user.findMany({
        where: { companyId: customerTicket.companyId, role: ROLES.VENDOR, agencyRole: { in: ['OWNER', 'MANAGER'] }, deletedAt: null },
        select: { id: true, email: true },
        take: 5,
      });
      for (const owner of companyOwners) {
        await notificationsService.send({
          userId: owner.id,
          email: owner.email,
          type: 'AGENCY_SUPPORT_INQUIRY',
          title: `Platforma Support-dan yeni sorğu (#${createdAgencyTicket.ticketNumber})`,
          message: sanitizedQuestion,
        });
      }
    } catch {
      // ignore broadcast warning
    }

    return serializeTicket(createdAgencyTicket, { includeAdminMeta: true });
  }

  // ---------------- Refund Workflow & Company Balance Freeze ----------------
  async proposeRefund(ticketId, currentUser, { amount, note = '' }) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti geri ödəniş təklif edə bilər.');
    }
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Bilet tapılmadı.');
    assertTicketParticipant(ticket, currentUser);
    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı bilet üzrə qaytarma təklifi verilə bilməz.');
    }

    const numericAmt = Number(amount);
    if (!Number.isFinite(numericAmt) || numericAmt < 0) {
      throw ApiError.badRequest('Etibarlı qaytarma məbləği daxil edin.');
    }

    const updated = await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        proposedRefund: numericAmt,
        proposedByAdminId: currentUser.id,
        refundStage: 'PROPOSED',
        assignedAdminId: ticket.assignedAdminId || currentUser.id,
      },
    });

    const tmId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: tmId,
        ticketId,
        senderId: currentUser.id,
        senderRole: 'ADMIN',
        message: `[GERİ ÖDƏNİŞ TƏKLİFİ]: ${numericAmt.toFixed(2)} AZN təklif edildi.${note ? ` Qeyd: ${String(note).trim()}` : ''}`,
        isInternalNote: true,
        visibility: 'INTERNAL_NOTE',
      },
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: 'REFUND_PROPOSED',
      performedByUser: currentUser,
      oldValues: { proposedRefund: ticket.proposedRefund ? Number(ticket.proposedRefund) : null },
      newValues: { proposedRefund: numericAmt, note },
    });

    return serializeTicket(updated, { includeAdminMeta: true });
  }

  async approveRefundDecision(ticketId, currentUser, { decision = 'APPROVE', approvedAmount, reason = '' }) {
    requireLeadOrSuperAdmin(currentUser);
    const ticket = await prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw ApiError.notFound('Bilet tapılmadı.');
    if (isClosedTicketStatus(ticket.status)) {
      throw ApiError.badRequest('Bağlı bilet üzrə geri ödəniş təsdiqi dəyişdirilə bilməz.');
    }
    if (ticket.refundBalanceDeducted) {
      throw ApiError.badRequest('Bu bilet üzrə geri ödəniş artıq balansdan çıxılıb və tamamlanıb.');
    }

    const isReject = String(decision || '').toUpperCase() === 'REJECT';
    const targetAmount = isReject
      ? 0
      : Number(approvedAmount !== undefined && approvedAmount !== '' ? approvedAmount : ticket.proposedRefund ?? ticket.requestedRefund ?? 0);

    if (!isReject && (!Number.isFinite(targetAmount) || targetAmount <= 0)) {
      throw ApiError.badRequest('Təsdiqlənən geri ödəniş məbləği 0-dan böyük olmalıdır.');
    }

    // Limit yoxlaması: SupportLead yalnız limitə qədər təsdiqləyir!
    if (!isReject && currentUser.role === ROLES.SUPPORT_LEAD) {
      const limit =
        currentUser.refundApprovalLimit !== null && currentUser.refundApprovalLimit !== undefined
          ? Number(currentUser.refundApprovalLimit)
          : 0;
      if (limit <= 0 || targetAmount > limit) {
        throw ApiError.forbidden(
          `Support Rəhbəri üçün maksimum geri ödəniş təsdiq limiti ${limit.toFixed(2)} AZN-dir. ${targetAmount.toFixed(2)} AZN təsdiqi SuperAdmin tərəfindən verilməlidir.`
        );
      }
    }

    const now = new Date();
    const nextStage = isReject ? 'REJECTED' : 'APPROVED';

    const updated = await prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        approvedRefund: targetAmount,
        refundApprovedById: currentUser.id,
        refundApprovedAt: now,
        refundStage: nextStage,
        resolutionReason: reason ? String(reason).trim() : ticket.resolutionReason,
        unreadByRequester: true,
      },
    });

    const tmId = await generateUniqueId('TM', 'ticketMessage');
    await prisma.ticketMessage.create({
      data: {
        id: tmId,
        ticketId,
        senderId: currentUser.id,
        senderRole: 'ADMIN',
        message: isReject
          ? `Geri ödəniş müraciəti Support rəhbərliyi tərəfindən rədd edildi.${reason ? ` Səbəb: ${String(reason).trim()}` : ''}`
          : `Geri ödəniş təsdiqləndi (${targetAmount.toFixed(2)} AZN). Bank köçürməsi və balans əməliyyatı SuperAdmin tərəfindən icra olunacaq.${reason ? ` Qeyd: ${String(reason).trim()}` : ''}`,
        isInternalNote: false,
        visibility: 'PUBLIC',
      },
    });

    await recordSupportAudit({
      ticketId,
      companyId: ticket.companyId,
      action: isReject ? 'REFUND_REJECTED' : 'REFUND_APPROVED',
      performedByUser: currentUser,
      oldValues: { approvedRefund: ticket.approvedRefund ? Number(ticket.approvedRefund) : null, refundStage: ticket.refundStage },
      newValues: { approvedRefund: targetAmount, refundStage: nextStage, reason },
    });

    return serializeTicket(updated, { includeAdminMeta: true });
  }

  /**
   * Bankda qaytarma sübut sənədi ilə qeyd -> Agentliyin balansından çıxılma -> Müştəriyə və Agentliyə bildiriş
   * Yalnız SuperAdmin icra edir!
   */
  async recordBankRefundTransfer(ticketId, currentUser, { proofUrl, proofNote = '', reason = '' }) {
    requireSuperAdminOnly(currentUser);
    if (!proofUrl || !String(proofUrl).trim()) {
      throw ApiError.badRequest('Bank ödəniş sübut sənədi (qəbz) əlavə edilməlidir.');
    }

    const ticket = await prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { id: true, name: true, email: true } },
        company: { select: { id: true, name: true, email: true } },
      },
    });
    if (!ticket) throw ApiError.notFound('Bilet tapılmadı.');

    if (ticket.refundBalanceDeducted) {
      throw ApiError.badRequest('Bu bilet üzrə agentlik balansından çıxılma artıq icra edilib.');
    }

    const refundAmt = Number(ticket.approvedRefund || 0);
    if (!Number.isFinite(refundAmt) || refundAmt <= 0) {
      throw ApiError.badRequest('Əvvəlcə Support Rəhbəri və ya SuperAdmin tərəfindən 0-dan böyük geri ödəniş məbləği təsdiqlənməlidir.');
    }

    const now = new Date();
    const safeReason =
      String(reason || ticket.resolutionReason || 'Dəstək bileti üzrə təsdiqlənmiş geri ödəniş').trim();

    const result = await prisma.$transaction(async (tx) => {
      const claimDeduct = await tx.supportTicket.updateMany({
        where: { id: ticketId, refundBalanceDeducted: false },
        data: {
          refundStage: 'COMPLETED',
          refundProofUrl: String(proofUrl).trim(),
          refundProofNote: proofNote ? String(proofNote).trim() : null,
          refundTransferredAt: now,
          refundBalanceDeducted: true,
          refundDeductedAt: now,
          unreadByRequester: true,
        },
      });
      if (claimDeduct.count === 0) {
        throw ApiError.badRequest('Balans çıxılması paralel sorğuda artıq icra edilib.');
      }

      let deductionBreakdown = { fromFrozen: 0, fromPending: 0, fromAvailable: 0, uncoveredDebt: 0 };

      if (ticket.companyId) {
        const company = await tx.company.findUnique({
          where: { id: ticket.companyId },
          select: { frozenBalance: true, pendingBalance: true, availableBalance: true },
        });

        let remaining = refundAmt;
        const currFrozen = Math.max(0, Number(company?.frozenBalance || 0));
        const currPending = Math.max(0, Number(company?.pendingBalance || 0));
        const currAvailable = Math.max(0, Number(company?.availableBalance || 0));

        const fromFrozen = Math.min(currFrozen, remaining);
        remaining = Number((remaining - fromFrozen).toFixed(2));

        const fromPending = Math.min(currPending, remaining);
        remaining = Number((remaining - fromPending).toFixed(2));

        const fromAvailableDirect = Math.min(currAvailable, remaining);
        const shortfall = Number((remaining - fromAvailableDirect).toFixed(2));
        // Qalıq borcu availableBalance-dan çıxırıq ki şirkətin əksi yaransın
        const totalAvailableDec = Number((fromAvailableDirect + shortfall).toFixed(2));

        deductionBreakdown = {
          fromFrozen,
          fromPending,
          fromAvailable: totalAvailableDec,
          uncoveredDebt: shortfall,
        };

        await tx.company.update({
          where: { id: ticket.companyId },
          data: {
            ...(fromFrozen > 0 ? { frozenBalance: { decrement: fromFrozen } } : {}),
            ...(fromPending > 0 ? { pendingBalance: { decrement: fromPending } } : {}),
            ...(totalAvailableDec > 0 ? { availableBalance: { decrement: totalAvailableDec } } : {}),
          },
        });

        const refundTxId = await generateUniqueId('TX', 'transaction');
        await tx.transaction.create({
          data: {
            id: refundTxId,
            companyId: ticket.companyId,
            bookingId: ticket.bookingId || null,
            type: 'REFUND',
            amount: -refundAmt,
            commission: 0,
            netAmount: -refundAmt,
            status: 'Completed',
            description: `Support geri ödənişi (#${ticket.ticketNumber}): -${refundAmt.toFixed(2)} AZN | Səbəb: ${safeReason}`,
          },
        });

        await ledgerService.recordReversalEntry(
          {
            originalJournalId: ticket.id,
            bookingId: ticket.bookingId || null,
            companyId: ticket.companyId,
            refundAmount: refundAmt,
            refundNet: refundAmt,
            refundCommission: 0,
            reason: `Support geri ödəniş (#${ticket.ticketNumber}): ${safeReason}`,
          },
          tx
        );
      }

      const tmCustomerId = await generateUniqueId('TM', 'ticketMessage');
      await tx.ticketMessage.create({
        data: {
          id: tmCustomerId,
          ticketId,
          senderId: currentUser.id,
          senderRole: 'ADMIN',
          message: `Bank köçürməsi icra edildi (${refundAmt.toFixed(2)} AZN). Səbəb: ${safeReason}${proofNote ? ` | Qəbz qeydi: ${String(proofNote).trim()}` : ''}`,
          attachments: JSON.stringify([
            { name: 'Bank Ödəniş Sübutu', url: String(proofUrl).trim() },
          ]),
          isInternalNote: false,
          visibility: 'PUBLIC',
        },
      });

      await recordSupportAudit(
        {
          ticketId,
          companyId: ticket.companyId,
          action: 'REFUND_BANK_TRANSFERRED_AND_DEDUCTED',
          performedByUser: currentUser,
          newValues: {
            refundAmt,
            proofUrl: String(proofUrl).trim(),
            proofNote,
            safeReason,
            deductionBreakdown,
          },
        },
        tx
      );

      return tx.supportTicket.findUnique({ where: { id: ticketId } });
    });

    // Müştəriyə və Agentliyə bildiriş
    try {
      await notificationsService.send({
        userId: ticket.userId,
        email: ticket.user?.email,
        type: 'REFUND_COMPLETED',
        title: `#${ticket.ticketNumber} üzrə ${refundAmt.toFixed(2)} AZN bank hesabınıza qaytarıldı`,
        message: `Hörmətli ${ticket.user?.name || 'Müştəri'}, geri ödəniş (${refundAmt.toFixed(2)} AZN) icra edilmişdir. Səbəb: ${safeReason}`,
      });

      if (ticket.companyId) {
        const agencyReceivers = await prisma.user.findMany({
          where: {
            companyId: ticket.companyId,
            role: ROLES.VENDOR,
            agencyRole: { in: ['OWNER', 'ACCOUNTANT'] },
            deletedAt: null,
          },
          select: { id: true, email: true },
        });
        for (const r of agencyReceivers) {
          await notificationsService.send({
            userId: r.id,
            email: r.email,
            type: 'AGENCY_REFUND_DEDUCTED',
            title: `Sifariş geri ödənişi balansınızdan çıxıldı (-${refundAmt.toFixed(2)} AZN)`,
            message: `Sifariş ${ticket.bookingId ? `#${ticket.bookingId}` : ''} üzrə Support qərarı ilə ${refundAmt.toFixed(2)} AZN müştəriyə qaytarıldı və şirkət balansından çıxıldı. Səbəb: ${safeReason}. Qərarla razı deyilsinizsə, Agentlik Portalından "Maliyyə və Çıxarış" şöbəsinə bilet aça bilərsiniz.`,
          });
        }
      }
    } catch {
      // non-fatal
    }

    return serializeTicket(result, { includeAdminMeta: true });
  }

  /**
   * Agentliyin pulunu dondurmaq / açmaq (Yalnız SuperAdmin)
   */
  async freezeCompanyFunds(companyId, currentUser, { amount, reason = '', ticketId = null }) {
    requireSuperAdminOnly(currentUser);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw ApiError.badRequest('Dondurulacaq məbləğ 0-dan böyük olmalıdır.');
    }

    const updatedCompany = await prisma.$transaction(async (tx) => {
      const dec = await tx.company.updateMany({
        where: { id: companyId, deletedAt: null, availableBalance: { gte: amt } },
        data: {
          availableBalance: { decrement: amt },
          frozenBalance: { increment: amt },
          frozenReason: reason ? String(reason).trim() : 'Support araşdırması üzrə müvəqqəti dondurma',
        },
      });
      if (dec.count === 0) {
        const c = await tx.company.findUnique({ where: { id: companyId }, select: { availableBalance: true } });
        if (!c) throw ApiError.notFound('Agentlik tapılmadı.');
        throw ApiError.badRequest(
          `Agentliyin mövcud balansında kifayət qədər vəsait yoxdur (Mövcud: ${Number(c.availableBalance || 0).toFixed(2)} AZN).`
        );
      }

      if (ticketId) {
        const tmId = await generateUniqueId('TM', 'ticketMessage');
        await tx.ticketMessage.create({
          data: {
            id: tmId,
            ticketId,
            senderId: currentUser.id,
            senderRole: 'ADMIN',
            message: `[BALANS DONDURULDU]: Agentliyin balansından ${amt.toFixed(2)} AZN donduruldu.${reason ? ` Səbəb: ${String(reason).trim()}` : ''}`,
            isInternalNote: true,
            visibility: 'INTERNAL_NOTE',
          },
        });
      }

      await recordSupportAudit(
        {
          ticketId: ticketId || `COMP-${companyId}`,
          companyId,
          action: 'COMPANY_FUNDS_FROZEN',
          performedByUser: currentUser,
          newValues: { frozenAmount: amt, reason },
        },
        tx
      );

      return tx.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, availableBalance: true, pendingBalance: true, frozenBalance: true, frozenReason: true },
      });
    });

    try {
      const owners = await prisma.user.findMany({
        where: { companyId, role: ROLES.VENDOR, agencyRole: { in: ['OWNER', 'ACCOUNTANT'] }, deletedAt: null },
        select: { id: true, email: true },
      });
      for (const o of owners) {
        await notificationsService.send({
          userId: o.id,
          email: o.email,
          type: 'COMPANY_FUNDS_FROZEN',
          title: `Balansınızda ${amt.toFixed(2)} AZN müvəqqəti donduruldu`,
          message: `Support araşdırması ilə əlaqədar ${amt.toFixed(2)} AZN donduruldu. Səbəb: ${reason || 'Araşdırma davam edir'}.`,
        });
      }
    } catch {
      // non-fatal
    }

    return {
      ...updatedCompany,
      availableBalance: Number(updatedCompany.availableBalance || 0),
      pendingBalance: Number(updatedCompany.pendingBalance || 0),
      frozenBalance: Number(updatedCompany.frozenBalance || 0),
    };
  }

  async unfreezeCompanyFunds(companyId, currentUser, { amount, reason = '', ticketId = null }) {
    requireSuperAdminOnly(currentUser);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw ApiError.badRequest('Azad ediləcək məbləğ 0-dan böyük olmalıdır.');
    }

    const updatedCompany = await prisma.$transaction(async (tx) => {
      const dec = await tx.company.updateMany({
        where: { id: companyId, deletedAt: null, frozenBalance: { gte: amt } },
        data: {
          frozenBalance: { decrement: amt },
          availableBalance: { increment: amt },
        },
      });
      if (dec.count === 0) {
        throw ApiError.badRequest('Dondurulmuş balansda göstərilən qədər vəsait yoxdur.');
      }

      const fresh = await tx.company.findUnique({ where: { id: companyId }, select: { frozenBalance: true } });
      if (Number(fresh?.frozenBalance || 0) <= 0) {
        await tx.company.update({ where: { id: companyId }, data: { frozenReason: null } });
      }

      await recordSupportAudit(
        {
          ticketId: ticketId || `COMP-${companyId}`,
          companyId,
          action: 'COMPANY_FUNDS_UNFROZEN',
          performedByUser: currentUser,
          newValues: { unfrozenAmount: amt, reason },
        },
        tx
      );

      return tx.company.findUnique({
        where: { id: companyId },
        select: { id: true, name: true, availableBalance: true, pendingBalance: true, frozenBalance: true, frozenReason: true },
      });
    });

    return {
      ...updatedCompany,
      availableBalance: Number(updatedCompany.availableBalance || 0),
      pendingBalance: Number(updatedCompany.pendingBalance || 0),
      frozenBalance: Number(updatedCompany.frozenBalance || 0),
    };
  }

  // ---------------- Reports (Cavab vaxtı, İşçi reytinqi, Ən çox şikayət alan agentliklər) ----------------
  async getSupportReports(currentUser) {
    if (!isAdminStaffRole(currentUser?.role)) {
      throw ApiError.forbidden('Yalnız Support heyəti hesabatlara baxa bilər.');
    }

    const isAgent = currentUser.role === ROLES.SUPPORT_AGENT;
    const ticketWhere = isAgent ? { assignedAdminId: currentUser.id } : {};

    const [tickets, staffList, companies] = await Promise.all([
      prisma.supportTicket.findMany({
        where: ticketWhere,
        select: {
          id: true,
          companyId: true,
          requesterType: true,
          department: true,
          category: true,
          priority: true,
          status: true,
          assignedAdminId: true,
          rating: true,
          approvedRefund: true,
          createdAt: true,
          firstResponseAt: true,
          firstResponseDueAt: true,
          closedAt: true,
        },
      }),
      prisma.user.findMany({
        where: {
          role: { in: ADMIN_STAFF_ROLES },
          ...(isAgent ? { id: currentUser.id } : {}),
          deletedAt: null,
        },
        select: { id: true, name: true, email: true, role: true },
      }),
      isAgent
        ? Promise.resolve([])
        : prisma.company.findMany({
            where: { deletedAt: null },
            select: { id: true, name: true, status: true, frozenBalance: true },
          }),
    ]);

    const now = new Date();
    const respondedTickets = tickets.filter((t) => t.firstResponseAt);
    const totalResponseMins = respondedTickets.reduce((sum, t) => {
      const diffMs = Math.max(0, new Date(t.firstResponseAt).getTime() - new Date(t.createdAt).getTime());
      return sum + diffMs / 60000;
    }, 0);
    const avgFirstResponseMinutes =
      respondedTickets.length > 0 ? Math.round(totalResponseMins / respondedTickets.length) : 0;

    const withinSlaCount = respondedTickets.filter(
      (t) => !t.firstResponseDueAt || new Date(t.firstResponseAt) <= new Date(t.firstResponseDueAt)
    ).length;
    const slaComplianceRate =
      respondedTickets.length > 0 ? Math.round((withinSlaCount / respondedTickets.length) * 100) : 100;

    const overdueOpenCount = tickets.filter(
      (t) => !isClosedTicketStatus(t.status) && !t.firstResponseAt && t.firstResponseDueAt && new Date(t.firstResponseDueAt) < now
    ).length;

    const ratedTickets = tickets.filter((t) => typeof t.rating === 'number' && t.rating > 0);
    const avgRating =
      ratedTickets.length > 0
        ? Number((ratedTickets.reduce((s, t) => s + t.rating, 0) / ratedTickets.length).toFixed(2))
        : null;

    const agentRatings = staffList.map((st) => {
      const myTickets = tickets.filter((t) => t.assignedAdminId === st.id);
      const myResponded = myTickets.filter((t) => t.firstResponseAt);
      const myAvgMins =
        myResponded.length > 0
          ? Math.round(
              myResponded.reduce(
                (s, t) => s + Math.max(0, new Date(t.firstResponseAt).getTime() - new Date(t.createdAt).getTime()) / 60000,
                0
              ) / myResponded.length
            )
          : 0;
      const myRated = myTickets.filter((t) => typeof t.rating === 'number' && t.rating > 0);
      const myAvgRating =
        myRated.length > 0
          ? Number((myRated.reduce((s, t) => s + t.rating, 0) / myRated.length).toFixed(2))
          : null;

      return {
        staffId: st.id,
        name: st.name || st.email,
        role: st.role,
        assignedCount: myTickets.length,
        closedCount: myTickets.filter((t) => isClosedTicketStatus(t.status)).length,
        ratedCount: myRated.length,
        avgRating: myAvgRating,
        avgFirstResponseMinutes: myAvgMins,
      };
    });

    // Ən çox şikayət / müştəri bileti alan agentliklər (SupportAgent görmür)
    let topComplainedAgencies = [];
    if (!isAgent) {
      const compMap = new Map(companies.map((c) => [c.id, c]));
      const aggMap = new Map();
      for (const t of tickets) {
        if ((t.requesterType || 'CUSTOMER') !== 'CUSTOMER' || !t.companyId) continue;
        const curr = aggMap.get(t.companyId) || {
          companyId: t.companyId,
          companyName: compMap.get(t.companyId)?.name || t.companyId,
          status: compMap.get(t.companyId)?.status || 'Active',
          frozenBalance: Number(compMap.get(t.companyId)?.frozenBalance || 0),
          totalCustomerTickets: 0,
          complaintTickets: 0,
          refundTickets: 0,
          totalApprovedRefund: 0,
        };
        curr.totalCustomerTickets += 1;
        const dept = String(t.department || t.category || '').toUpperCase();
        if (dept === 'AGENCY_COMPLAINT' || dept === 'COMPLAINT') curr.complaintTickets += 1;
        if (dept === 'CANCELLATION_REFUND' || dept === 'REFUND_REQUEST' || Number(t.approvedRefund || 0) > 0) {
          curr.refundTickets += 1;
        }
        curr.totalApprovedRefund = Number((curr.totalApprovedRefund + Number(t.approvedRefund || 0)).toFixed(2));
        aggMap.set(t.companyId, curr);
      }
      topComplainedAgencies = Array.from(aggMap.values())
        .sort((a, b) => b.complaintTickets - a.complaintTickets || b.totalCustomerTickets - a.totalCustomerTickets)
        .slice(0, 15);
    }

    return {
      scope: isAgent ? 'PERSONAL' : 'ALL',
      summary: {
        totalTickets: tickets.length,
        respondedCount: respondedTickets.length,
        avgFirstResponseMinutes,
        slaComplianceRate,
        overdueOpenCount,
        ratedCount: ratedTickets.length,
        avgRating,
      },
      agentRatings,
      topComplainedAgencies,
    };
  }
}

export const ticketsAdminService = new TicketsAdminService();
export default ticketsAdminService;
