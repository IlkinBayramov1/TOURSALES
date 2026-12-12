import crypto from 'crypto';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import { ROLES } from '../../config/constants.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import { generateExcel } from '../../utils/excel-generator.js';
import ApiError from '../../core/api.error.js';
import notificationsService from '../notifications/notifications.service.js';
import whatsappProvider from '../notifications/whatsapp.provider.js';
import ledgerService from '../finance/ledger.service.js';
import riskEngine from '../security/risk.engine.js';
import { campaignsService } from '../campaigns/campaigns.service.js';
import pricingEngine from '../tours/pricing.engine.js';
import seatService, { parseVendorHoldSeats } from '../tours/seat.service.js';
import { resolveCompanyPlan, getCommissionRateForTour, getPlanEntitlements } from '../subscriptions/plan.helper.js';

function timingSafeTokenMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function safeJsonArray(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function parseBookingPassengers(b) {
  let passList = [];
  if (b?.passengersData) {
    try {
      const parsed = typeof b.passengersData === 'string' ? JSON.parse(b.passengersData) : b.passengersData;
      if (Array.isArray(parsed)) passList = parsed;
    } catch {
      passList = [];
    }
  }

  if (passList.length === 0) {
    const fullNameBase = [b?.passengerName, b?.passengerSurname].filter(Boolean).join(' ').trim() || 'Sərnişin';
    const seatNums = b?.busSeatNumber
      ? String(b.busSeatNumber)
          .split(',')
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => !isNaN(n))
      : [];

    if (seatNums.length > 0) {
      passList = seatNums.map((seatNum, idx) => ({
        seatNumber: seatNum,
        fullName: idx === 0 ? fullNameBase : `${fullNameBase} (${idx + 1})`,
        phone: b?.contactNumber || '',
        finCode: b?.passengerPassport || '',
        isCheckedIn: Boolean(b?.isCheckedIn),
      }));
    } else {
      const seatsCount = Math.max(1, Number(b?.seats || 1));
      passList = Array.from({ length: seatsCount }, (_, idx) => ({
        seatNumber: idx + 1,
        fullName: idx === 0 ? fullNameBase : `${fullNameBase} (${idx + 1})`,
        phone: b?.contactNumber || '',
        finCode: b?.passengerPassport || '',
        isCheckedIn: Boolean(b?.isCheckedIn),
      }));
    }
  }

  return passList.map((p, idx) => ({
    seatNumber: p?.seatNumber !== undefined && p?.seatNumber !== null ? Number(p.seatNumber) : idx + 1,
    fullName: p?.fullName || [b?.passengerName, b?.passengerSurname].filter(Boolean).join(' ').trim() || `Sərnişin ${idx + 1}`,
    phone: p?.phone || b?.contactNumber || '',
    finCode: p?.finCode || b?.passengerPassport || '',
    isCheckedIn: p?.isCheckedIn !== undefined ? Boolean(p.isCheckedIn) : Boolean(b?.isCheckedIn),
  }));
}

export async function attachUsersToBookings(bookings = []) {
  if (!Array.isArray(bookings) || bookings.length === 0) return [];

  const emails = [
    ...new Set(
      bookings
        .map((b) => (b?.contactEmail ? String(b.contactEmail).trim().toLowerCase() : ''))
        .filter(Boolean)
    ),
  ];

  let userMap = new Map();
  if (emails.length > 0) {
    const users = await prisma.user.findMany({
      where: {
        email: { in: emails },
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
      },
    });
    userMap = new Map(users.map((u) => [String(u.email).toLowerCase(), u]));
  }

  return bookings.map((b) => {
    const emailKey = b?.contactEmail ? String(b.contactEmail).trim().toLowerCase() : '';
    const totalAmount = Number(b.totalAmount || 0);
    const paidAmount = Number(b.paidAmount || 0);
    const remainingAmount = Number(
      b.remainingAmount !== null && b.remainingAmount !== undefined
        ? b.remainingAmount
        : Math.max(0, totalAmount - paidAmount)
    );
    const passengers = parseBookingPassengers(b);

    return {
      ...b,
      bookingCode: b.id,
      bookingNumber: b.id,
      totalAmount,
      totalPrice: totalAmount,
      paidAmount,
      remainingAmount,
      passengers,
      documents: safeJsonArray(b.documents),
      user: emailKey ? userMap.get(emailKey) || null : null,
      transactions: Array.isArray(b.transactions)
        ? b.transactions.map((tx) => ({
            ...tx,
            amount: Number(tx.amount || 0),
            commission: tx.commission !== null && tx.commission !== undefined ? Number(tx.commission) : null,
            netAmount: tx.netAmount !== null && tx.netAmount !== undefined ? Number(tx.netAmount) : null,
          }))
        : [],
    };
  });
}

class BookingsService {
  async getAll(filters = {}, companyId = null) {
    const { tourType, paymentStatus, channel, startDate, endDate, search } = filters;

    const where = {
      deletedAt: null
    };

    if (companyId) {
      where.companyId = companyId;
    }
    if (paymentStatus) {
      where.paymentStatus = paymentStatus;
    }
    if (channel) {
      where.bookingChannel = channel;
    }
    if (tourType) {
      where.tour = { type: tourType, deletedAt: null };
    }
    if (startDate || endDate) {
      where.bookingDate = {};
      if (startDate) where.bookingDate.gte = new Date(startDate);
      if (endDate) where.bookingDate.lte = new Date(endDate);
    }
    if (search) {
      where.OR = [
        { id: { contains: search } },
        { passengerName: { contains: search } },
        { passengerSurname: { contains: search } },
        { contactEmail: { contains: search } },
        { contactNumber: { contains: search } },
        { busSeatNumber: { contains: search } },
        { passengersData: { contains: search } }
      ];
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        tour: {
          select: {
            id: true,
            title: true,
            type: true,
            startDate: true,
            endDate: true,
            meetingPointAddress: true,
            busPlateNumber: true,
            driverName: true,
            driverPhone: true
          }
        },
        company: {
          select: { id: true, name: true }
        },
        transactions: {
          orderBy: { createdAt: 'desc' }
        }
      },
      orderBy: { bookingDate: 'desc' }
    });

    return attachUsersToBookings(bookings);
  }

  async getById(id, optionsOrCompanyId = null) {
    const booking = await prisma.booking.findFirst({
      where: { id, deletedAt: null },
      include: {
        tour: {
          include: {
            company: {
              select: {
                id: true,
                name: true,
                logoUrl: true,
                phoneNumber: true,
                email: true,
                iban: true,
                voen: true,
                availableBalance: true
              }
            },
            guide: {
              select: { id: true, name: true, email: true, phoneNumber: true }
            }
          }
        },
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            phoneNumber: true,
            email: true,
            iban: true,
            voen: true,
            availableBalance: true
          }
        },
        transactions: true
      }
    });

    if (!booking) return null;

    if (typeof optionsOrCompanyId === 'string') {
      if (booking.companyId !== optionsOrCompanyId) {
        throw ApiError.forbidden('Bu rezervasiyaya baxmaq üçün icazəniz yoxdur.');
      }
      return booking;
    }

    if (optionsOrCompanyId && typeof optionsOrCompanyId === 'object') {
      const { user = null, balanceToken = null } = optionsOrCompanyId;
      const hasValidToken = timingSafeTokenMatch(balanceToken, booking.balanceToken);
      const isSuperAdmin = user?.role === ROLES.SUPERADMIN;
      const isCompanyStaff = Boolean(
        user?.companyId &&
        (booking.companyId === user.companyId || booking.tour?.companyId === user.companyId)
      );
      const isOwner = Boolean(
        user?.email && booking.contactEmail && booking.contactEmail.toLowerCase() === user.email.toLowerCase()
      );

      if (!isSuperAdmin && !isCompanyStaff && !isOwner && !hasValidToken) {
        if (!user) {
          throw ApiError.unauthorized('Rezervasiyaya baxmaq üçün daxil olun və ya etibarlı token təqdim edin.');
        }
        throw ApiError.forbidden('Bu rezervasiyaya baxmaq üçün icazəniz yoxdur.');
      }

      if (!isSuperAdmin && !isCompanyStaff) {
        const sanitizeCompany = (c) => {
          if (!c) return c;
          const { iban, voen, availableBalance, ...safe } = c;
          return safe;
        };
        booking.company = sanitizeCompany(booking.company);
        if (booking.tour?.company) {
          booking.tour.company = sanitizeCompany(booking.tour.company);
        }
        if (!user) {
          delete booking.balanceToken;
        }
      }
    }

    return booking;
  }

  async create(data, companyId = null, bookingChannel = 'PLATFORM', files = [], reqUser = null) {
    const requestedSeats = parseInt(data.seats, 10);
    if (isNaN(requestedSeats) || requestedSeats <= 0) {
      throw ApiError.badRequest('Oturacaq sayı müsbət ədəd olmalıdır.');
    }

    const tour = await prisma.tour.findFirst({
      where: { id: data.tourId, deletedAt: null },
      include: { company: { include: { plan: true } } }
    });

    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const targetCompanyId = companyId || tour.companyId;

    const customer = await prisma.user.findFirst({
      where: { email: data.contactEmail, deletedAt: null }
    });

    // ID Generasiyası
    const id = await generateUniqueId('TR', 'booking');

    // Dinamik qiymətləndirmə (pricingEngine ilə vahid hesablama)
    const startDate = new Date(tour.startDate);
    const pricing = await pricingEngine.calculateFinalPrice({
      tourId: data.tourId,
      seats: requestedSeats,
      loyaltyPoints: customer?.loyaltyPoints || 0,
      promoCode: null,
      targetCurrency: 'AZN'
    });

    let totalAmount = pricing.totalAmountAZN;

    // Promokod yoxlanışı və endirim tətbiqi
    let validatedCampaign = null;
    const usageUserId = customer?.id || reqUser?.id || null;
    if (data.promoCode && String(data.promoCode).trim()) {
      validatedCampaign = await campaignsService.validatePromoCode(
        data.promoCode,
        usageUserId,
        totalAmount,
        tour.id
      );
      totalAmount = Math.max(0, Math.round((totalAmount - Number(validatedCampaign.discountAmount || 0)) * 100) / 100);
    }

    // Ödəniş təhlükəsizliyi: yalnız MANUAL kanalda SuperAdmin və ya turun öz Vendor şirkəti nağd/ofis ödənişi ilə dərhal təsdiq edə bilər
    const isManualChannel = data.channel === 'MANUAL' || bookingChannel === 'MANUAL';
    const isPrivilegedManual = Boolean(
      isManualChannel &&
      reqUser &&
      (reqUser.role === ROLES.SUPERADMIN ||
        (reqUser.role === ROLES.VENDOR && reqUser.companyId === targetCompanyId))
    );

    // FinTech 30/70 Depozit Hesablanması
    const isDeposit = data.paymentType === 'DEPOSIT';
    const depositPercentage = Number(tour.depositPercentage || 30.0);
    const depositAmount = isDeposit ? Math.round(((totalAmount * depositPercentage) / 100) * 100) / 100 : totalAmount;

    let isPendingPayment = true;
    let paidAmount = 0.0;
    let remainingAmount = totalAmount;
    let paymentStatus = 'PENDING';

    if (isPrivilegedManual && data.paymentStatus !== 'PENDING') {
      isPendingPayment = false;
      const clientPaid = data.paidAmount !== undefined && data.paidAmount !== null && data.paidAmount !== ''
        ? parseFloat(data.paidAmount)
        : null;

      if (isDeposit) {
        if (clientPaid !== null && (!Number.isFinite(clientPaid) || clientPaid < depositAmount)) {
          throw ApiError.badRequest(`Depozit ödənişi minimum ${depositAmount} AZN (${depositPercentage}%) olmalıdır.`);
        }
        paidAmount = clientPaid !== null ? Math.min(totalAmount, clientPaid) : depositAmount;
      } else {
        if (clientPaid !== null && (!Number.isFinite(clientPaid) || clientPaid < totalAmount)) {
          throw ApiError.badRequest(`Sistemdə nisyə/borc bron rejimi mövcud deyil. Tam ödənilməli məbləğ: ${totalAmount} AZN`);
        }
        paidAmount = clientPaid !== null ? Math.min(totalAmount, clientPaid) : totalAmount;
      }

      remainingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
      paymentStatus = paidAmount >= totalAmount ? 'PAID' : (paidAmount > 0 ? 'PARTIALLY_PAID' : 'PENDING');
    }

    let depositDueDate = null;
    let balanceToken = null;
    if (isDeposit) {
      const dueDays = tour.depositDueDaysBefore !== undefined ? parseInt(tour.depositDueDaysBefore, 10) : 5;
      depositDueDate = new Date(startDate.getTime() - (dueDays * 24 * 60 * 60 * 1000));
      balanceToken = crypto.randomBytes(24).toString('hex');
    }

    // Fraud & Risk Evaluation
    const userBookingCount = customer ? await prisma.booking.count({ where: { contactEmail: data.contactEmail } }) : 0;
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const recentBookingsIn10Min = await prisma.booking.count({
      where: { contactEmail: data.contactEmail, createdAt: { gte: tenMinutesAgo } }
    });

    const riskAssessment = riskEngine.evaluateBookingRisk({
      email: data.contactEmail,
      amount: totalAmount,
      userBookingCount,
      recentBookingsIn10Min
    });

    if (riskAssessment.action === 'REJECT') {
      throw ApiError.forbidden(`Təhlükəsizlik xəbərdarlığı: Rezervasiya fırıldaqçılıq riskinə görə rədd edildi (${riskAssessment.reasons.join(', ')}).`);
    }

    // Avtobus oturacaq nömrəsi təyini (yalnız daxili turlar üçün)
    let busSeatNumber = null;
    if (tour.type === 'DOMESTIC') {
      if (data.busSeatNumber) {
        busSeatNumber = String(data.busSeatNumber);
      } else if (Array.isArray(data.seatNumbers) && data.seatNumbers.length > 0) {
        busSeatNumber = data.seatNumbers.join(',');
      } else if (Array.isArray(data.passengers) && data.passengers.length > 0) {
        busSeatNumber = data.passengers.map(p => p.seatNumber).filter(Boolean).join(',');
      }
    }

    const documentPaths = files.map(file => file.path);

    const plan = await resolveCompanyPlan(tour?.company);
    const commissionRate = getCommissionRateForTour(plan, tour?.type);

    const commissionAmount = Math.round(((paidAmount * commissionRate) / 100) * 100) / 100;
    const netAmount = Math.round((paidAmount - commissionAmount) * 100) / 100;

    const passengersData = Array.isArray(data.passengers)
      ? JSON.stringify(data.passengers)
      : (data.passengersData || null);

    let passengerPassport = data.passengerPassport || null;
    if (!passengerPassport && Array.isArray(data.passengers) && data.passengers.length > 0) {
      passengerPassport = data.passengers[0].passportNumber || null;
    }

    // --- DOUBLE DEFENSE CONCURRENCY LOCKING INSIDE ATOMIC TRANSACTION ---
    const result = await prisma.$transaction(async (tx) => {
      const activeBookings = await tx.booking.findMany({
        where: { tourId: data.tourId, status: { in: ['CONFIRMED', 'PENDING'] }, deletedAt: null },
        select: {
          id: true,
          seats: true,
          busSeatNumber: true,
          status: true,
          paymentStatus: true,
          paidAmount: true,
          contactEmail: true
        }
      });

      const normalizedEmail = String(data.contactEmail || reqUser?.email || '').trim().toLowerCase();
      const requestedSeatList = busSeatNumber
        ? busSeatNumber.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      let reusablePendingBooking = null;
      if (normalizedEmail) {
        reusablePendingBooking = activeBookings.find((b) => {
          if (b.status !== 'PENDING' || b.paymentStatus !== 'PENDING' || Number(b.paidAmount) !== 0) {
            return false;
          }
          if (String(b.contactEmail || '').trim().toLowerCase() !== normalizedEmail) {
            return false;
          }
          if (requestedSeatList.length > 0 && b.busSeatNumber) {
            const bSeats = b.busSeatNumber.split(',').map((x) => x.trim()).filter(Boolean);
            return requestedSeatList.some((s) => bSeats.includes(s));
          }
          return requestedSeatList.length === 0 && !b.busSeatNumber;
        }) || null;
      }

      const otherActiveBookings = reusablePendingBooking
        ? activeBookings.filter((b) => b.id !== reusablePendingBooking.id)
        : activeBookings;

      const liveTour = tx.tour
        ? await tx.tour.findUnique({
            where: { id: data.tourId },
            select: { maxParticipants: true, vendorHoldSeats: true }
          })
        : null;
      const effectiveMaxParticipants = liveTour?.maxParticipants ?? tour.maxParticipants;
      const vendorHoldMap = new Map(
        parseVendorHoldSeats(liveTour?.vendorHoldSeats ?? tour.vendorHoldSeats).map((h) => [h.seatNumber, h])
      );

      const currentSoldSeats = otherActiveBookings.reduce((sum, b) => sum + b.seats, 0);

      if (currentSoldSeats + requestedSeats > effectiveMaxParticipants) {
        const available = Math.max(0, effectiveMaxParticipants - currentSoldSeats);
        throw ApiError.badRequest(`Kifayət qədər boş yer yoxdur (Paralel sifariş). Qalan yer sayı: ${available}`);
      }

      if (tour.type === 'DOMESTIC' && requestedSeatList.length > 0) {
        for (const rawSeat of requestedSeatList) {
          const parsedSeatNum = parseInt(rawSeat, 10);
          if (!isNaN(parsedSeatNum) && vendorHoldMap.has(parsedSeatNum)) {
            const hold = vendorHoldMap.get(parsedSeatNum);
            throw ApiError.badRequest(
              `Seçilmiş oturacaq (#${parsedSeatNum}) xidməti yer kimi bloklanıb (${hold.reason || 'Xidməti Yer'}).`
            );
          }
        }
      }

      if (tour.type === 'DOMESTIC' && busSeatNumber) {
        const takenSeats = new Set();
        for (const b of otherActiveBookings) {
          if (b.busSeatNumber) {
            for (const s of b.busSeatNumber.split(',').map((x) => x.trim()).filter(Boolean)) {
              takenSeats.add(s);
            }
          }
        }
        for (const seatNum of requestedSeatList) {
          if (takenSeats.has(seatNum)) {
            throw ApiError.badRequest(`Seçilmiş oturacaq (${seatNum}) artıq başqa sifarişdə bron edilib.`);
          }
        }
      }

      const bookingPayload = {
        tourId: data.tourId,
        companyId: targetCompanyId,
        passengerName: data.passengerName,
        passengerSurname: data.passengerSurname,
        passengerPassport,
        contactNumber: data.contactNumber,
        contactEmail: data.contactEmail,
        seats: requestedSeats,
        busSeatNumber,
        status: isPendingPayment ? 'PENDING' : 'CONFIRMED',
        paymentStatus,
        paymentType: isDeposit ? 'DEPOSIT' : 'FULL',
        paidAmount,
        remainingAmount,
        totalAmount,
        depositDueDate,
        depositPaidAt: isDeposit && paidAmount > 0 ? new Date() : null,
        balanceToken,
        installmentMonths: parseInt(data.installmentMonths, 10) || 1,
        installmentCardType: data.installmentCardType || null,
        promoCode: validatedCampaign ? validatedCampaign.promoCode : null,
        passengersData,
        documents: JSON.stringify(documentPaths),
        bookingChannel
      };

      const targetBookingId = reusablePendingBooking ? reusablePendingBooking.id : id;
      const newBooking = reusablePendingBooking
        ? await tx.booking.update({
            where: { id: reusablePendingBooking.id },
            data: bookingPayload
          })
        : await tx.booking.create({
            data: {
              id,
              ...bookingPayload
            }
          });

      if (paidAmount > 0) {
        const txId = await generateUniqueId('TX', 'transaction');
        await tx.transaction.create({
          data: {
            id: txId,
            companyId: targetCompanyId,
            bookingId: targetBookingId,
            type: isDeposit ? 'TICKET_SALE_DEPOSIT' : 'TICKET_SALE',
            amount: paidAmount,
            commission: commissionAmount,
            netAmount: netAmount,
            status: 'Completed',
            description: `${tour.title} turu üçün ${isDeposit ? '30% Depozit' : 'Bilet'} satışı.`
          }
        });

        // İkiqat Yazılışlı Maliyyə Baş Kitabında (Financial Ledger) qeydiyyat
        await ledgerService.recordBookingSale({
          bookingId: targetBookingId,
          companyId: targetCompanyId,
          totalAmount: paidAmount,
          commissionAmount: commissionAmount,
          netAmount: netAmount,
          description: `${tour.title} turu üçün ${isDeposit ? '30% Depozit' : 'Tam Ödənişli'} Bilet Satışı`
        }, tx);

        const isEscrow = Boolean(tour.endDate && new Date(tour.endDate) > new Date());
        await tx.company.update({
          where: { id: targetCompanyId },
          data: isEscrow
            ? { pendingBalance: { increment: netAmount } }
            : { availableBalance: { increment: netAmount } }
        });

        if (validatedCampaign) {
          await tx.campaign.update({
            where: { id: validatedCampaign.id },
            data: { usedCount: { increment: 1 } }
          });

          if (usageUserId) {
            const cuId = await generateUniqueId('CPU', 'campaignUsage');
            await tx.campaignUsage.create({
              data: {
                id: cuId,
                campaignId: validatedCampaign.id,
                userId: usageUserId
              }
            });
          }
        }

        if (customer) {
          const pointsEarned = tour.type === 'DOMESTIC' ? 10 : 20;
          await tx.user.update({
            where: { id: customer.id },
            data: { loyaltyPoints: { increment: pointsEarned } }
          });

          const lyhId = await generateUniqueId('LYH', 'loyaltyHistory');
          await tx.loyaltyHistory.create({
            data: {
              id: lyhId,
              userId: customer.id,
              actionType: 'EARNED',
              points: pointsEarned,
              description: `${tour.title} tur rezervasiyasından xal qazanıldı (${targetBookingId}).`
            }
          });
        }
      }

      return newBooking;
    });

    // Clear seatLocks for booked seats on booking creation
    if (tour.type === 'DOMESTIC' && busSeatNumber && seatService?.seatLocks) {
      const bookedSeatNums = busSeatNumber.split(',').map((s) => s.trim()).filter(Boolean);
      for (const sNum of bookedSeatNums) {
        seatService.seatLocks.delete(`${data.tourId}:${sNum}`);
      }
    }

    if (paidAmount > 0) {
      notificationsService.send({
        userId: customer?.id || null,
        type: 'BOOKING_CONFIRMED',
        title: tour.type === 'FOREIGN' ? 'Beynəlxalq Rezervasiyanız Təsdiqləndi' : 'Rezervasiyanız təsdiqləndi',
        message: tour.type === 'FOREIGN'
          ? `${tour.title} beynəlxalq turu üçün ${requestedSeats} nəfərlik aviabilet və otel rezervasiyanız uğurla təsdiqləndi. Bilet ID: ${result.id}`
          : `${tour.title} turu üçün ${requestedSeats} yerlik biletiniz uğurla bron edildi. Bilet ID: ${result.id}`,
        email: data.contactEmail
      });

      // Avtomatik WhatsApp Bilet və ya Depozit Təsdiqi
      if (isDeposit) {
        const frontendUrl = env.FRONTEND_WEB_URL;
        const balancePaymentUrl = `${frontendUrl}/pay/balance/${result.id}?token=${balanceToken}`;
        const dueDateStr = depositDueDate ? depositDueDate.toLocaleDateString('az-AZ') : 'Turdan 5 gün əvvəl';
        whatsappProvider.sendWhatsAppMessage({
          to: result.contactNumber,
          templateName: 'deposit_confirmation',
          bodyText: `Hörmətli ${result.passengerName}, ${tour.title} turu üçün ${paidAmount} AZN məbləğində 30% depozit ödənişiniz qəbul edildi! Yerləriniz bron olundu. Qalan ${remainingAmount} AZN məbləğin son ödəniş tarixi: ${dueDateStr}. Qalıq ödəniş linkiniz: ${balancePaymentUrl}`,
          bookingId: result.id
        }).catch(err => console.error('[WhatsApp Deposit Notification Error]', err.message));
      } else {
        whatsappProvider.sendBookingConfirmation(result, tour).catch((err) => {
          console.error('[WhatsApp Booking Notification Error]', err.message);
        });
      }
    }

    return result;
  }

  async cancelBooking(bookingId, reqUser = null, reason = '') {
    if (!reqUser) {
      throw ApiError.unauthorized('Bu əməliyyat üçün daxil olmalısınız.');
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: {
        tour: true,
        company: { include: { plan: true } }
      }
    });

    if (!booking) throw ApiError.notFound('Rezervasiya tapılmadı.');

    const isSuperAdmin = reqUser.role === ROLES.SUPERADMIN;
    const isVendor =
      reqUser.role === ROLES.VENDOR &&
      reqUser.companyId === booking.companyId &&
      ['OWNER', 'MANAGER'].includes((reqUser.agencyRole || 'OWNER').toUpperCase());
    const isCustomer = Boolean(
      reqUser.email &&
      booking.contactEmail &&
      booking.contactEmail.toLowerCase() === reqUser.email.toLowerCase()
    );

    if (!isSuperAdmin && !isVendor && !isCustomer) {
      throw ApiError.forbidden('Bu rezervasiyanı ləğv etmək hüququnuz yoxdur.');
    }

    if (booking.status === 'CANCELLED') {
      throw ApiError.badRequest('Bu rezervasiya artıq ləğv edilib.');
    }

    const now = new Date();
    const tourStart = new Date(booking.tour.startDate);
    const diffHours = (tourStart.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (diffHours <= 0) {
      throw ApiError.badRequest('Başlamış və ya artıq keçmiş turları ləğv etmək olmaz.');
    }

    // Vahid geri qaytarma siyasəti: >=72s = 100%, 24-72s = 70%, <24s = 30%
    let refundPercent = 30;
    if (diffHours >= 72) {
      refundPercent = 100;
    } else if (diffHours >= 24) {
      refundPercent = 70;
    }

    const paidAmountNum = Number(booking.paidAmount || 0);
    const refundAmount = Number(((paidAmountNum * refundPercent) / 100).toFixed(2));
    const penaltyAmount = Number((paidAmountNum - refundAmount).toFixed(2));

    const plan = await resolveCompanyPlan(booking.company);
    const commissionRate = getCommissionRateForTour(plan, booking.tour?.type);

    const refundCommission = Math.round(((refundAmount * commissionRate) / 100) * 100) / 100;
    const refundNet = Math.round((refundAmount - refundCommission) * 100) / 100;

    const updatedBooking = await prisma.$transaction(async (tx) => {
      let nextPaymentStatus = booking.paymentStatus;
      if (paidAmountNum > 0) {
        nextPaymentStatus = refundAmount >= paidAmountNum ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      }

      const updated = await tx.booking.update({
        where: { id: bookingId },
        data: {
          status: 'CANCELLED',
          paymentStatus: nextPaymentStatus,
          deleteReason: reason || 'Ləğv edildi'
        }
      });

      if (refundAmount > 0) {
        const refundTxId = await generateUniqueId('TX', 'transaction');
        await tx.transaction.create({
          data: {
            id: refundTxId,
            companyId: booking.companyId,
            bookingId: bookingId,
            type: 'REFUND',
            amount: -refundAmount,
            commission: -refundCommission,
            netAmount: -refundNet,
            status: 'Completed',
            description: `${booking.tour.title} turu ləğv edildi. Geri ödəmə məbləği (${refundPercent}%): ${refundAmount} AZN`
          }
        });

        await ledgerService.recordReversalEntry({
          originalJournalId: bookingId,
          bookingId: booking.id,
          companyId: booking.companyId,
          refundAmount,
          refundNet,
          refundCommission,
          reason: `${booking.tour.title} turu ləğv olunduğu üçün refund reversal`
        }, tx);

        const companyRecord = await tx.company.findUnique({
          where: { id: booking.companyId },
          select: { pendingBalance: true, availableBalance: true }
        });
        const currentPending = Math.max(0, Number(companyRecord?.pendingBalance || 0));
        const currentAvailable = Math.max(0, Number(companyRecord?.availableBalance || 0));
        const tourNotEnded = !booking.tour?.endDate || new Date(booking.tour.endDate) > new Date();

        const pendingDecrement = (tourNotEnded && currentPending > 0)
          ? Math.min(currentPending, refundNet)
          : 0;
        const remainingToDecrement = Math.max(0, Math.round((refundNet - pendingDecrement) * 100) / 100);
        const availableDecrement = Math.min(currentAvailable, remainingToDecrement);

        if (pendingDecrement > 0 || availableDecrement > 0) {
          const balanceUpdate = {};
          if (pendingDecrement > 0) {
            balanceUpdate.pendingBalance = { decrement: pendingDecrement };
          }
          if (availableDecrement > 0) {
            balanceUpdate.availableBalance = { decrement: availableDecrement };
          }
          await tx.company.update({
            where: { id: booking.companyId },
            data: balanceUpdate
          });
        }
      }

      if (paidAmountNum > 0) {
        const user = await tx.user.findFirst({
          where: { email: booking.contactEmail, deletedAt: null }
        });
        if (user && user.loyaltyPoints > 0) {
          const pointsDeducted = Math.min(
            user.loyaltyPoints,
            booking.tour.type === 'DOMESTIC' ? 10 : 20
          );
          if (pointsDeducted > 0) {
            await tx.user.update({
              where: { id: user.id },
              data: { loyaltyPoints: { decrement: pointsDeducted } }
            });

            const lyhId = await generateUniqueId('LYH', 'loyaltyHistory');
            await tx.loyaltyHistory.create({
              data: {
                id: lyhId,
                userId: user.id,
                actionType: 'SPENT',
                points: pointsDeducted,
                description: `${booking.tour.title} turunun ləğv edilməsi səbəbilə loyallıq xalı silindi.`
              }
            });
          }
        }
      }

      return updated;
    });

    const nextInLine = await prisma.waitingList.findFirst({
      where: { tourId: booking.tourId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: { id: true, email: true, deletedAt: true }
        }
      }
    });

    if (nextInLine && nextInLine.user && !nextInLine.user.deletedAt) {
      notificationsService.send({
        userId: nextInLine.userId,
        type: 'WAITING_LIST_ALERT',
        title: 'Boş yer yaranıb!',
        message: `Növbədə olduğunuz "${booking.tour.title}" turunda boş yer yaranıb. İndi daxil olub rezervasiya edə bilərsiniz.`,
        email: nextInLine.user.email
      });
    }

    return {
      success: true,
      bookingId: updatedBooking.id,
      status: updatedBooking.status,
      tourTitle: booking.tour.title,
      paidAmount: paidAmountNum,
      refundPercent,
      refundAmount,
      penaltyAmount
    };
  }

  async exportBookingsToExcel(filters = {}, companyId = null) {
    const bookings = await this.getAll(filters, companyId);

    const columns = [
      { header: 'Bilet ID', key: 'id', width: 15 },
      { header: 'Müştəri Ad Soyad', key: 'passengerName', width: 25 },
      { header: 'Telefon', key: 'contactNumber', width: 15 },
      { header: 'Email', key: 'contactEmail', width: 25 },
      { header: 'Turun Adı', key: 'tourTitle', width: 25 },
      { header: 'Tur ID', key: 'tourId', width: 15 },
      { header: 'Tarix', key: 'bookingDate', width: 15 },
      { header: 'Ödəniş Statusu', key: 'paymentStatus', width: 15 },
      { header: 'Yer Sayı', key: 'seats', width: 10 },
      { header: 'Ödənilən (AZN)', key: 'paidAmount', width: 15 },
      { header: 'Qalıq (AZN)', key: 'remainingAmount', width: 15 },
      { header: 'Platforma Kanalı', key: 'bookingChannel', width: 15 }
    ];

    const formattedData = bookings.map((b) => ({
      id: b.id,
      passengerName: `${b.passengerName} ${b.passengerSurname}`,
      contactNumber: b.contactNumber,
      contactEmail: b.contactEmail,
      tourTitle: b.tour ? b.tour.title : 'N/A',
      tourId: b.tourId,
      bookingDate: b.bookingDate.toISOString().split('T')[0],
      paymentStatus: b.paymentStatus,
      seats: b.seats,
      paidAmount: b.paidAmount,
      remainingAmount: b.remainingAmount,
      bookingChannel: b.bookingChannel
    }));

    return generateExcel(formattedData, columns, 'Rezervasiyalar');
  }

  // --- VENDOR SPECIFIC METHODS ---

  async getVendorBookings(companyId, query = {}) {
    const { tourId, status, search } = query;

    const where = {
      companyId,
      deletedAt: null
    };

    if (tourId) where.tourId = tourId;
    if (status && status !== 'ALL') {
      if (status === 'PARTIALLY_PAID') {
        where.OR = [
          { status: 'PARTIALLY_PAID' },
          { paymentStatus: 'PARTIALLY_PAID' },
          { paymentType: 'DEPOSIT' }
        ];
      } else {
        where.status = status;
      }
    } else {
      where.NOT = {
        status: { in: ['PENDING', 'EXPIRED'] },
        paidAmount: 0
      };
    }

    if (search) {
      const searchConditions = [
        { id: { contains: search } },
        { passengerName: { contains: search } },
        { passengerSurname: { contains: search } },
        { contactNumber: { contains: search } },
        { contactEmail: { contains: search } }
      ];
      if (where.OR) {
        where.AND = [
          { OR: where.OR },
          { OR: searchConditions }
        ];
        delete where.OR;
      } else {
        where.OR = searchConditions;
      }
    }

    const bookings = await prisma.booking.findMany({
      where,
      include: {
        tour: {
          select: {
            id: true,
            title: true,
            startDate: true,
            endDate: true,
            meetingPointAddress: true,
            busPlateNumber: true,
            driverPhone: true,
            destinationCountry: true
          }
        },
        transactions: {
          orderBy: { createdAt: 'desc' }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return bookings.map((b) => {
      let passList = [];
      if (b.passengersData) {
        try { passList = JSON.parse(b.passengersData); } catch (e) {}
      }

      if (!passList || passList.length === 0) {
        const seatNums = b.busSeatNumber
          ? b.busSeatNumber.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n))
          : [];
        if (seatNums.length > 0) {
          passList = seatNums.map((seatNum, idx) => ({
            seatNumber: seatNum,
            fullName: idx === 0 ? `${b.passengerName} ${b.passengerSurname}` : `${b.passengerName} ${b.passengerSurname} (${idx + 1})`,
            phone: b.contactNumber,
            finCode: b.passengerPassport || '',
            isCheckedIn: b.isCheckedIn
          }));
        } else {
          const seatsCount = b.seats || 1;
          passList = Array.from({ length: seatsCount }, (_, idx) => ({
            seatNumber: idx + 1,
            fullName: idx === 0 ? `${b.passengerName} ${b.passengerSurname}` : `${b.passengerName} ${b.passengerSurname} (${idx + 1})`,
            phone: b.contactNumber,
            finCode: b.passengerPassport || '',
            isCheckedIn: b.isCheckedIn
          }));
        }
      }

      const totalAmount = Number(b.totalAmount || 0);
      const paidAmount = Number(b.paidAmount || 0);
      const remainingAmount = Number(b.remainingAmount !== null && b.remainingAmount !== undefined ? b.remainingAmount : Math.max(0, totalAmount - paidAmount));

      return {
        id: b.id,
        bookingNumber: b.id,
        userId: b.contactEmail,
        passengerName: b.passengerName,
        passengerSurname: b.passengerSurname,
        passengerPassport: b.passengerPassport || '',
        contactNumber: b.contactNumber,
        contactEmail: b.contactEmail,
        tourId: b.tourId,
        tourTitle: b.tour ? b.tour.title : 'Tur',
        tourStartDate: b.tour?.startDate,
        tourEndDate: b.tour?.endDate,
        meetingPointAddress: b.tour?.meetingPointAddress || '',
        busPlateNumber: b.tour?.busPlateNumber || '',
        driverPhone: b.tour?.driverPhone || '',
        companyId: b.companyId,
        seats: b.seats || 1,
        busSeatNumber: b.busSeatNumber,
        totalAmount,
        totalPrice: totalAmount,
        paidAmount,
        remainingAmount,
        paymentType: b.paymentType || 'FULL',
        depositDueDate: b.depositDueDate ? b.depositDueDate.toISOString() : null,
        depositPaidAt: b.depositPaidAt ? b.depositPaidAt.toISOString() : null,
        balancePaidAt: b.balancePaidAt ? b.balancePaidAt.toISOString() : null,
        balanceToken: b.balanceToken,
        installmentMonths: b.installmentMonths || 1,
        installmentCardType: b.installmentCardType,
        currency: 'AZN',
        status: b.status,
        paymentMethod: b.installmentCardType || 'BIRBANK',
        paymentStatus: b.paymentStatus,
        bookingChannel: b.bookingChannel || 'PLATFORM',
        documents: b.documents,
        transactions: b.transactions || [],
        passengers: passList,
        isCheckedIn: b.isCheckedIn,
        checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
        checkedInBy: b.checkedInBy,
        qrToken: b.qrToken || b.id,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString()
      };
    });
  }

  async getVendorStats(companyId) {
    const bookings = await prisma.booking.findMany({
      where: {
        companyId,
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        deletedAt: null
      },
      select: {
        id: true,
        status: true,
        seats: true,
        totalAmount: true,
        isCheckedIn: true,
        passengersData: true
      }
    });

    const totalBookings = bookings.length;
    let totalPassengers = 0;
    let checkedInCount = 0;
    let totalRevenue = 0;

    for (const b of bookings) {
      if (b.status === 'CONFIRMED' || b.status === 'COMPLETED') {
        totalRevenue += Number(b.totalAmount || 0);
      }

      let passList = [];
      if (b.passengersData) {
        try { passList = JSON.parse(b.passengersData); } catch (e) {}
      }

      if (passList.length > 0) {
        totalPassengers += passList.length;
        checkedInCount += passList.filter(p => p.isCheckedIn).length;
      } else {
        totalPassengers += b.seats || 1;
        if (b.isCheckedIn) {
          checkedInCount += b.seats || 1;
        }
      }
    }

    const checkedInRate = totalPassengers > 0 ? Math.round((checkedInCount / totalPassengers) * 100) : 0;

    return {
      totalBookings,
      totalPassengers,
      checkedInCount,
      checkedInRate,
      totalRevenue: Math.round(totalRevenue * 100) / 100
    };
  }

  async getVendorBookingById(id, companyId) {
    const b = await prisma.booking.findFirst({
      where: { id, companyId, deletedAt: null },
      include: {
        tour: true,
        company: { select: { id: true, name: true, phoneNumber: true, email: true } },
        transactions: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!b) return null;

    const passList = parseBookingPassengers(b);

    const totalAmount = Number(b.totalAmount || 0);
    const paidAmount = Number(b.paidAmount || 0);
    const remainingAmount = Number(b.remainingAmount !== null && b.remainingAmount !== undefined ? b.remainingAmount : Math.max(0, totalAmount - paidAmount));

    return {
      id: b.id,
      bookingNumber: b.id,
      userId: b.contactEmail,
      passengerName: b.passengerName,
      passengerSurname: b.passengerSurname,
      passengerPassport: b.passengerPassport || '',
      contactNumber: b.contactNumber,
      contactEmail: b.contactEmail,
      tourId: b.tourId,
      tourTitle: b.tour ? b.tour.title : 'Tur',
      tourStartDate: b.tour?.startDate,
      tourEndDate: b.tour?.endDate,
      meetingPointAddress: b.tour?.meetingPointAddress || '',
      busPlateNumber: b.tour?.busPlateNumber || '',
      driverName: b.tour?.driverName || '',
      driverPhone: b.tour?.driverPhone || '',
      departureNotes: b.tour?.departureNotes || '',
      companyId: b.companyId,
      companyName: b.company?.name,
      companyPhone: b.company?.phoneNumber || '',
      seats: b.seats || 1,
      busSeatNumber: b.busSeatNumber,
      totalAmount,
      totalPrice: totalAmount,
      paidAmount,
      remainingAmount,
      paymentType: b.paymentType || 'FULL',
      depositDueDate: b.depositDueDate ? b.depositDueDate.toISOString() : null,
      depositPaidAt: b.depositPaidAt ? b.depositPaidAt.toISOString() : null,
      balancePaidAt: b.balancePaidAt ? b.balancePaidAt.toISOString() : null,
      balanceToken: b.balanceToken,
      installmentMonths: b.installmentMonths || 1,
      installmentCardType: b.installmentCardType,
      currency: 'AZN',
      status: b.status,
      paymentMethod: b.installmentCardType || 'BIRBANK',
      paymentStatus: b.paymentStatus,
      bookingChannel: b.bookingChannel || 'PLATFORM',
      documents: b.documents,
      transactions: b.transactions || [],
      passengers: passList,
      isCheckedIn: b.isCheckedIn,
      checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
      checkedInBy: b.checkedInBy,
      qrToken: b.qrToken || b.id,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString()
    };
  }

  async getVendorRoster(tourId, companyId) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, companyId, deletedAt: null }
    });
    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı və ya bu şirkətə aid deyil.');
    }

    const bookings = await prisma.booking.findMany({
      where: {
        tourId,
        companyId,
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        deletedAt: null
      },
      orderBy: { createdAt: 'asc' }
    });

    const roster = [];
    for (const b of bookings) {
      let passList = [];
      if (b.passengersData) {
        try { passList = JSON.parse(b.passengersData); } catch (e) {}
      }

      const totalAmount = Number(b.totalAmount || 0);
      const paidAmount = Number(b.paidAmount || 0);
      const remainingAmount = Number(b.remainingAmount !== null && b.remainingAmount !== undefined ? b.remainingAmount : Math.max(0, totalAmount - paidAmount));
      const isFullyPaid = b.paymentStatus === 'PAID' || remainingAmount === 0;

      if (passList.length > 0) {
        const seatCount = Math.max(1, passList.length || b.seats || 1);
        const perSeatTotal = Math.round((totalAmount / seatCount) * 100) / 100;
        const perSeatPaid = Math.round((paidAmount / seatCount) * 100) / 100;
        const perSeatRemaining = Math.max(0, Math.round((perSeatTotal - perSeatPaid) * 100) / 100);
        passList.forEach((p, idx) => {
          roster.push({
            id: `${b.id}-${p.seatNumber || idx + 1}`,
            bookingId: b.id,
            bookingNumber: b.id,
            seatNumber: p.seatNumber || idx + 1,
            fullName: p.fullName || `${b.passengerName} ${b.passengerSurname}`,
            phone: p.phone || b.contactNumber,
            finCode: p.finCode || b.passengerPassport || '',
            status: b.status,
            paymentStatus: b.paymentStatus,
            paymentType: b.paymentType || 'FULL',
            totalAmount: perSeatTotal,
            paidAmount: perSeatPaid,
            remainingAmount: perSeatRemaining,
            bookingTotalAmount: totalAmount,
            seatsCount: seatCount,
            isFullyPaid,
            hasRemainingDebt: perSeatRemaining > 0,
            isCheckedIn: p.isCheckedIn !== undefined ? p.isCheckedIn : b.isCheckedIn,
            checkedInAt: b.checkedInAt
          });
        });
      } else {
        const seatNums = b.busSeatNumber
          ? b.busSeatNumber.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n))
          : [];
        const seats = seatNums.length > 0 ? seatNums.length : (b.seats || 1);
        const seatCount = Math.max(1, seats);
        const perSeatTotal = Math.round((totalAmount / seatCount) * 100) / 100;
        const perSeatPaid = Math.round((paidAmount / seatCount) * 100) / 100;
        const perSeatRemaining = Math.max(0, Math.round((perSeatTotal - perSeatPaid) * 100) / 100);
        for (let i = 0; i < seats; i++) {
          const seatNum = seatNums.length > 0 ? seatNums[i] : i + 1;
          roster.push({
            id: `${b.id}-${seatNum}`,
            bookingId: b.id,
            bookingNumber: b.id,
            seatNumber: seatNum,
            fullName: i === 0 ? `${b.passengerName} ${b.passengerSurname}` : `${b.passengerName} ${b.passengerSurname} (${i + 1})`,
            phone: b.contactNumber,
            finCode: b.passengerPassport || '',
            status: b.status,
            paymentStatus: b.paymentStatus,
            paymentType: b.paymentType || 'FULL',
            totalAmount: perSeatTotal,
            paidAmount: perSeatPaid,
            remainingAmount: perSeatRemaining,
            bookingTotalAmount: totalAmount,
            seatsCount: seatCount,
            isFullyPaid,
            hasRemainingDebt: perSeatRemaining > 0,
            isCheckedIn: b.isCheckedIn,
            checkedInAt: b.checkedInAt
          });
        }
      }
    }

    roster.sort((a, b) => a.seatNumber - b.seatNumber);
    return roster;
  }

  async checkInTicket(payload, companyId, userId) {
    const searchVal = (payload.qrToken || payload.bookingNumber || '').trim();
    if (!searchVal) {
      throw ApiError.badRequest('Bilet nömrəsi və ya QR kod təqdim edilməlidir.');
    }

    const booking = await prisma.booking.findFirst({
      where: {
        OR: [
          { id: searchVal },
          { qrToken: searchVal }
        ],
        companyId,
        deletedAt: null
      },
      include: { tour: true }
    });

    if (!booking) {
      throw ApiError.notFound('Bilet tapılmadı və ya bu şirkətə aid deyil.');
    }

    if (booking.status === 'CANCELLED') {
      throw ApiError.badRequest('Bu bilet ləğv edilib! Minik icazəsi verilmir.');
    }

    const alreadyCheckedIn = booking.isCheckedIn;

    let passList = [];
    if (booking.passengersData) {
      try { passList = JSON.parse(booking.passengersData); } catch (e) {}
    }

    let seatNumbers = [];
    let passengerNames = [];

    if (passList.length > 0) {
      passList = passList.map(p => ({ ...p, isCheckedIn: true }));
      seatNumbers = passList.map(p => p.seatNumber);
      passengerNames = passList.map(p => p.fullName);
    } else {
      seatNumbers = [parseInt(booking.busSeatNumber, 10) || 1];
      passengerNames = [`${booking.passengerName} ${booking.passengerSurname}`];
    }

    const now = new Date();
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        isCheckedIn: true,
        checkedInAt: now,
        checkedInBy: userId || 'VENDOR',
        passengersData: passList.length > 0 ? JSON.stringify(passList) : booking.passengersData
      }
    });

    return {
      verified: true,
      alreadyCheckedIn,
      bookingNumber: booking.id,
      passengerNames,
      seatNumbers,
      checkedInAt: now.toISOString(),
      tourTitle: booking.tour ? booking.tour.title : 'Tur'
    };
  }

  async toggleCheckIn(bookingId, passengerSeat, companyId, userId) {
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, companyId, deletedAt: null }
    });
    if (!booking) {
      throw ApiError.notFound('Bilet tapılmadı.');
    }

    let newCheckedIn = !booking.isCheckedIn;
    let passList = [];
    if (booking.passengersData) {
      try { passList = JSON.parse(booking.passengersData); } catch (e) {}
    }

    if (passList.length > 0 && passengerSeat !== undefined) {
      const seatNum = parseInt(passengerSeat, 10);
      const target = passList.find(p => p.seatNumber === seatNum);
      if (target) {
        target.isCheckedIn = !target.isCheckedIn;
        newCheckedIn = target.isCheckedIn;
      }
      const allChecked = passList.every(p => p.isCheckedIn);
      await prisma.booking.update({
        where: { id: bookingId },
        data: {
          isCheckedIn: allChecked,
          checkedInAt: newCheckedIn ? new Date() : null,
          checkedInBy: newCheckedIn ? userId : null,
          passengersData: JSON.stringify(passList)
        }
      });
    } else {
      if (passList.length > 0) {
        passList = passList.map(p => ({ ...p, isCheckedIn: newCheckedIn }));
      }
      await prisma.booking.update({
        where: { id: bookingId },
        data: {
          isCheckedIn: newCheckedIn,
          checkedInAt: newCheckedIn ? new Date() : null,
          checkedInBy: newCheckedIn ? userId : null,
          passengersData: passList.length > 0 ? JSON.stringify(passList) : booking.passengersData
        }
      });
    }

    return { isCheckedIn: newCheckedIn, checkedInAt: newCheckedIn ? new Date().toISOString() : null };
  }

  async assertCanExportManifest(companyId) {
    if (!companyId) return;
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      include: { plan: true }
    });
    const plan = await resolveCompanyPlan(company);
    const { canExportManifest } = getPlanEntitlements(plan);
    if (!canExportManifest) {
      throw ApiError.forbidden('Manifest və Sərnişin siyahısının Excel ixracı Peşəkar (Pro) və yuxarı planlarda aktivdir.');
    }
  }

  async exportVendorRosterToExcel(tourId, companyId) {
    await this.assertCanExportManifest(companyId);

    const tour = await prisma.tour.findFirst({
      where: { id: tourId, companyId, deletedAt: null }
    });
    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const roster = await this.getVendorRoster(tourId, companyId);

    const columns = [
      { header: 'Yer №', key: 'seatNumber', width: 10 },
      { header: 'Sərnişin Ad Soyad', key: 'fullName', width: 28 },
      { header: 'Telefon Nömrəsi', key: 'phone', width: 18 },
      { header: 'FİN Kod (Ş/V)', key: 'finCode', width: 16 },
      { header: 'Bilet №', key: 'bookingNumber', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Minik Qeydiyyatı', key: 'checkInStatus', width: 18 }
    ];

    const formattedData = roster.map(r => ({
      seatNumber: r.seatNumber,
      fullName: r.fullName,
      phone: r.phone,
      finCode: r.finCode || '—',
      bookingNumber: r.bookingNumber,
      status: r.status === 'CONFIRMED' ? 'Təsdiqlənib' : r.status,
      checkInStatus: r.isCheckedIn ? 'Mindirildi' : 'Gözləyir'
    }));

    return generateExcel(formattedData, columns, `Manifest`);
  }

  async getMyBookings(userEmail, userId = null) {
    if (!userEmail && !userId) {
      return [];
    }

    const orConditions = [];
    if (userEmail) {
      orConditions.push({ contactEmail: userEmail });
    }

    if (userId) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (user) {
        if (user.email && user.email !== userEmail) {
          orConditions.push({ contactEmail: user.email });
        }
        if (user.phoneNumber) {
          orConditions.push({ contactNumber: user.phoneNumber });
        }
      }
    }

    const where = {
      deletedAt: null,
      OR: orConditions.length > 0 ? orConditions : [{ contactEmail: 'NONE' }]
    };

    return prisma.booking.findMany({
      where,
      include: {
        tour: true,
        company: {
          select: {
            id: true,
            name: true,
            logoUrl: true,
            phoneNumber: true,
            rating: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  // =========================================================================
  // FAZA 1: BƏLƏDÇİ MOBİL QR MANİFEST & CHECK-IN SİSTEMİ
  // =========================================================================

  async getGuideTours(userId, companyId, agencyRole) {
    const where = {
      deletedAt: null
    };

    if (companyId) {
      where.companyId = companyId;
    }

    if (agencyRole === 'GUIDE') {
      where.OR = [
        { guideId: userId },
        { guideId: null }
      ];
    }

    const tours = await prisma.tour.findMany({
      where,
      include: {
        bookings: {
          where: { status: 'CONFIRMED', deletedAt: null }
        },
        guide: {
          select: { id: true, name: true, phoneNumber: true, email: true }
        }
      },
      orderBy: { startDate: 'asc' }
    });

    return tours.map((t) => {
      let totalBookedSeats = 0;
      let checkedInCount = 0;

      t.bookings.forEach((b) => {
        let passList = [];
        if (b.passengersData) {
          try { passList = JSON.parse(b.passengersData); } catch (e) {}
        }
        if (passList.length > 0) {
          totalBookedSeats += passList.length;
          checkedInCount += passList.filter((p) => p.isCheckedIn).length;
        } else {
          totalBookedSeats += (b.seats || 1);
          if (b.isCheckedIn) checkedInCount += (b.seats || 1);
        }
      });

      const capacity = t.busCapacity || t.maxParticipants || 48;
      const progressPercent = totalBookedSeats > 0 ? Math.round((checkedInCount / totalBookedSeats) * 100) : 0;

      return {
        id: t.id,
        title: t.title,
        type: t.type,
        startDate: t.startDate,
        endDate: t.endDate,
        meetingPointAddress: t.meetingPointAddress || 'Gənclik m/s',
        busCapacity: capacity,
        busPlateNumber: t.busPlateNumber || '99-XX-000',
        driverName: t.driverName || 'Təyin olunub',
        driverPhone: t.driverPhone || '',
        departureNotes: t.departureNotes || '',
        guideId: t.guideId,
        guide: t.guide,
        totalBookedSeats,
        checkedInCount,
        pendingCount: Math.max(0, totalBookedSeats - checkedInCount),
        progressPercent
      };
    });
  }

  async getGuideManifest(tourId, companyId) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: {
        guide: {
          select: { id: true, name: true, phoneNumber: true, email: true }
        }
      }
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun manifestinə baxmaq hüququnuz yoxdur.');
    }

    const bookings = await prisma.booking.findMany({
      where: {
        tourId,
        status: 'CONFIRMED',
        deletedAt: null
      },
      orderBy: [{ busSeatNumber: 'asc' }, { createdAt: 'asc' }]
    });

    const capacity = tour.busCapacity || tour.maxParticipants || 48;
    const vendorHoldSeats = parseVendorHoldSeats(tour.vendorHoldSeats).filter(
      (h) => h.seatNumber >= 1 && h.seatNumber <= capacity
    );
    const vendorHoldMap = new Map(vendorHoldSeats.map((h) => [h.seatNumber, h]));
    const vendorHoldCount = vendorHoldSeats.length;
    const sellableCapacity = Math.max(0, capacity - vendorHoldCount);
    const seatMap = [];
    const passengers = [];
    const seatAllocation = new Map();

    let totalRevenue = 0;
    let totalDebtAmount = 0;
    let debtorCount = 0;

    bookings.forEach((b) => {
      let passList = [];
      if (b.passengersData) {
        try { passList = JSON.parse(b.passengersData); } catch (e) {}
      }

      const totalAmount = Number(b.totalAmount || 0);
      const paidAmount = Number(b.paidAmount || 0);
      const remainingBalance = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
      const isFullyPaid = b.paymentStatus === 'PAID' || remainingBalance === 0;
      const paymentStatus = b.paymentStatus || (remainingBalance === 0 ? 'PAID' : 'PENDING');
      const specialNotes = b.specialRequests || b.notes || null;

      totalRevenue += totalAmount;
      if (remainingBalance > 0) {
        totalDebtAmount += remainingBalance;
        debtorCount++;
      }

      if (passList.length > 0) {
        const seatCount = Math.max(1, passList.length || b.seats || 1);
        const perSeatTotal = Math.round((totalAmount / seatCount) * 100) / 100;
        const perSeatPaid = Math.round((paidAmount / seatCount) * 100) / 100;
        const perSeatRemaining = Math.max(0, Math.round((perSeatTotal - perSeatPaid) * 100) / 100);
        passList.forEach((p) => {
          const seatNum = parseInt(p.seatNumber, 10) || 1;
          const passObj = {
            seatNumber: seatNum,
            fullName: p.fullName || `${b.passengerName} ${b.passengerSurname}`,
            phone: p.phone || b.contactNumber,
            finCode: p.finCode || '',
            isCheckedIn: !!p.isCheckedIn,
            bookingId: b.id,
            qrToken: b.qrToken,
            paymentStatus,
            totalAmount: perSeatTotal,
            paidAmount: perSeatPaid,
            remainingBalance: perSeatRemaining,
            bookingTotalAmount: totalAmount,
            seatsCount: seatCount,
            isFullyPaid,
            hasRemainingDebt: perSeatRemaining > 0,
            specialNotes,
            checkedInAt: b.checkedInAt,
            checkedInBy: b.checkedInBy
          };
          passengers.push(passObj);
          seatAllocation.set(seatNum, passObj);
        });
      } else {
        const seatNums = b.busSeatNumber
          ? b.busSeatNumber.split(',').map((s) => parseInt(s.trim(), 10)).filter((n) => !isNaN(n))
          : [];
        const targetSeats = seatNums.length > 0 ? seatNums : [1];
        const seatCount = Math.max(1, targetSeats.length || b.seats || 1);
        const perSeatTotal = Math.round((totalAmount / seatCount) * 100) / 100;
        const perSeatPaid = Math.round((paidAmount / seatCount) * 100) / 100;
        const perSeatRemaining = Math.max(0, Math.round((perSeatTotal - perSeatPaid) * 100) / 100);
        targetSeats.forEach((seatNum, idx) => {
          const passObj = {
            seatNumber: seatNum,
            fullName: idx === 0 ? `${b.passengerName} ${b.passengerSurname}` : `${b.passengerName} ${b.passengerSurname} (${idx + 1})`,
            phone: b.contactNumber,
            finCode: b.passengerPassport || '',
            isCheckedIn: !!b.isCheckedIn,
            bookingId: b.id,
            qrToken: b.qrToken,
            paymentStatus,
            totalAmount: perSeatTotal,
            paidAmount: perSeatPaid,
            remainingBalance: perSeatRemaining,
            bookingTotalAmount: totalAmount,
            seatsCount: seatCount,
            isFullyPaid,
            hasRemainingDebt: perSeatRemaining > 0,
            specialNotes,
            checkedInAt: b.checkedInAt,
            checkedInBy: b.checkedInBy
          };
          passengers.push(passObj);
          seatAllocation.set(seatNum, passObj);
        });
      }
    });

    for (let s = 1; s <= capacity; s++) {
      if (seatAllocation.has(s)) {
        const p = seatAllocation.get(s);
        seatMap.push({
          seatNumber: s,
          status: p.isCheckedIn ? 'CHECKED_IN' : 'RESERVED',
          passenger: p
        });
      } else if (vendorHoldMap.has(s)) {
        const hold = vendorHoldMap.get(s);
        seatMap.push({
          seatNumber: s,
          status: 'VENDOR_HOLD',
          holdReason: hold.reason || 'Xidməti Yer',
          passenger: null
        });
      } else {
        seatMap.push({
          seatNumber: s,
          status: 'EMPTY',
          passenger: null
        });
      }
    }

    const totalBookedSeats = passengers.length;
    const checkedInCount = passengers.filter((p) => p.isCheckedIn).length;
    const pendingCount = Math.max(0, totalBookedSeats - checkedInCount);
    const progressPercentage = totalBookedSeats > 0 ? Math.round((checkedInCount / totalBookedSeats) * 100) : 0;

    return {
      tour: {
        id: tour.id,
        title: tour.title,
        type: tour.type,
        startDate: tour.startDate,
        endDate: tour.endDate,
        meetingPointAddress: tour.meetingPointAddress || 'Gənclik m/s',
        meetingPointLat: tour.meetingPointLat,
        meetingPointLng: tour.meetingPointLng,
        busCapacity: capacity,
        busPlateNumber: tour.busPlateNumber || '99-XX-000',
        driverName: tour.driverName || 'Təyin olunub',
        driverPhone: tour.driverPhone || '',
        departureNotes: tour.departureNotes || '',
        guide: tour.guide
      },
      stats: {
        totalCapacity: capacity,
        sellableCapacity,
        vendorHoldCount,
        totalBookedSeats,
        checkedInCount,
        pendingCount,
        progressPercentage,
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalDebtAmount: Math.round(totalDebtAmount * 100) / 100,
        debtorCount
      },
      seatMap,
      passengers: passengers.sort((a, b) => a.seatNumber - b.seatNumber)
    };
  }

  async scanQrCheckIn({ qrToken, bookingId, tourId }, guideId, guideName, companyId) {
    const token = (qrToken || bookingId || '').trim();
    if (!token) {
      throw ApiError.badRequest('QR token və ya bilet ID təqdim edilməlidir.');
    }

    const booking = await prisma.booking.findFirst({
      where: {
        OR: [
          { qrToken: token },
          { id: token }
        ],
        deletedAt: null
      },
      include: { tour: true }
    });

    if (!booking) {
      throw ApiError.notFound('Bilet tapılmadı və ya etibarsızdır.');
    }

    if (companyId && booking.companyId !== companyId) {
      throw ApiError.forbidden('Bu bilet sizin şirkətinizə aid deyil.');
    }

    if (tourId && booking.tourId !== tourId) {
      throw ApiError.badRequest(`Bu bilet cari tura aid deyil! (Gözlənilən: "${booking.tour?.title || booking.tourId}")`);
    }

    if (booking.status === 'CANCELLED') {
      throw ApiError.badRequest('Bu bilet ləğv edilib! Minik icazəsi verilmir.');
    }

    let passList = [];
    if (booking.passengersData) {
      try { passList = JSON.parse(booking.passengersData); } catch (e) {}
    }

    const alreadyCheckedIn = booking.isCheckedIn || (passList.length > 0 && passList.every((p) => p.isCheckedIn));

    let seatNumbers = [];
    let passengerNames = [];

    if (passList.length > 0) {
      seatNumbers = passList.map((p) => p.seatNumber);
      passengerNames = passList.map((p) => p.fullName);
      passList = passList.map((p) => ({ ...p, isCheckedIn: true }));
    } else {
      seatNumbers = [parseInt(booking.busSeatNumber, 10) || 1];
      passengerNames = [`${booking.passengerName} ${booking.passengerSurname}`];
    }

    if (alreadyCheckedIn) {
      return {
        success: false,
        isDuplicate: true,
        message: 'Diqqət: Bu bilet artıq minik qeydiyyatından keçib!',
        checkedInAt: booking.checkedInAt,
        checkedInBy: booking.checkedInBy,
        bookingNumber: booking.id,
        passengerNames,
        seatNumbers,
        tourTitle: booking.tour?.title
      };
    }

    const now = new Date();
    await prisma.booking.update({
      where: { id: booking.id },
      data: {
        isCheckedIn: true,
        checkedInAt: now,
        checkedInBy: guideName || guideId || 'Bələdçi',
        passengersData: passList.length > 0 ? JSON.stringify(passList) : booking.passengersData
      }
    });

    // Real-vaxt rejimində ofisə və abunəçilərə yayım
    notificationsService.broadcastPassengerCheckIn({
      tourId: booking.tourId,
      bookingId: booking.id,
      seatNumbers,
      passengerNames,
      checkedInAt: now.toISOString(),
      checkedInBy: guideName || 'Bələdçi'
    });

    return {
      success: true,
      verified: true,
      isDuplicate: false,
      bookingNumber: booking.id,
      passengerNames,
      seatNumbers,
      checkedInAt: now.toISOString(),
      checkedInBy: guideName || 'Bələdçi',
      tourTitle: booking.tour?.title
    };
  }

  async toggleGuideCheckIn(bookingId, passengerSeat, guideId, guideName, companyId) {
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: true }
    });

    if (!booking) {
      throw ApiError.notFound('Bilet tapılmadı.');
    }

    if (companyId && booking.companyId !== companyId) {
      throw ApiError.forbidden('Bu bilet sizin şirkətinizə aid deyil.');
    }

    let passList = [];
    if (booking.passengersData) {
      try { passList = JSON.parse(booking.passengersData); } catch (e) {}
    }

    let isNowChecked = !booking.isCheckedIn;
    const seatNum = passengerSeat !== undefined ? parseInt(passengerSeat, 10) : null;

    if (passList.length > 0 && seatNum !== null) {
      const target = passList.find((p) => p.seatNumber === seatNum);
      if (target) {
        target.isCheckedIn = !target.isCheckedIn;
        isNowChecked = target.isCheckedIn;
      }
      const allChecked = passList.every((p) => p.isCheckedIn);
      const anyChecked = passList.some((p) => p.isCheckedIn);

      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          isCheckedIn: allChecked || anyChecked,
          checkedInAt: isNowChecked ? new Date() : (anyChecked ? booking.checkedInAt : null),
          checkedInBy: isNowChecked ? (guideName || guideId) : (anyChecked ? booking.checkedInBy : null),
          passengersData: JSON.stringify(passList)
        }
      });
    } else {
      await prisma.booking.update({
        where: { id: booking.id },
        data: {
          isCheckedIn: isNowChecked,
          checkedInAt: isNowChecked ? new Date() : null,
          checkedInBy: isNowChecked ? (guideName || guideId) : null
        }
      });
    }

    const now = new Date();
    notificationsService.broadcastPassengerCheckIn({
      tourId: booking.tourId,
      bookingId: booking.id,
      seatNumbers: seatNum ? [seatNum] : [parseInt(booking.busSeatNumber, 10) || 1],
      isCheckedIn: isNowChecked,
      checkedInAt: isNowChecked ? now.toISOString() : null,
      checkedInBy: guideName || 'Bələdçi'
    });

    return {
      success: true,
      bookingId: booking.id,
      seatNumber: seatNum,
      isCheckedIn: isNowChecked
    };
  }

  async syncOfflineCheckIns(tourId, checkInItems = [], guideId, guideName, companyId) {
    let syncedCount = 0;
    let failedCount = 0;
    const errors = [];

    for (const item of checkInItems) {
      try {
        await this.scanQrCheckIn(
          { qrToken: item.qrToken || item.bookingId, tourId },
          guideId,
          guideName,
          companyId
        );
        syncedCount++;
      } catch (err) {
        failedCount++;
        errors.push({ token: item.qrToken || item.bookingId, error: err.message });
      }
    }

    return {
      success: true,
      syncedCount,
      failedCount,
      errors
    };
  }

  async sendBookingWhatsApp(bookingId, companyId = null) {
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: { include: { guide: true } } }
    });
    if (!booking) throw ApiError.notFound('Bilet tapılmadı.');
    if (companyId && booking.companyId !== companyId && booking.tour?.companyId !== companyId) {
      throw ApiError.forbidden('Bu rezervasiya üçün WhatsApp bildirişi göndərmək hüququnuz yoxdur.');
    }

    return whatsappProvider.sendBookingConfirmation(booking, booking.tour);
  }

  async sendBalanceReminderWhatsApp(bookingId, companyId = null) {
    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: true }
    });
    if (!booking) throw ApiError.notFound('Rezervasiya tapılmadı.');
    if (companyId && booking.companyId !== companyId && booking.tour?.companyId !== companyId) {
      throw ApiError.forbidden('Bu rezervasiya üçün WhatsApp xatırlatması göndərmək hüququnuz yoxdur.');
    }
    if (booking.paymentStatus === 'PAID') {
      throw ApiError.badRequest('Bu rezervasiya artıq tam ödənilmişdir.');
    }

    const frontendUrl = env.FRONTEND_WEB_URL;
    const balancePaymentUrl = `${frontendUrl}/pay/balance/${booking.id}?token=${booking.balanceToken}`;
    const dueDateStr = booking.depositDueDate ? new Date(booking.depositDueDate).toLocaleDateString('az-AZ') : 'Turdan 5 gün əvvəl';

    return whatsappProvider.sendWhatsAppMessage({
      to: booking.contactNumber,
      templateName: 'deposit_reminder_manual',
      bodyText: `Hörmətli ${booking.passengerName}, ${booking.tour.title} turu üçün qalan ${Number(booking.remainingAmount)} AZN qalıq məbləğin son ödəniş tarixi: ${dueDateStr}. Təhlükəsiz qalıq ödəniş linkiniz: ${balancePaymentUrl}`,
      bookingId: booking.id
    });
  }

  /**
   * Get staff members that can be assigned as guides
   */
  async getCompanyGuides(companyId) {
    if (!companyId) return [];

    return prisma.user.findMany({
      where: {
        companyId,
        deletedAt: null
      },
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        role: true,
        agencyRole: true
      },
      orderBy: { name: 'asc' }
    });
  }

  /**
   * Assign guide and operational details to a tour
   */
  async assignGuideToTour(tourId, {
    guideId = null,
    driverName,
    driverPhone,
    busPlateNumber,
    meetingPointAddress,
    departureNotes
  }, companyId) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null }
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu tura bələdçi təyin etmək hüququnuz yoxdur.');
    }

    if (guideId) {
      const guideUser = await prisma.user.findUnique({
        where: { id: guideId }
      });
      if (!guideUser || guideUser.deletedAt) {
        throw ApiError.badRequest('Təyin edilən bələdçi tapılmadı.');
      }
      if (companyId && guideUser.companyId !== companyId) {
        throw ApiError.forbidden('Yalnız öz şirkətinizin əməkdaşını bələdçi təyin edə bilərsiniz.');
      }
    }

    const data = {};
    if (guideId !== undefined) data.guideId = guideId || null;
    if (driverName !== undefined) data.driverName = driverName;
    if (driverPhone !== undefined) data.driverPhone = driverPhone;
    if (busPlateNumber !== undefined) data.busPlateNumber = busPlateNumber;
    if (meetingPointAddress !== undefined) data.meetingPointAddress = meetingPointAddress;
    if (departureNotes !== undefined) data.departureNotes = departureNotes;

    const updatedTour = await prisma.tour.update({
      where: { id: tourId },
      data,
      include: {
        guide: {
          select: { id: true, name: true, phoneNumber: true, email: true }
        }
      }
    });

    return updatedTour;
  }

  /**
   * Bulk check-in passengers for a tour
   */
  async bulkCheckIn(tourId, bookingIds = null, guideId, guideName, companyId) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null }
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun sərnişinlərini təsdiqləmək hüququnuz yoxdur.');
    }

    const where = {
      tourId,
      status: 'CONFIRMED',
      deletedAt: null
    };

    if (Array.isArray(bookingIds) && bookingIds.length > 0) {
      where.id = { in: bookingIds };
    }

    const bookings = await prisma.booking.findMany({ where });
    let totalCheckedIn = 0;
    const now = new Date();

    for (const b of bookings) {
      let passList = [];
      if (b.passengersData) {
        try { passList = JSON.parse(b.passengersData); } catch (e) {}
      }

      if (passList.length > 0) {
        passList = passList.map(p => ({ ...p, isCheckedIn: true }));
        totalCheckedIn += passList.length;
      } else {
        totalCheckedIn += (b.seats || 1);
      }

      await prisma.booking.update({
        where: { id: b.id },
        data: {
          isCheckedIn: true,
          checkedInAt: now,
          checkedInBy: guideName || guideId || 'Bələdçi',
          passengersData: passList.length > 0 ? JSON.stringify(passList) : b.passengersData
        }
      });
    }

    notificationsService.broadcastPassengerCheckIn({
      tourId,
      bookingId: 'BULK_ALL',
      seatNumbers: [],
      passengerNames: ['Hamısı'],
      isCheckedIn: true,
      checkedInAt: now.toISOString(),
      checkedInBy: guideName || 'Bələdçi'
    });

    return {
      success: true,
      checkedInCount: totalCheckedIn,
      message: `${totalCheckedIn} sərnişin uğurla mindirildi olaraq qeyd edildi.`
    };
  }

  /**
   * Export guide manifest to Excel
   */
  async exportGuideManifest(tourId, companyId) {
    await this.assertCanExportManifest(companyId);

    const manifest = await this.getGuideManifest(tourId, companyId);
    const { tour, passengers } = manifest;

    const columns = [
      { header: 'Yer №', key: 'seatNumber', width: 10 },
      { header: 'Sərnişin Ad Soyad', key: 'fullName', width: 28 },
      { header: 'Telefon Nömrəsi', key: 'phone', width: 18 },
      { header: 'FİN Kod', key: 'finCode', width: 14 },
      { header: 'Bilet №', key: 'bookingNumber', width: 16 },
      { header: 'Minik Qeydiyyatı', key: 'checkInStatus', width: 18 },
      { header: 'Minik Vaxtı', key: 'checkedInAt', width: 20 },
      { header: 'Ödəniş Statusu', key: 'paymentStatus', width: 16 },
      { header: 'Ümumi Məbləğ (AZN)', key: 'totalAmount', width: 18 },
      { header: 'Ödənilmiş (AZN)', key: 'paidAmount', width: 16 },
      { header: 'Qalıq Borc (AZN)', key: 'remainingBalance', width: 16 },
    ];

    const formattedData = passengers.map(p => ({
      seatNumber: p.seatNumber,
      fullName: p.fullName,
      phone: p.phone,
      finCode: p.finCode || '—',
      bookingNumber: p.bookingId,
      checkInStatus: p.isCheckedIn ? 'Mindirildi' : 'Gözləyir',
      checkedInAt: p.checkedInAt ? new Date(p.checkedInAt).toLocaleString('az-AZ') : '—',
      paymentStatus: p.paymentStatus === 'PAID' ? 'Tam Ödənilib' : (p.remainingBalance > 0 ? 'Qalıq Borc Var' : p.paymentStatus),
      totalAmount: p.totalAmount,
      paidAmount: p.paidAmount,
      remainingBalance: p.remainingBalance > 0 ? `${p.remainingBalance} AZN` : '0 AZN'
    }));

    return generateExcel(formattedData, columns, `Manifest`);
  }
}

export const bookingsService = new BookingsService();
export default bookingsService;
