import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import { Server } from 'socket.io';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import { ROLES, isAdminStaffRole } from '../../config/constants.js';
import whatsappProvider from './whatsapp.provider.js';
import smsProvider from './sms.provider.js';

const getAllowedSocketOrigins = () => {
  const devOrigins = env.NODE_ENV !== 'production'
    ? [
        'http://localhost:5173',
        'http://localhost:5174',
        'http://localhost:5175',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:5174',
        'http://127.0.0.1:5175',
      ]
    : [];

  return [
    env.FRONTEND_WEB_URL,
    env.FRONTEND_VENDOR_URL,
    env.FRONTEND_ADMIN_URL,
    ...devOrigins,
  ].filter(Boolean);
};

const isSocketOriginAllowed = (origin, allowedOrigins) => {
  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  if (env.NODE_ENV !== 'production') {
    try {
      const { hostname } = new URL(origin);
      return hostname === 'localhost' || hostname === '127.0.0.1';
    } catch {
      return false;
    }
  }
  return false;
};

const isValidRoomId = (id) => typeof id === 'string' && id.trim().length > 0 && id.length <= 64;

const extractSocketToken = (socket) => {
  const authToken = socket.handshake.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.startsWith('Bearer ') ? authToken.slice(7).trim() : authToken.trim();
  }

  const headerAuth = socket.handshake.headers?.authorization;
  if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
    return headerAuth.slice(7).trim();
  }

  const queryToken = socket.handshake.query?.token;
  if (typeof queryToken === 'string' && queryToken.trim()) {
    return queryToken.trim();
  }

  return null;
};

class NotificationsService {
  constructor() {
    this.io = null;
    this.mailTransporter = null;
    this.onlineUsers = new Map(); // userId -> Set<socketId>
    this.onlineCompanyManagers = new Map(); // companyId -> Set<socketId>
  }

  isUserOnline(userId) {
    if (!userId) return false;
    const sockets = this.onlineUsers.get(userId);
    return Boolean(sockets && sockets.size > 0);
  }

  isAgencyChatOnline(companyId) {
    if (!companyId) return false;
    const sockets = this.onlineCompanyManagers.get(companyId);
    return Boolean(sockets && sockets.size > 0);
  }

  emitToRooms(rooms, event, payload) {
    if (!this.io) return;
    const uniqueRooms = [...new Set(rooms.filter(Boolean))];
    if (uniqueRooms.length === 0) return;

    let emitter = this.io;
    for (const room of uniqueRooms) {
      emitter = emitter.to(room);
    }
    emitter.emit(event, payload);
  }

  // Socket.io serverini bağlamaq üçün
  initialize(server) {
    const allowedOrigins = getAllowedSocketOrigins();

    this.io = new Server(server, {
      cors: {
        origin: (origin, callback) => {
          if (isSocketOriginAllowed(origin, allowedOrigins)) {
            return callback(null, true);
          }
          return callback(new Error('WebSocket CORS policy rejected origin'));
        },
        credentials: true,
        methods: ['GET', 'POST']
      }
    });

    // JWT Authentication Middleware for Socket.IO
    // Authenticated users auto-join scoped rooms; unauthenticated guests may ONLY watch public tour seats.
    this.io.use(async (socket, next) => {
      try {
        const token = extractSocketToken(socket);
        if (!token) {
          socket.user = null;
          socket.isGuest = true;
          return next();
        }

        let decoded;
        try {
          decoded = jwt.verify(token, env.JWT_SECRET);
        } catch {
          return next(new Error('Unauthorized: invalid or expired token'));
        }

        if (decoded.twoFactorTemp) {
          return next(new Error('Unauthorized: 2FA verification required'));
        }

        const session = await prisma.session.findFirst({
          where: { userId: decoded.id, token },
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
                role: true,
                agencyRole: true,
                supportDepartments: true,
                companyId: true,
                status: true,
                deletedAt: true,
              }
            }
          }
        });

        if (!session || !session.user || session.user.deletedAt || session.user.status === 'Suspended') {
          return next(new Error('Unauthorized: session inactive or account suspended'));
        }

        socket.user = session.user;
        socket.isGuest = false;
        return next();
      } catch (err) {
        return next(new Error('Unauthorized'));
      }
    });

    this.io.on('connection', (socket) => {
      // Auto-join scoped rooms for authenticated users
      if (socket.user) {
        socket.join(`user:${socket.user.id}`);
        if (!this.onlineUsers.has(socket.user.id)) {
          this.onlineUsers.set(socket.user.id, new Set());
        }
        this.onlineUsers.get(socket.user.id).add(socket.id);

        if (socket.user.companyId) {
          socket.join(`company:${socket.user.companyId}`);
          const agencyRole = String(socket.user.agencyRole || 'OWNER').trim().toUpperCase();
          if (socket.user.role === ROLES.VENDOR && ['OWNER', 'MANAGER'].includes(agencyRole)) {
            socket.join(`company-chat:${socket.user.companyId}`);
            if (!this.onlineCompanyManagers.has(socket.user.companyId)) {
              this.onlineCompanyManagers.set(socket.user.companyId, new Set());
            }
            this.onlineCompanyManagers.get(socket.user.companyId).add(socket.id);
          }
        }
        if (socket.user.role === ROLES.VENDOR) {
          socket.join('vendors');
        }
        if (isAdminStaffRole(socket.user.role)) {
          socket.join('admin');
        }

        socket.on('disconnect', () => {
          const userSet = this.onlineUsers.get(socket.user.id);
          if (userSet) {
            userSet.delete(socket.id);
            if (userSet.size === 0) this.onlineUsers.delete(socket.user.id);
          }
          if (socket.user.companyId) {
            const compSet = this.onlineCompanyManagers.get(socket.user.companyId);
            if (compSet) {
              compSet.delete(socket.id);
              if (compSet.size === 0) this.onlineCompanyManagers.delete(socket.user.companyId);
            }
          }
        });
      }

      // Public tour seat map subscription (allowed for guests & authenticated users)
      socket.on('join-tour', (tourId) => {
        if (!isValidRoomId(tourId)) return;
        socket.join(`tour:${tourId}`);
      });

      socket.on('leave-tour', (tourId) => {
        if (!isValidRoomId(tourId)) return;
        socket.leave(`tour:${tourId}`);
      });

      // Real-time Chat Events (Authenticated + Ownership & OWNER/MANAGER verified)
      socket.on('chat:join', async (conversationId) => {
        if (!socket.user || !isValidRoomId(conversationId)) return;
        try {
          const conv = await prisma.conversation.findUnique({
            where: { id: conversationId },
            select: { id: true, userId: true, companyId: true }
          });
          if (!conv) return;

          const isOwner = conv.userId === socket.user.id;
          const agencyRole = String(socket.user.agencyRole || 'OWNER').trim().toUpperCase();
          const isCompanyChatMember =
            socket.user.role === ROLES.VENDOR &&
            ['OWNER', 'MANAGER'].includes(agencyRole) &&
            Boolean(socket.user.companyId) &&
            conv.companyId === socket.user.companyId;
          const isAdmin = isAdminStaffRole(socket.user.role);

          if (isOwner || isCompanyChatMember || isAdmin) {
            socket.join(`chat:${conversationId}`);
          }
        } catch (err) {
          console.error('[Socket chat:join error]:', err.message);
        }
      });

      socket.on('chat:leave', (conversationId) => {
        if (!isValidRoomId(conversationId)) return;
        socket.leave(`chat:${conversationId}`);
      });

      socket.on('chat:typing', ({ conversationId, senderName, isTyping } = {}) => {
        if (!socket.user || !isValidRoomId(conversationId)) return;
        if (isAdminStaffRole(socket.user.role)) return;
        if (socket.user.role === ROLES.VENDOR) {
          const agencyRole = String(socket.user.agencyRole || 'OWNER').trim().toUpperCase();
          if (!['OWNER', 'MANAGER'].includes(agencyRole)) return;
        }
        const room = `chat:${conversationId}`;
        if (!socket.rooms.has(room)) return;

        const derivedRole = socket.user.role === ROLES.VENDOR ? 'VENDOR' : 'USER';

        socket.to(room).emit('chat:typing', {
          conversationId,
          senderName: socket.user.name || senderName || 'İstifadəçi',
          senderRole: derivedRole,
          isTyping: Boolean(isTyping),
        });
      });

      // Real-time Ticket Events (Authenticated + Ownership & Agency Isolation verified)
      socket.on('ticket:join', async (ticketId) => {
        if (!socket.user || !isValidRoomId(ticketId)) return;
        try {
          const ticket = await prisma.supportTicket.findUnique({
            where: { id: ticketId },
            select: {
              id: true,
              userId: true,
              companyId: true,
              requesterType: true,
              department: true,
              category: true,
              assignedAdminId: true,
            }
          });
          if (!ticket) return;

          if (isAdminStaffRole(socket.user.role)) {
            if (socket.user.role === ROLES.SUPPORT_AGENT) {
              let allowedDepts = [];
              try {
                const raw = socket.user.supportDepartments;
                allowedDepts = Array.isArray(raw) ? raw : raw ? JSON.parse(raw) : [];
              } catch {
                allowedDepts = [];
              }
              const deptKey = String(ticket.department || ticket.category || 'OTHER').toUpperCase();
              const isAssigned = ticket.assignedAdminId === socket.user.id;
              if (!isAssigned && !allowedDepts.map((d) => String(d).toUpperCase()).includes(deptKey)) {
                return;
              }
            }
            socket.join(`ticket:${ticketId}`);
            return;
          }

          if (socket.user.role === ROLES.VENDOR) {
            const agencyRole = String(socket.user.agencyRole || 'OWNER').toUpperCase();
            if (agencyRole === 'GUIDE') return;
            const isOwnAgencyTicket =
              (ticket.requesterType || 'CUSTOMER') === 'AGENCY' &&
              Boolean(socket.user.companyId) &&
              ticket.companyId === socket.user.companyId;
            if (!isOwnAgencyTicket) return;

            if (agencyRole === 'ACCOUNTANT') {
              const dept = String(ticket.department || ticket.category || '').toUpperCase();
              if (dept !== 'FINANCE_PAYOUT' && dept !== 'FINANCIAL_DISPUTE') return;
            }
            socket.join(`ticket:${ticketId}`);
            return;
          }

          // Customer (Web): yalnız öz bileti
          if (ticket.userId === socket.user.id) {
            socket.join(`ticket:${ticketId}`);
          }
        } catch (err) {
          console.error('[Socket ticket:join error]:', err.message);
        }
      });

      socket.on('ticket:leave', (ticketId) => {
        if (!isValidRoomId(ticketId)) return;
        socket.leave(`ticket:${ticketId}`);
      });

      // Real-time Tender Events (Authenticated + Owner / Vendor / SuperAdmin verified)
      socket.on('tender:join', async (requestId) => {
        if (!socket.user || !isValidRoomId(requestId)) return;
        try {
          const requestRecord = await prisma.customTourRequest.findUnique({
            where: { id: requestId },
            select: { id: true, userId: true }
          });
          if (!requestRecord) return;

          const isOwner = requestRecord.userId === socket.user.id;
          const isVendor = socket.user.role === ROLES.VENDOR;
          const isAdmin = socket.user.role === ROLES.SUPERADMIN;

          if (isOwner || isVendor || isAdmin) {
            socket.join(`tender:${requestId}`);
          }
        } catch (err) {
          console.error('[Socket tender:join error]:', err.message);
        }
      });

      socket.on('tender:leave', (requestId) => {
        if (!isValidRoomId(requestId)) return;
        socket.leave(`tender:${requestId}`);
      });
    });
  }

  /**
   * Çat otağına yeni mesaj yayımlayır (Yalnız səlahiyyətli otaqlara)
   */
  broadcastChatMessage(conversationId, messageData, meta = {}) {
    if (!this.io || !conversationId) return;

    const emitEvents = (userId, companyId, unreadCountUser, unreadCountVendor) => {
      if (messageData) {
        this.emitToRooms(
          [
            `chat:${conversationId}`,
            userId ? `user:${userId}` : null,
            companyId ? `company-chat:${companyId}` : null,
          ],
          'chat:new_message',
          messageData
        );
      }

      this.emitToRooms(
        [
          `chat:${conversationId}`,
          userId ? `user:${userId}` : null,
          companyId ? `company-chat:${companyId}` : null,
          'admin',
        ],
        'chat:conversation_updated',
        {
          conversationId,
          lastMessageText: messageData?.content || (meta.status === 'BLOCKED' ? 'Söhbət bloklandı' : 'Fayl göndərildi'),
          lastMessageAt: messageData?.createdAt || new Date(),
          unreadCountUser,
          unreadCountVendor,
          senderRole: messageData?.senderRole,
          senderId: messageData?.senderId,
          companyId,
          userId,
          ...(meta.status ? { status: meta.status } : {}),
        }
      );
    };

    if (meta.userId || meta.companyId) {
      emitEvents(meta.userId, meta.companyId, meta.unreadCountUser, meta.unreadCountVendor);
      return;
    }

    prisma.conversation
      .findUnique({
        where: { id: conversationId },
        select: { userId: true, companyId: true, unreadCountUser: true, unreadCountVendor: true }
      })
      .then((conv) => {
        if (conv) {
          emitEvents(conv.userId, conv.companyId, conv.unreadCountUser, conv.unreadCountVendor);
        } else {
          emitEvents(null, null, meta.unreadCountUser, meta.unreadCountVendor);
        }
      })
      .catch(() => {
        emitEvents(null, null, meta.unreadCountUser, meta.unreadCountVendor);
      });
  }

  /**
   * Çat oxundu statusunu yayımlayır
   */
  broadcastChatRead(conversationId, readerRole) {
    if (!this.io || !conversationId) return;
    this.io.to(`chat:${conversationId}`).emit('chat:read', { conversationId, readerRole });
  }

  /**
   * Bilet otağına və əlaqəli istifadəçi/şirkət/admin otaqlarına yeni cavab yayımlayır
   */
  broadcastTicketReply(ticketId, reply, ticket) {
    if (!this.io || !ticketId) return;

    const visibility = reply?.visibility || (reply?.isInternalNote ? 'INTERNAL_NOTE' : 'PUBLIC');
    const isAgencyTicket = (ticket?.requesterType || 'CUSTOMER') === 'AGENCY';

    // Daxili qeyd: yalnız Admin (Support) heyəti görür
    if (reply?.isInternalNote || visibility === 'INTERNAL_NOTE') {
      this.emitToRooms(['admin'], 'ticket:reply', { ticketId, reply, ticket });
      this.emitToRooms(['admin'], 'ticket:updated', { ticketId, status: ticket?.status, ticket });
      return;
    }

    // Legacy / staff-only qeydlər: müştəri görmür; Agentlik yalnız öz AGENCY biletində iştirak edir
    if (visibility === 'SUPPORT_AGENCY') {
      const staffRooms = [
        isAgencyTicket && ticket?.companyId ? `company:${ticket.companyId}` : null,
        'admin',
      ];
      this.emitToRooms(staffRooms, 'ticket:reply', { ticketId, reply, ticket });
      this.emitToRooms(staffRooms, 'ticket:updated', { ticketId, status: ticket?.status, ticket });
      return;
    }

    // Açıq yazışma (PUBLIC)
    // QEYD: Müştəri biletləri (CUSTOMER) heç vaxt company:<id> otağına yayımlanmır!
    const scopedRooms = [
      `ticket:${ticketId}`,
      ticket?.userId ? `user:${ticket.userId}` : null,
      isAgencyTicket && ticket?.companyId ? `company:${ticket.companyId}` : null,
      'admin',
    ];
    this.emitToRooms(scopedRooms, 'ticket:reply', { ticketId, reply, ticket });
    this.emitToRooms(scopedRooms, 'ticket:updated', { ticketId, status: ticket?.status, ticket });
  }

  /**
   * Bilet statusu dəyişməsini əlaqəli otaqlara yayımlayır
   */
  broadcastTicketStatusChange(ticketId, ticket) {
    if (!this.io || !ticketId) return;
    const isAgencyTicket = (ticket?.requesterType || 'CUSTOMER') === 'AGENCY';
    const scopedRooms = [
      `ticket:${ticketId}`,
      ticket?.userId ? `user:${ticket.userId}` : null,
      isAgencyTicket && ticket?.companyId ? `company:${ticket.companyId}` : null,
      'admin',
    ];
    this.emitToRooms(scopedRooms, 'ticket:status_change', { ticketId, ticket });
    this.emitToRooms(scopedRooms, 'ticket:updated', { ticketId, ticket });
  }

  /**
   * Yeni bilet yaradıldıqda yalnız əlaqəli istifadəçi, (AGENCY biletdirsə) şirkət və admin otaqlarına bildiriş yayımlayır
   */
  broadcastTicketCreated(ticket) {
    if (!this.io || !ticket) return;
    const isAgencyTicket = (ticket?.requesterType || 'CUSTOMER') === 'AGENCY';
    this.emitToRooms(
      [
        ticket.userId ? `user:${ticket.userId}` : null,
        isAgencyTicket && ticket.companyId ? `company:${ticket.companyId}` : null,
        'admin',
      ],
      'ticket:created',
      ticket
    );
  }

  /**
   * B2B Tender: Yeni fərdi tur sorğusunu yalnız autentifikasiyalı tərəfdaşlara, sahibinə və adminə yayımlayır
   */
  broadcastTenderNewRequest(tender) {
    if (!this.io || !tender) return;
    this.emitToRooms(
      ['vendors', 'admin', tender.userId ? `user:${tender.userId}` : null],
      'tender:new_request',
      tender
    );
  }

  /**
   * B2B Tender: Yeni təklif (Bid) daxil olduqda yalnız sorğu otağına, müştəriyə, şirkətə və adminə yayımlayır
   */
  broadcastTenderNewBid(requestId, userId, bid) {
    if (!this.io || !requestId) return;
    this.emitToRooms(
      [`tender:${requestId}`, userId ? `user:${userId}` : null, 'admin'],
      'tender:new_bid',
      { requestId, bid }
    );
    this.emitToRooms(
      [
        `tender:${requestId}`,
        userId ? `user:${userId}` : null,
        bid?.companyId ? `company:${bid.companyId}` : null,
        'admin',
      ],
      'tender:bid_updated',
      { requestId }
    );
  }

  /**
   * B2B Tender: Qalib təklif qəbul olunduqda yalnız əlaqəli otaqlara yayımlayır
   */
  broadcastTenderBidAccepted(data) {
    if (!this.io || !data) return;
    this.emitToRooms(
      [
        data.requestId ? `tender:${data.requestId}` : null,
        data.companyId ? `company:${data.companyId}` : null,
        data.userId ? `user:${data.userId}` : null,
        'admin',
      ],
      'tender:bid_accepted',
      data
    );
  }

  /**
   * Minik statusunu yalnız turun aid olduğu şirkətin ofisinə/bələdçilərinə və adminə yayımlayır
   */
  broadcastPassengerCheckIn(eventData) {
    if (!this.io || !eventData) return;

    if (eventData.companyId) {
      this.emitToRooms([`company:${eventData.companyId}`, 'admin'], 'passenger:checked-in', eventData);
      return;
    }

    if (eventData.tourId) {
      prisma.tour
        .findUnique({ where: { id: eventData.tourId }, select: { companyId: true } })
        .then((tour) => {
          this.emitToRooms(
            [tour?.companyId ? `company:${tour.companyId}` : null, 'admin'],
            'passenger:checked-in',
            eventData
          );
        })
        .catch(() => {
          this.emitToRooms(['admin'], 'passenger:checked-in', eventData);
        });
    }
  }

  /**
   * Tur otağına real-vaxt oturacaq kilidlənməsini yayımlayır
   */
  broadcastSeatLocked(tourId, seatNumbers, userId, expiresAt, extra = {}) {
    if (!this.io || !tourId) return;
    this.io.to(`tour:${tourId}`).emit('seats:locked', {
      tourId,
      seatNumbers: Array.isArray(seatNumbers) ? seatNumbers : [seatNumbers],
      lockedBy: userId,
      expiresAt,
      ...extra
    });
  }

  /**
   * Tur otağına real-vaxt oturacaq azad olunmasını yayımlayır
   */
  broadcastSeatReleased(tourId, seatNumbers, extra = {}) {
    if (!this.io || !tourId) return;
    this.io.to(`tour:${tourId}`).emit('seats:released', {
      tourId,
      seatNumbers: Array.isArray(seatNumbers) ? seatNumbers : [seatNumbers],
      ...extra
    });
  }

  // WhatsApp helper
  async sendWhatsApp(params) {
    return whatsappProvider.sendMessage(params);
  }

  // SMS helper
  async sendSms(params) {
    return smsProvider.sendSms(params);
  }

  getMailTransporter() {
    const smtpHost = process.env.SMTP_HOST || env.SMTP_HOST;
    if (!smtpHost) return null;

    if (!this.mailTransporter) {
      const smtpPort = Number(process.env.SMTP_PORT || env.SMTP_PORT || 587);
      const smtpUser = process.env.SMTP_USER || env.SMTP_USER;
      const smtpPass = process.env.SMTP_PASS || env.SMTP_PASS;

      this.mailTransporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        ...(smtpUser && smtpPass ? { auth: { user: smtpUser, pass: smtpPass } } : {}),
      });
    }

    return this.mailTransporter;
  }

  async send(data) {
    const { userId, type, title, message, email } = data;
    console.log(`[Notification Alert] [Type: ${type || 'GENERAL'}] To: ${email || userId || 'N/A'}. Title: ${title}.`);

    // 1. WebSocket vasitəsilə anlıq bildiriş göndərilməsi (istifadəçinin şəxsi otağına)
    if (this.io && userId) {
      this.io.to(`user:${userId}`).emit('notification', {
        type: type || 'GENERAL',
        title,
        message,
        createdAt: new Date()
      });
    }

    // 2. Email bildirişinin göndərilməsi (Yalnız SMTP_HOST konfiqurasiya edilibsə)
    if (email) {
      const transporter = this.getMailTransporter();
      if (!transporter) {
        console.log(`[Notification Email] SMTP_HOST konfiqurasiya edilməyib; email göndərilməsi ötürüldü (To: ${email}, Subject: ${title}).`);
        return;
      }

      try {
        await transporter.sendMail({
          from: process.env.SMTP_FROM || env.SMTP_FROM || 'no-reply@toursales.az',
          to: email,
          subject: title,
          text: message,
        });
      } catch (err) {
        console.error('[Notification Email Error] Email göndərilərkən xəta yarandı:', err.message);
      }
    }
  }
}

export const notificationsService = new NotificationsService();
export { whatsappProvider, smsProvider };
export default notificationsService;

