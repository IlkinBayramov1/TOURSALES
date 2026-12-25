import crypto from 'crypto';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';
import whatsappProvider from '../notifications/whatsapp.provider.js';
import { calculateDynamicRoomRate } from '../../utils/yield-engine.js';
import { generateUniqueId } from '../../utils/id-generator.js';

function timingSafeTokenEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function safeJsonParse(val, fallback = []) {
  if (!val) return fallback;
  if (Array.isArray(val)) return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

class HotelBookingsService {
  _getFrontendUrl() {
    return (env.FRONTEND_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');
  }

  _isAuthorizedForBooking(booking, user) {
    if (!user) return false;
    if (user.role === 'SuperAdmin') return true;
    if (booking.userId && booking.userId === user.id) return true;
    if (user.role === 'Vendor' && user.companyId && booking.companyId === user.companyId) return true;
    return false;
  }

  /**
   * Create a new hotel booking with atomic availability locking inside $transaction
   * Accepts both primaryGuestName/Phone/Email and guestName/Phone/Email
   */
  async createHotelBooking(userId, data) {
    if (!userId) {
      throw ApiError.unauthorized('Rezervasiya yaratmaq üçün daxil olmalısınız.');
    }

    const hotelId = data.hotelId;
    const roomTypeId = data.roomTypeId;
    const checkInInput = data.checkInDate || data.checkIn;
    const checkOutInput = data.checkOutDate || data.checkOut;
    const primaryGuestName = (data.primaryGuestName || data.guestName || '').trim();
    const primaryGuestPhone = (data.primaryGuestPhone || data.guestPhone || '').trim();
    const primaryGuestEmail = (data.primaryGuestEmail || data.guestEmail || '').trim() || null;
    const guestNotes = data.guestNotes || data.notes || null;
    const paymentType = data.paymentType || 'FULL';
    const paymentMethod = data.paymentMethod || data.provider || 'KAPITAL_BANK';
    const installmentMonths = data.installmentMonths;
    const linkedTourBookingId = data.linkedTourBookingId || null;
    const paymentReference = data.paymentReference ? String(data.paymentReference).trim() : null;

    if (!hotelId || !roomTypeId || !checkInInput || !checkOutInput || !primaryGuestName || !primaryGuestPhone) {
      throw ApiError.badRequest('Zəhmət olmasa bütün tələb olunan sahələri doldurun.');
    }

    const checkIn = new Date(checkInInput);
    const checkOut = new Date(checkOutInput);

    if (isNaN(checkIn.getTime()) || isNaN(checkOut.getTime())) {
      throw ApiError.badRequest('Giriş və çıxış tarixləri düzgün formatda olmalıdır.');
    }

    if (checkOut <= checkIn) {
      throw ApiError.badRequest('Çıxış tarixi giriş tarixindən sonra olmalıdır.');
    }

    const nightsCount = Math.max(1, Math.round((checkOut.getTime() - checkIn.getTime()) / (1000 * 60 * 60 * 24)));
    if (nightsCount > 90) {
      throw ApiError.badRequest('Bir rezervasiyada maksimum 90 gecə bron edilə bilər.');
    }

    const numRooms = parseInt(data.roomsCount, 10) || 1;
    const numGuests = parseInt(data.guestsCount, 10) || 2;
    if (numRooms <= 0 || numGuests <= 0) {
      throw ApiError.badRequest('Otaq və qonaq sayı müsbət ədəd olmalıdır.');
    }

    const hotel = await prisma.hotel.findFirst({
      where: { id: hotelId, isActive: true, deletedAt: null }
    });
    if (!hotel) {
      throw ApiError.notFound('Otel tapılmadı və ya aktiv deyil.');
    }

    const room = await prisma.roomType.findFirst({
      where: { id: roomTypeId, hotelId, isActive: true, deletedAt: null }
    });
    if (!room) {
      throw ApiError.notFound('Otaq növü tapılmadı.');
    }

    if (numGuests > room.maxOccupancy * numRooms) {
      throw ApiError.badRequest(`Seçilmiş ${numRooms} otağın maksimum qonaq tutumu ${room.maxOccupancy * numRooms} nəfərdir.`);
    }

    // Verify linkedTourBookingId belongs to this user before applying 10% cross-sell discount
    let eligibleCrossSell = false;
    if (linkedTourBookingId) {
      const bookingUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true }
      });

      const tourBooking = await prisma.booking.findFirst({
        where: {
          id: linkedTourBookingId,
          deletedAt: null,
          status: { in: ['CONFIRMED', 'COMPLETED'] }
        }
      });

      if (!tourBooking) {
        throw ApiError.badRequest('Bağlı tur rezervasiyası tapılmadı və ya təsdiqlənməyib.');
      }

      const emailMatches = Boolean(
        bookingUser?.email &&
        tourBooking.contactEmail &&
        bookingUser.email.toLowerCase() === tourBooking.contactEmail.toLowerCase()
      );
      if (!emailMatches) {
        throw ApiError.forbidden('Bağlı tur rezervasiyası cari istifadəçiyə aid deyil.');
      }

      eligibleCrossSell = true;
    }

    const isDeposit = (paymentType === 'DEPOSIT' || paymentType === 'DEPOSIT_30') && hotel.allowDeposit;
    const isExternalCard = ['BIRBANK', 'TAMKART', 'BOLKART', 'ALBALI', 'KAPITAL_BANK', 'STRIPE', 'CARD'].includes(
      String(paymentMethod || '').toUpperCase()
    );
    const requiresVerifiedPayment = env.NODE_ENV === 'production' && isExternalCard && !paymentReference;

    const bookingId = await generateUniqueId('HB', 'hotelBooking');
    const bookingNumber = `HTR-${crypto.randomInt(100000, 999999)}`;
    const qrCodeToken = `HQR-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

    // Atomic check, rate calculation, room decrement, and booking creation inside $transaction
    const { booking, totalCalculatedAmount, paidAmount, depositDueDate, balanceToken } = await prisma.$transaction(async (tx) => {
      let calculatedTotal = 0;
      const nightPlans = [];

      const stepDate = new Date(checkIn);
      while (stepDate < checkOut) {
        const dateObj = new Date(stepDate);
        const dateKey = dateObj.toISOString().slice(0, 10);

        const existing = await tx.roomAvailabilityCalendar.findUnique({
          where: {
            roomTypeId_date: {
              roomTypeId,
              date: dateObj
            }
          }
        });

        if (existing && existing.isBlocked) {
          throw ApiError.badRequest(`${dateKey} tarixində bu otaq növü rezervasiya üçün bağlıdır.`);
        }

        const available = existing ? existing.availableCount : room.totalRoomsCount;
        if (available < numRooms) {
          throw ApiError.conflict(`${dateKey} tarixində kifayət qədər boş otaq yoxdur (Qalan otaq: ${available}).`);
        }

        const dynamicRate = calculateDynamicRoomRate({
          basePrice: Number(room.basePrice),
          availableCount: available,
          totalRoomsCount: room.totalRoomsCount,
          targetDate: dateObj,
          priceOverride: existing ? existing.priceOverride : null,
          dynamicPricingActive: hotel.dynamicPricingActive
        });

        calculatedTotal += dynamicRate.price * numRooms;
        nightPlans.push({ dateObj, existing, nextAvailable: available - numRooms });
        stepDate.setDate(stepDate.getDate() + 1);
      }

      let crossSellDiscount = 0;
      if (eligibleCrossSell) {
        crossSellDiscount = Math.round(calculatedTotal * 0.10 * 100) / 100;
        calculatedTotal = Math.max(0, calculatedTotal - crossSellDiscount);
      }
      calculatedTotal = Math.round(calculatedTotal * 100) / 100;

      let computedPaid = calculatedTotal;
      let computedPaymentStatus = 'PAID';
      let computedStatus = 'CONFIRMED';
      let computedBalanceToken = null;
      let computedDepositDueDate = null;

      if (isDeposit) {
        computedBalanceToken = crypto.randomBytes(24).toString('hex');
        const dueDaysBefore = 5;
        computedDepositDueDate = new Date(checkIn.getTime() - dueDaysBefore * 24 * 60 * 60 * 1000);
        if (computedDepositDueDate <= new Date()) {
          computedDepositDueDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
        }

        if (requiresVerifiedPayment) {
          computedPaid = 0;
          computedPaymentStatus = 'PENDING';
          computedStatus = 'PENDING';
        } else {
          computedPaid = Math.round(calculatedTotal * 0.30 * 100) / 100;
          computedPaymentStatus = 'PARTIALLY_PAID';
          computedStatus = 'PARTIALLY_PAID';
        }
      } else if (requiresVerifiedPayment) {
        computedPaid = 0;
        computedPaymentStatus = 'PENDING';
        computedStatus = 'PENDING';
      }

      // Reserve rooms atomically (no clamping — guaranteed available >= numRooms above)
      for (const plan of nightPlans) {
        if (plan.existing) {
          const updatedCal = await tx.roomAvailabilityCalendar.updateMany({
            where: {
              id: plan.existing.id,
              availableCount: { gte: numRooms },
              isBlocked: false
            },
            data: {
              availableCount: { decrement: numRooms }
            }
          });
          if (updatedCal.count === 0) {
            throw ApiError.conflict('Paralel rezervasiya səbəbilə seçilmiş tarixlərdə kifayət qədər boş otaq qalmadı.');
          }
        } else {
          const racId = await generateUniqueId('RAC', 'roomAvailabilityCalendar');
          await tx.roomAvailabilityCalendar.create({
            data: {
              id: racId,
              roomTypeId,
              date: plan.dateObj,
              availableCount: plan.nextAvailable
            }
          });
        }
      }

      const createdBooking = await tx.hotelBooking.create({
        data: {
          id: bookingId,
          bookingNumber,
          userId,
          companyId: hotel.companyId,
          hotelId,
          roomTypeId,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          nightsCount,
          roomsCount: numRooms,
          guestsCount: numGuests,
          primaryGuestName,
          primaryGuestPhone,
          primaryGuestEmail,
          guestNotes,
          totalAmount: calculatedTotal,
          paidAmount: computedPaid,
          paymentType: isDeposit ? 'DEPOSIT' : (paymentType === 'INSTALLMENT' ? 'INSTALLMENT' : 'FULL'),
          paymentMethod,
          paymentStatus: computedPaymentStatus,
          status: computedStatus,
          balanceToken: computedBalanceToken,
          depositDueDate: computedDepositDueDate,
          installmentMonths: installmentMonths ? parseInt(installmentMonths, 10) : null,
          qrCodeToken,
          linkedTourBookingId,
          crossSellDiscount: crossSellDiscount > 0 ? crossSellDiscount : null,
        },
        include: {
          hotel: { select: { name: true, address: true, city: true, starRating: true, checkInTime: true } },
          roomType: { select: { name: true, mealPlan: true, bedType: true } },
        }
      });

      return {
        booking: createdBooking,
        totalCalculatedAmount: calculatedTotal,
        paidAmount: computedPaid,
        depositDueDate: computedDepositDueDate,
        balanceToken: computedBalanceToken
      };
    });

    // Send corporate WhatsApp notification (no emojis, uses env.FRONTEND_WEB_URL)
    try {
      const frontendUrl = this._getFrontendUrl();
      const checkInFormatted = checkIn.toLocaleDateString('az-AZ');
      const checkOutFormatted = checkOut.toLocaleDateString('az-AZ');

      let messageText =
        `Hörmətli ${primaryGuestName}, ${hotel.name} üçün otaq rezervasiyanız qeydə alındı.\n\n` +
        `Rezervasiya Nömrəsi: ${bookingNumber}\n` +
        `Otaq Növü: ${room.name} (${numRooms} otaq, ${nightsCount} gecə)\n` +
        `Giriş / Çıxış: ${checkInFormatted} (${hotel.checkInTime}) - ${checkOutFormatted}\n` +
        `Ünvan: ${hotel.address}, ${hotel.city}\n\n`;

      if (requiresVerifiedPayment) {
        messageText += `Ödəniş Statusu: Ödəniş gözlənilir (${totalCalculatedAmount} AZN)\n\n`;
      } else if (isDeposit) {
        const remaining = Math.round((totalCalculatedAmount - paidAmount) * 100) / 100;
        const dueDateFormatted = depositDueDate ? depositDueDate.toLocaleDateString('az-AZ') : '-';
        const balanceUrl = `${frontendUrl}/hotels/pay/balance/${booking.id}?token=${balanceToken}`;
        messageText +=
          `Depozit (30%): ${paidAmount} AZN ödənildi.\n` +
          `Qalıq Məbləğ: ${remaining} AZN (Son ödəniş tarixi: ${dueDateFormatted})\n` +
          `Qalıq Ödəniş Linki: ${balanceUrl}\n\n`;
      } else {
        messageText += `Ödənilən Məbləğ: ${totalCalculatedAmount} AZN (Tam ödənilib)\n\n`;
      }

      messageText +=
        `Elektron Otel Vauçeri:\n${frontendUrl}/hotels/voucher/${booking.id}\n\n` +
        `Hörmətlə, TOURSALES`;

      await whatsappProvider.sendMessage({
        to: primaryGuestPhone,
        text: messageText,
        templateName: isDeposit ? 'hotel_deposit_confirmation' : 'hotel_booking_confirmation',
        bookingId: booking.id,
        metadata: {
          hotelId: hotel.id,
          hotelName: hotel.name,
          nightsCount,
          totalAmount: totalCalculatedAmount,
          isDeposit
        }
      });
    } catch (err) {
      console.error('[WhatsApp] Otel bildirişi xətası:', err.message);
    }

    return booking;
  }

  /**
   * Get user's hotel bookings
   */
  async getUserHotelBookings(userId) {
    const bookings = await prisma.hotelBooking.findMany({
      where: { userId, deletedAt: null },
      include: {
        hotel: {
          select: {
            id: true,
            name: true,
            city: true,
            address: true,
            starRating: true,
            images: true,
            featuredImage: true,
            checkInTime: true,
            checkOutTime: true
          }
        },
        roomType: {
          select: {
            id: true,
            name: true,
            bedType: true,
            mealPlan: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return bookings.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount),
      paidAmount: Number(b.paidAmount),
      crossSellDiscount: b.crossSellDiscount ? Number(b.crossSellDiscount) : 0,
      hotelImages: safeJsonParse(b.hotel?.images, [])
    }));
  }

  /**
   * Get single hotel booking details (with ownership check)
   */
  async getHotelBookingById(bookingId, user = null) {
    const booking = await prisma.hotelBooking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: {
        hotel: true,
        roomType: true,
        company: {
          select: { name: true, phoneNumber: true, email: true, logoUrl: true }
        }
      }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    if (user && !this._isAuthorizedForBooking(booking, user)) {
      throw ApiError.forbidden('Bu rezervasiyaya baxmaq üçün icazəniz yoxdur.');
    }

    return {
      ...booking,
      totalAmount: Number(booking.totalAmount),
      paidAmount: Number(booking.paidAmount),
      remainingAmount: Math.max(0, Math.round((Number(booking.totalAmount) - Number(booking.paidAmount)) * 100) / 100),
      hotelAmenities: safeJsonParse(booking.hotel?.amenities, []),
      hotelImages: safeJsonParse(booking.hotel?.images, []),
    };
  }

  /**
   * Get balance info (Requires valid balanceToken via timingSafeEqual OR authenticated owner/vendor/SuperAdmin)
   */
  async getBalanceInfo(bookingId, { token = null, user = null } = {}) {
    const booking = await prisma.hotelBooking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: {
        hotel: { select: { name: true } },
        roomType: { select: { name: true } }
      }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    const authorizedUser = this._isAuthorizedForBooking(booking, user);
    const validToken = Boolean(booking.balanceToken) && timingSafeTokenEqual(booking.balanceToken, token);

    if (!authorizedUser && !validToken) {
      throw ApiError.forbidden('Təhlükəsizlik tokeni etibarsızdır və ya bu məlumata icazəniz yoxdur.');
    }

    const total = Number(booking.totalAmount);
    const paid = Number(booking.paidAmount);
    const remaining = Math.max(0, Math.round((total - paid) * 100) / 100);

    return {
      bookingId: booking.id,
      bookingNumber: booking.bookingNumber,
      hotelName: booking.hotel?.name || '',
      roomName: booking.roomType?.name || '',
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      nightsCount: booking.nightsCount,
      primaryGuestName: booking.primaryGuestName,
      totalAmount: total,
      paidAmount: paid,
      remainingAmount: remaining,
      depositDueDate: booking.depositDueDate,
      paymentStatus: booking.paymentStatus,
      status: booking.status
    };
  }

  /**
   * Vendor: Get bookings for vendor's hotels
   */
  async getVendorHotelBookings(companyId, query = {}) {
    const { status, hotelId, search } = query;

    const where = {
      deletedAt: null
    };
    if (companyId) where.companyId = companyId;
    if (hotelId) where.hotelId = hotelId;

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
    }

    if (search) {
      const searchConditions = [
        { bookingNumber: { contains: search, mode: 'insensitive' } },
        { primaryGuestName: { contains: search, mode: 'insensitive' } },
        { primaryGuestPhone: { contains: search, mode: 'insensitive' } },
        { primaryGuestEmail: { contains: search, mode: 'insensitive' } }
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

    const bookings = await prisma.hotelBooking.findMany({
      where,
      include: {
        hotel: { select: { id: true, name: true, city: true } },
        roomType: { select: { id: true, name: true, bedType: true } }
      },
      orderBy: { createdAt: 'desc' }
    });

    return bookings.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount),
      paidAmount: Number(b.paidAmount),
      remainingAmount: Math.max(0, Math.round((Number(b.totalAmount) - Number(b.paidAmount)) * 100) / 100)
    }));
  }

  /**
   * Cancel hotel booking and restore room inventory
   */
  async cancelHotelBooking(bookingId, user = null, reason = '') {
    const booking = await prisma.hotelBooking.findFirst({
      where: { id: bookingId, deletedAt: null }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    if (user && !this._isAuthorizedForBooking(booking, user)) {
      throw ApiError.forbidden('Bu rezervasiyanı ləğv etmək üçün icazəniz yoxdur.');
    }

    if (booking.status === 'CANCELLED') {
      return booking;
    }

    const updated = await prisma.$transaction(async (tx) => {
      const cancelled = await tx.hotelBooking.update({
        where: { id: bookingId },
        data: {
          status: 'CANCELLED',
          cancellationReason: reason || 'Müştəri tərəfindən ləğv edildi'
        }
      });

      const stepDate = new Date(booking.checkInDate);
      while (stepDate < booking.checkOutDate) {
        const dateObj = new Date(stepDate);
        const entry = await tx.roomAvailabilityCalendar.findUnique({
          where: {
            roomTypeId_date: {
              roomTypeId: booking.roomTypeId,
              date: dateObj
            }
          }
        });

        if (entry) {
          await tx.roomAvailabilityCalendar.update({
            where: { id: entry.id },
            data: {
              availableCount: { increment: booking.roomsCount }
            }
          });
        }
        stepDate.setDate(stepDate.getDate() + 1);
      }

      return cancelled;
    });

    return updated;
  }

  /**
   * Pay remaining balance for hotel booking
   * Strict guard against null token bypass using crypto.timingSafeEqual
   */
  async payHotelBalance(bookingId, token, paymentDetails = {}) {
    const booking = await prisma.hotelBooking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { hotel: true, roomType: true }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    if (booking.status === 'CANCELLED') {
      throw ApiError.badRequest('Ləğv edilmiş rezervasiya üçün qalıq ödəniş etmək mümkün deyil.');
    }

    const user = paymentDetails.user || null;
    const isAuthorizedUser = this._isAuthorizedForBooking(booking, user);
    const isValidToken = Boolean(booking.balanceToken) && timingSafeTokenEqual(booking.balanceToken, token);

    if (!isAuthorizedUser && !isValidToken) {
      throw ApiError.forbidden('Təhlükəsizlik tokeni etibarsızdır.');
    }

    const total = Number(booking.totalAmount);
    const paid = Number(booking.paidAmount);
    const remaining = Math.max(0, Math.round((total - paid) * 100) / 100);

    if (remaining <= 0) {
      return {
        success: true,
        message: 'Bu rezervasiyanın bütün ödənişi artıq tamamlanıb.',
        booking
      };
    }

    const effectiveMethod = paymentDetails.paymentMethod || booking.paymentMethod || 'KAPITAL_BANK';
    const isExternalCard = ['BIRBANK', 'TAMKART', 'BOLKART', 'ALBALI', 'KAPITAL_BANK', 'STRIPE', 'CARD'].includes(
      String(effectiveMethod).toUpperCase()
    );
    const hasPaymentRef = Boolean(paymentDetails.paymentReference && String(paymentDetails.paymentReference).trim());
    if (env.NODE_ENV === 'production' && isExternalCard && !hasPaymentRef) {
      throw ApiError.badRequest('Kart ödənişinin təsdiqi üçün ödəniş istinad nömrəsi (paymentReference) tələb olunur.');
    }

    const updated = await prisma.hotelBooking.update({
      where: { id: bookingId },
      data: {
        paidAmount: total,
        paymentStatus: 'PAID',
        status: 'CONFIRMED',
        paymentMethod: effectiveMethod,
        installmentMonths: paymentDetails.installmentMonths
          ? parseInt(paymentDetails.installmentMonths, 10)
          : booking.installmentMonths,
      }
    });

    // Send corporate confirmation notification (zero emojis, env.FRONTEND_WEB_URL)
    try {
      const frontendUrl = this._getFrontendUrl();
      await whatsappProvider.sendMessage({
        to: booking.primaryGuestPhone,
        text:
          `Hörmətli ${booking.primaryGuestName}, ${booking.hotel.name} üçün ${remaining} AZN qalıq ödənişiniz qəbul edildi.\n\n` +
          `Otel rezervasiyanız tam təsdiqləndi. Giriş zamanı elektron QR vauçerinizi təqdim edin:\n` +
          `${frontendUrl}/hotels/voucher/${booking.id}\n\n` +
          `Hörmətlə, TOURSALES`,
        templateName: 'hotel_balance_paid_confirmation',
        bookingId: booking.id
      });
    } catch (err) {
      console.error('[WhatsApp] Qalıq təsdiq mesajı xətası:', err.message);
    }

    return {
      success: true,
      paidAmount: remaining,
      totalPaid: total,
      booking: updated
    };
  }
}

export default new HotelBookingsService();
