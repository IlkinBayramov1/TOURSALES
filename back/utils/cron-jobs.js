import cron from 'node-cron';
import prisma from '../config/db.js';
import env from '../config/env.js';
import whatsappProvider from '../modules/notifications/whatsapp.provider.js';
import notificationsService from '../modules/notifications/notifications.service.js';
import subscriptionsService from '../modules/subscriptions/subscriptions.service.js';
import financeService from '../modules/finance/finance.service.js';
import ticketsService from '../modules/tickets/tickets.service.js';
import chatService from '../modules/chat/chat.service.js';

let scheduledTasks = [];

export const stopCronJobs = () => {
  for (const task of scheduledTasks) {
    try {
      task.stop();
    } catch (err) {
      console.error('[Cron Job] Task dayandırılarkən xəta:', err.message);
    }
  }
  scheduledTasks = [];
};

export const startCronJobs = () => {
  if (scheduledTasks.length > 0) {
    stopCronJobs();
  }

  // 1. Hər gün saat 00:00-da işləyir (Abunəlik, Arxivlənmə, Sessiya və Tender Təmizliyi)
  const dailyTask = cron.schedule('0 0 * * *', async () => {
    try {
      const now = new Date();

      // 1. Vaxtı keçmiş Pending abunəlik ödənişlərini 'Overdue' edirik
      await prisma.subscriptionPayment.updateMany({
        where: {
          dueDate: { lt: now },
          status: 'Pending'
        },
        data: {
          status: 'Overdue'
        }
      });

      // 2. Başlama tarixi keçmiş turları 'Archived' statusuna gətiririk
      await prisma.tour.updateMany({
        where: {
          startDate: { lt: now },
          status: 'Active'
        },
        data: {
          status: 'Archived'
        }
      });

      // 3. Müddəti bitmiş RefreshSession və köhnəlmiş Session qeydlərinin təmizlənməsi
      await prisma.refreshSession.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { revokedAt: { lt: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) } }
          ]
        }
      });

      const sessionExpiryCutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      await prisma.session.deleteMany({
        where: {
          createdAt: { lt: sessionExpiryCutoff }
        }
      });

      // 4. Müddəti bitmiş fərdi tur tender sorğularını (CustomTourRequest) 'EXPIRED' edirik
      await prisma.customTourRequest.updateMany({
        where: {
          expiresAt: { lt: now },
          status: { in: ['OPEN_FOR_BIDS', 'BIDS_REVIEW'] }
        },
        data: {
          status: 'EXPIRED'
        }
      });

      // 5. Avtomatik abunəlik uzadılması (Balansdan avto-çıxılma)
      await subscriptionsService.processSubscriptionAutoRenewals();
    } catch (error) {
      console.error('[Cron Job] Gündəlik iş zamanı xəta yarandı:', error);
    }
  });

  // 2. Hər 30 dəqiqədən bir işləyir: WhatsApp 24h və 2h çıxış xatırlatmaları
  const departureReminderTask = cron.schedule('*/30 * * * *', async () => {
    try {
      const now = new Date();
      const in25Hours = new Date(now.getTime() + 25 * 60 * 60 * 1000);
      const in23Hours = new Date(now.getTime() + 23 * 60 * 60 * 1000);
      const in2Hours = new Date(now.getTime() + 2.5 * 60 * 60 * 1000);
      const in1Hour = new Date(now.getTime() + 1 * 60 * 60 * 1000);

      // A) 24 saat qalmış xatırlatma
      const tours24h = await prisma.tour.findMany({
        where: {
          startDate: { gte: in23Hours, lte: in25Hours },
          status: 'Active',
          deletedAt: null
        },
        include: {
          guide: true,
          bookings: { where: { status: 'CONFIRMED', deletedAt: null } }
        }
      });

      for (const tour of tours24h) {
        const template24h = tour.type === 'FOREIGN' ? 'flight_reminder_24h' : 'departure_reminder_24h';
        for (const booking of tour.bookings) {
          const alreadySent = await prisma.notificationDeliveryLog.findFirst({
            where: {
              bookingId: booking.id,
              templateName: { in: [template24h, 'departure_reminder_24h', 'flight_reminder_24h'] }
            }
          });
          if (!alreadySent) {
            await whatsappProvider.sendDepartureReminder24h(booking, tour).catch(() => {});
          }
        }
      }

      // B) 2 saat qalmış çıxış / uçuş qeydiyyatı xatırlatması
      const tours2h = await prisma.tour.findMany({
        where: {
          startDate: { gte: in1Hour, lte: in2Hours },
          status: 'Active',
          deletedAt: null
        },
        include: {
          guide: true,
          bookings: { where: { status: 'CONFIRMED', deletedAt: null } }
        }
      });

      for (const tour of tours2h) {
        const template2h = tour.type === 'FOREIGN' ? 'flight_checkin_reminder_2h' : 'departure_reminder_2h';
        for (const booking of tour.bookings) {
          const alreadySent = await prisma.notificationDeliveryLog.findFirst({
            where: {
              bookingId: booking.id,
              templateName: { in: [template2h, 'departure_reminder_2h', 'flight_checkin_reminder_2h'] }
            }
          });
          if (!alreadySent) {
            await whatsappProvider.sendDepartureReminder2h(booking, tour).catch(() => {});
          }
        }
      }
    } catch (err) {
      console.error('[Cron Job WhatsApp Reminder Error]', err.message);
    }
  });

  // 3. Hər 1 saatdan bir: Bitmiş turların Escrow azad edilməsi, 30/70 Depozit Qalıq Ödəniş Xatırlatmaları, Gecikmə Monitorinqi və Müddəti Bitmiş Tenderlər
  const hourlyTask = cron.schedule('0 * * * *', async () => {
    try {
      const now = new Date();
      const frontendUrl = (env.FRONTEND_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');

      // Bitmiş turların Escrow (pendingBalance -> availableBalance) azad edilməsi
      await financeService.releaseCompletedTourEscrow();

      // Müddəti bitmiş fərdi tur sorğularının statusunu yenilə
      await prisma.customTourRequest.updateMany({
        where: {
          expiresAt: { lt: now },
          status: { in: ['OPEN_FOR_BIDS', 'BIDS_REVIEW'] }
        },
        data: { status: 'EXPIRED' }
      });

      // Support Biletləri SLA: "Cavablandırıldı" 5 gün cavabsız -> Xəbərdarlıq; +2 gün -> Avto-bağlanma
      await ticketsService.processSupportTicketSla({ now });

      // Qalıq borcu olan aktiv rezervasiyaları tap
      const pendingDeposits = await prisma.booking.findMany({
        where: {
          paymentType: 'DEPOSIT',
          paymentStatus: { in: ['PARTIALLY_PAID', 'PENDING'] },
          status: { in: ['CONFIRMED', 'PENDING'] },
          deletedAt: null,
          depositDueDate: { not: null }
        },
        include: { tour: true }
      });

      for (const booking of pendingDeposits) {
        const dueDate = new Date(booking.depositDueDate);
        const diffMs = dueDate.getTime() - now.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);
        const remaining = Number(booking.remainingAmount);

        if (remaining <= 0) continue;

        const balanceUrl = `${frontendUrl}/pay/balance/${booking.id}?token=${booking.balanceToken}`;
        const dueDateStr = dueDate.toLocaleDateString('az-AZ');

        // A) 7 gün qalmış xatırlatma
        if (diffDays <= 7 && diffDays > 6) {
          const alreadySent = await prisma.notificationDeliveryLog.findFirst({
            where: { bookingId: booking.id, templateName: 'deposit_reminder_7d' }
          });
          if (!alreadySent) {
            await whatsappProvider.sendWhatsAppMessage({
              to: booking.contactNumber,
              templateName: 'deposit_reminder_7d',
              bodyText: `Hörmətli ${booking.passengerName}, ${booking.tour.title} turu üçün qalan ${remaining} AZN depozit məbləğinin son ödənişinə 7 gün qaldı (Son tarix: ${dueDateStr}). Qalıq ödəniş linkiniz: ${balanceUrl}`,
              bookingId: booking.id
            }).catch(() => {});
          }
        }

        // B) 3 gün qalmış xatırlatma
        if (diffDays <= 3 && diffDays > 2) {
          const alreadySent = await prisma.notificationDeliveryLog.findFirst({
            where: { bookingId: booking.id, templateName: 'deposit_reminder_3d' }
          });
          if (!alreadySent) {
            await whatsappProvider.sendWhatsAppMessage({
              to: booking.contactNumber,
              templateName: 'deposit_reminder_3d',
              bodyText: `Hörmətli ${booking.passengerName}, ${booking.tour.title} turu üçün qalan ${remaining} AZN məbləğin son ödənişinə 3 gün qaldı. Zəhmət olmasa ödənişi vaxtında tamamlayın: ${balanceUrl}`,
              bookingId: booking.id
            }).catch(() => {});
          }
        }

        // C) 24 saat (1 gün) qalmış təcili xəbərdarlıq
        if (diffDays <= 1 && diffDays > 0) {
          const alreadySent = await prisma.notificationDeliveryLog.findFirst({
            where: { bookingId: booking.id, templateName: 'deposit_reminder_1d' }
          });
          if (!alreadySent) {
            await whatsappProvider.sendWhatsAppMessage({
              to: booking.contactNumber,
              templateName: 'deposit_reminder_1d',
              bodyText: `DIQQET: Sabah ${booking.tour.title} turu üçün qalan ${remaining} AZN depozit ödənişinin son günüdür. Bronunuzun ləğv edilməməsi üçün indi ödəyin: ${balanceUrl}`,
              bookingId: booking.id
            }).catch(() => {});
          }
        }

        // D) Son tarix keçibsə -> OVERDUE statusu
        if (diffDays < 0 && booking.paymentStatus !== 'OVERDUE') {
          await prisma.booking.update({
            where: { id: booking.id },
            data: { paymentStatus: 'OVERDUE' }
          });
        }
      }
    } catch (err) {
      console.error('[Cron Job Deposit Reminder Error]', err.message);
    }
  });

  // 4. Hər 5 dəqiqədən bir: 15 dəqiqədən köhnə ödənilməmiş PENDING rezervasiyaların ləğvi və oturacaqların azad edilməsi
  const expiredPendingBookingsTask = cron.schedule('*/5 * * * *', async () => {
    try {
      const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000);
      const staleBookings = await prisma.booking.findMany({
        where: {
          status: 'PENDING',
          paymentStatus: 'PENDING',
          paidAmount: 0,
          createdAt: { lt: fifteenMinutesAgo },
          deletedAt: null
        },
        select: {
          id: true,
          tourId: true,
          busSeatNumber: true
        }
      });

      if (staleBookings.length === 0) return;

      const staleIds = staleBookings.map((b) => b.id);
      await prisma.booking.updateMany({
        where: {
          id: { in: staleIds },
          status: 'PENDING',
          paymentStatus: 'PENDING',
          paidAmount: 0
        },
        data: {
          status: 'CANCELLED',
          paymentStatus: 'EXPIRED'
        }
      });

      for (const b of staleBookings) {
        if (b.busSeatNumber) {
          const seatNums = b.busSeatNumber
            .split(',')
            .map((s) => parseInt(s.trim(), 10))
            .filter((n) => !isNaN(n));
          if (seatNums.length > 0) {
            notificationsService.broadcastSeatReleased(b.tourId, seatNums);
          }
        }
      }
    } catch (err) {
      console.error('[Cron Job Expired Pending Bookings Error]', err.message);
    }
  });

  // 5. Hər 2 dəqiqədən bir: Müştəri Çatı (10 dəq oxunmayan tək WA/Email + 24 saat cavabsız Dəstək təklifi)
  const chatNotificationTask = cron.schedule('*/2 * * * *', async () => {
    try {
      await chatService.processChatNotificationTimers({
        now: new Date(),
        frontendWebUrl: env.FRONTEND_WEB_URL,
        frontendVendorUrl: env.FRONTEND_VENDOR_URL,
      });
    } catch (err) {
      console.error('[Cron Job Chat Notifications Error]', err.message);
    }
  });

  scheduledTasks = [
    dailyTask,
    departureReminderTask,
    hourlyTask,
    expiredPendingBookingsTask,
    chatNotificationTask,
  ];
};

export default startCronJobs;
