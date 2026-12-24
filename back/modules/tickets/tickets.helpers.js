import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import { ROLES, isAdminStaffRole } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import {
  REQUESTER_TYPES,
  TURN_OWNERS,
  SUPPORT_SLA_DEFAULTS,
  normalizeDepartment,
  getDepartmentLabel,
  isClosedTicketStatus,
  deriveTurnOwner,
} from './tickets.constants.js';

export const ACCOUNTANT_FINANCE_DEPARTMENTS = new Set(['FINANCE_PAYOUT', 'FINANCIAL_DISPUTE']);

export const getAgencyRole = (user) => String(user?.agencyRole || 'OWNER').trim().toUpperCase();

export const isAdminStaff = (user) => isAdminStaffRole(user?.role);

export const parseSupportDepartments = (raw) => {
  if (Array.isArray(raw)) {
    return raw.map((d) => String(d || '').trim().toUpperCase()).filter(Boolean);
  }
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((d) => String(d || '').trim().toUpperCase()).filter(Boolean);
    }
  } catch {
    // fallback CSV
    return raw
      .split(',')
      .map((d) => d.trim().toUpperCase())
      .filter(Boolean);
  }
  return [];
};

export const isAccountantFinanceDepartment = (rawDepartment) =>
  ACCOUNTANT_FINANCE_DEPARTMENTS.has(normalizeDepartment(rawDepartment, REQUESTER_TYPES.AGENCY));

export const REFUND_STAGE_LABELS = {
  REQUESTED: 'Tələb Göndərildi',
  UNDER_REVIEW: 'Support Yoxlayır',
  PROPOSED: 'Məbləğ Təklif Edildi',
  APPROVED: 'Təsdiqləndi (Köçürmə Gözlənilir)',
  PROCESSING: 'Ödəniş İcradadır',
  BANK_TRANSFERRED: 'Bankda Köçürüldü',
  COMPLETED: 'Tamamlandı (Balansdan Çıxıldı)',
  REJECTED: 'Rədd Edildi',
};

export const SUMMARY_REF_SELECT = {
  id: true,
  ticketNumber: true,
  subject: true,
  status: true,
  department: true,
  requesterType: true,
  createdAt: true,
  closedAt: true,
};

export async function getOrCreateSupportSettings() {
  let settings = await prisma.supportSetting.findUnique({ where: { id: 'DEFAULT' } });
  if (!settings) {
    settings = await prisma.supportSetting.create({
      data: {
        id: 'DEFAULT',
        urgentSlaHours: SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.URGENT,
        highSlaHours: SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.HIGH,
        mediumSlaHours: SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.MEDIUM,
        lowSlaHours: SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.LOW,
        autoWarnDays: SUPPORT_SLA_DEFAULTS.WARN_AFTER_DAYS,
        autoCloseDays: SUPPORT_SLA_DEFAULTS.CLOSE_AFTER_WARN_DAYS,
        autoUrgentBeforeDepartureHours: SUPPORT_SLA_DEFAULTS.AUTO_URGENT_BEFORE_DEPARTURE_HOURS,
      },
    });
  }
  return settings;
}

export function getSlaHoursForPriority(priority, settings = null) {
  const p = String(priority || 'MEDIUM').toUpperCase();
  if (p === 'URGENT' || p === 'CRITICAL') {
    return Number(settings?.urgentSlaHours ?? SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.URGENT);
  }
  if (p === 'HIGH') {
    return Number(settings?.highSlaHours ?? SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.HIGH);
  }
  if (p === 'LOW') {
    return Number(settings?.lowSlaHours ?? SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.LOW);
  }
  return Number(settings?.mediumSlaHours ?? SUPPORT_SLA_DEFAULTS.FIRST_RESPONSE_HOURS.MEDIUM);
}

export function computeFirstResponseDueAt(priority, settings = null, baseDate = new Date()) {
  const hours = getSlaHoursForPriority(priority, settings);
  return new Date(new Date(baseDate).getTime() + hours * 3600 * 1000);
}

export function deriveRefundStage(t) {
  const isRefundTicket =
    t.department === 'CANCELLATION_REFUND' ||
    t.category === 'REFUND_REQUEST' ||
    (t.requestedRefund !== null && t.requestedRefund !== undefined) ||
    (t.proposedRefund !== null && t.proposedRefund !== undefined) ||
    (t.approvedRefund !== null && t.approvedRefund !== undefined);

  if (!isRefundTicket && !t.refundStage) return null;
  if (t.refundStage && REFUND_STAGE_LABELS[String(t.refundStage).toUpperCase()]) {
    return String(t.refundStage).toUpperCase();
  }
  const approved = t.approvedRefund !== null && t.approvedRefund !== undefined ? Number(t.approvedRefund) : null;
  const s = String(t.status || '').toUpperCase();
  if (approved !== null) {
    if (approved <= 0 && (s === 'CLOSED' || s === 'RESOLVED')) return 'REJECTED';
    if (t.refundBalanceDeducted) return 'COMPLETED';
    if (approved > 0) return 'APPROVED';
  }
  if (t.proposedRefund !== null && t.proposedRefund !== undefined) return 'PROPOSED';
  if (s === 'IN_PROGRESS' || s === 'ESCALATED_TO_ADMIN') return 'UNDER_REVIEW';
  return 'REQUESTED';
}

export function computeTicketOverdueMeta(t, now = new Date()) {
  const closed = isClosedTicketStatus(t.status);
  const dueAt = t.firstResponseDueAt ? new Date(t.firstResponseDueAt) : null;
  const respondedAt = t.firstResponseAt ? new Date(t.firstResponseAt) : null;
  if (closed || respondedAt || !dueAt) {
    return {
      isOverdue: false,
      overdueHours: 0,
      remainingHours: dueAt && !respondedAt && !closed ? Math.max(0, Math.round((dueAt.getTime() - now.getTime()) / 3600000)) : 0,
    };
  }
  const diffMs = dueAt.getTime() - now.getTime();
  if (diffMs < 0) {
    return {
      isOverdue: true,
      overdueHours: Math.max(1, Math.ceil(Math.abs(diffMs) / 3600000)),
      remainingHours: 0,
    };
  }
  return {
    isOverdue: false,
    overdueHours: 0,
    remainingHours: Math.max(0, Math.round(diffMs / 3600000)),
  };
}

export function serializeTicket(t, { includeAdminMeta = false } = {}) {
  const reqType = t.requesterType || REQUESTER_TYPES.CUSTOMER;
  const dept = t.department || normalizeDepartment(t.category, reqType);
  const closed = isClosedTicketStatus(t.status);
  const refundStage = deriveRefundStage(t);
  const slaMeta = computeTicketOverdueMeta(t);

  const base = {
    ...t,
    requesterType: reqType,
    department: dept,
    departmentLabel: getDepartmentLabel(dept, reqType),
    payoutId: t.payoutId ?? null,
    turnOwner: t.turnOwner || deriveTurnOwner(t.status),
    isClosed: closed,
    escalatedToAdmin: t.status === 'ESCALATED_TO_ADMIN',
    unreadByRequester: Boolean(t.unreadByRequester),
    hasUnreadReply: Boolean(t.unreadByRequester),
    rating: t.rating ?? null,
    ratingComment: t.ratingComment ?? null,
    ratedAt: t.ratedAt ?? null,
    refundStage,
    refundStageLabel: refundStage ? REFUND_STAGE_LABELS[refundStage] || refundStage : null,
    requestedRefund:
      t.requestedRefund !== null && t.requestedRefund !== undefined ? Number(t.requestedRefund) : null,
    proposedRefund:
      t.proposedRefund !== null && t.proposedRefund !== undefined ? Number(t.proposedRefund) : null,
    approvedRefund:
      t.approvedRefund !== null && t.approvedRefund !== undefined ? Number(t.approvedRefund) : null,
    refundProofUrl: t.refundProofUrl ?? null,
    refundBalanceDeducted: Boolean(t.refundBalanceDeducted),
    firstResponseAt: t.firstResponseAt ?? null,
    firstResponseDueAt: t.firstResponseDueAt ?? null,
    isOverdue: slaMeta.isOverdue,
    overdueHours: slaMeta.overdueHours,
    remainingSlaHours: slaMeta.remainingHours,
    messagesCount: t._count?.messages ?? t.messagesCount ?? t.messages?.length ?? 0,
  };

  if (!includeAdminMeta) {
    delete base.sourceCustomerTicketId;
    delete base.sourceCustomerTicket;
    delete base.agencyInquiries;
    delete base.mergedIntoTicketId;
    delete base.mergedIntoTicket;
    delete base.mergedTickets;
    delete base.proposedByAdminId;
    delete base.refundApprovedById;
    delete base.refundProofNote;
    delete base.internalNotes;
    delete base.slaBreachNotifiedAt;
  }

  return base;
}

export function assertTicketParticipant(ticket, currentUser) {
  if (!currentUser) {
    throw ApiError.unauthorized('Autentifikasiya tələb olunur.');
  }

  if (isAdminStaffRole(currentUser.role)) {
    if (currentUser.role === ROLES.SUPPORT_AGENT) {
      const allowedDepts = parseSupportDepartments(currentUser.supportDepartments);
      const ticketDept = String(ticket.department || ticket.category || 'OTHER').toUpperCase();
      const isAssignedToMe = ticket.assignedAdminId === currentUser.id;
      if (!isAssignedToMe && !allowedDepts.includes(ticketDept)) {
        throw ApiError.forbidden('Bu bilet sizin təyin edildiyiniz şöbələrə aid deyil.');
      }
    }
    return true;
  }

  if (currentUser.role === ROLES.VENDOR) {
    if (!currentUser.companyId || ticket.companyId !== currentUser.companyId) {
      throw ApiError.forbidden('Bu dəstək bileti sizin şirkətə aid deyil.');
    }
    if ((ticket.requesterType || REQUESTER_TYPES.CUSTOMER) !== REQUESTER_TYPES.AGENCY) {
      throw ApiError.forbidden(
        'Yalnız agentliyin öz dəstək biletlərinə giriş icazəniz var. Müştəri biletləri və şikayətləri yalnız Support heyəti üçündür.'
      );
    }
    const agencyRole = getAgencyRole(currentUser);
    if (agencyRole === 'GUIDE') {
      throw ApiError.forbidden('Bələdçi hesabları dəstək biletlərinə daxil ola bilməz.');
    }
    if (agencyRole === 'ACCOUNTANT' && !isAccountantFinanceDepartment(ticket.department || ticket.category)) {
      throw ApiError.forbidden('Mühasib yalnız "Maliyyə və Çıxarış" şöbəsinin biletlərinə baxa və əməliyyat apara bilər.');
    }
    return true;
  }

  if (ticket.userId === currentUser.id) return true;
  throw ApiError.forbidden('Bu dəstək biletinə giriş icazəniz yoxdur.');
}

export async function recordSupportAudit({
  ticketId,
  companyId = null,
  action,
  performedByUser,
  oldValues = null,
  newValues = null,
}, tx = prisma) {
  try {
    const audId = await generateUniqueId('AUD', 'auditLog');
    const actorLabel = performedByUser
      ? `${performedByUser.name || performedByUser.email || performedByUser.id} (${performedByUser.role})`
      : 'SYSTEM';

    await tx.auditLog.create({
      data: {
        id: audId,
        tenantId: companyId || null,
        entityName: 'SupportTicket',
        entityId: ticketId,
        action,
        performedBy: actorLabel,
        oldValues: oldValues !== null && oldValues !== undefined ? JSON.stringify(oldValues) : null,
        newValues: newValues !== null && newValues !== undefined ? JSON.stringify(newValues) : null,
      },
    });
  } catch (err) {
    console.warn('[Support AuditLog write warning]:', err?.message || err);
  }
}

export const computeRefundPolicy = (startDate, totalPaid) => {
  const departure = new Date(startDate).getTime();
  const now = Date.now();
  const hoursLeft = (departure - now) / (1000 * 3600);
  const daysLeft = Math.ceil(hoursLeft / 24);
  const safePaid = Number(totalPaid || 0);

  let refundPercent = 30;
  let policyTier = 'LAST_MINUTE_REFUND';
  let policyExplanation =
    'Səfərə 24 saatdan az vaxt qaldığı üçün vahid ləğv siyasətinə əsasən 70% cərimə tutulur, 30% geri qaytarılma tətbiq olunur.';

  if (hoursLeft >= 72) {
    refundPercent = 100;
    policyTier = 'FULL_REFUND';
    policyExplanation =
      'Səfərə 72 saat və daha çox vaxt qaldığı üçün vahid ləğv siyasətinə əsasən 100% tam geri qaytarılma tətbiq olunur.';
  } else if (hoursLeft >= 24) {
    refundPercent = 70;
    policyTier = 'PARTIAL_REFUND';
    policyExplanation =
      'Səfərə 24-72 saat qaldığı üçün vahid ləğv siyasətinə əsasən 30% cərimə tutulur, 70% geri qaytarılma tətbiq olunur.';
  }

  const recommendedAmount = Math.round(safePaid * (refundPercent / 100) * 100) / 100;

  return {
    hoursLeft: Math.max(0, Math.round(hoursLeft)),
    daysLeft,
    refundPercent,
    totalPaid: safePaid,
    recommendedAmount,
    policyExplanation,
    policyTier,
  };
};
