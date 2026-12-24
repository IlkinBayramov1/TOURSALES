import crypto from 'crypto';
import { asyncHandler } from '../../core/utils.js';
import paymentOrchestrator from './payment.orchestrator.js';
import ApiError from '../../core/api.error.js';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import { ROLES } from '../../config/constants.js';
import { detectCardBin, calculateInstallmentSchedule } from '../../utils/bin-detector.js';

const SENSITIVE_PASSENGER_FIELDS = [
  'passport',
  'passportNumber',
  'passengerPassport',
  'passportUrl',
  'finCode',
  'fin',
  'documentNumber',
  'idNumber',
  'birthDate',
  'gender',
];

const sanitizePassengersForRestrictedVendor = (passengers, agencyRole) => {
  if (!Array.isArray(passengers)) return [];
  return passengers.map((passenger) => {
    if (!passenger || typeof passenger !== 'object') return passenger;
    const sanitized = { ...passenger };
    for (const field of SENSITIVE_PASSENGER_FIELDS) {
      delete sanitized[field];
    }
    if (agencyRole === 'ACCOUNTANT') {
      delete sanitized.emergencyPhone;
      delete sanitized.notes;
    }
    return sanitized;
  });
};

const safeTokenEqual = (provided, expected) => {
  if (typeof provided !== 'string' || typeof expected !== 'string' || !provided || !expected) {
    return false;
  }
  const bufA = Buffer.from(provided, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

const isAuthorizedForBooking = (user, booking) => {
  if (!user || !booking) return false;
  if (user.role === ROLES.SUPERADMIN) return true;
  if (user.role === ROLES.VENDOR && user.companyId && user.companyId === booking.companyId) {
    return true;
  }
  if (user.email && booking.contactEmail && user.email.toLowerCase() === booking.contactEmail.toLowerCase()) {
    return true;
  }
  return false;
};

const maskSensitiveValue = (val) => {
  const str = String(val ?? '').trim();
  if (!str) return '';
  if (str.length <= 4) return '***';
  return `${'*'.repeat(str.length - 4)}${str.slice(-4)}`;
};

const sanitizePassengersForPublic = (passengers) => {
  if (!Array.isArray(passengers)) return [];
  return passengers.map((passenger) => {
    if (!passenger || typeof passenger !== 'object') return passenger;
    const sanitized = { ...passenger };
    for (const field of SENSITIVE_PASSENGER_FIELDS) {
      if (sanitized[field]) {
        sanitized[field] = maskSensitiveValue(sanitized[field]);
      }
    }
    return sanitized;
  });
};

const deriveDeterministicIdempotencyKey = (provider, payload = {}) => {
  const providerSlug = String(provider || 'unknown').toLowerCase();
  const externalEventId =
    payload.eventId ||
    payload.event_id ||
    payload.orderId ||
    payload.order_id ||
    payload.transactionId ||
    payload.providerTransactionId ||
    payload.paymentId ||
    null;

  if (externalEventId) {
    return `whk_${providerSlug}_${String(externalEventId)}`;
  }

  const canonical = JSON.stringify({
    provider: providerSlug,
    bookingId: payload.bookingId || null,
    status: payload.status || null,
    paymentType: payload.paymentType || 'FULL',
    amount: payload.amount ?? null,
  });
  const digest = crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 32);
  return `whk_${providerSlug}_${digest}`;
};

class PaymentsController {
  detectBin = asyncHandler(async (req, res) => {
    const { cardNumberOrBin, amount, currency = 'AZN' } = req.body;
    const detection = detectCardBin(cardNumberOrBin);

    let installments = [];
    if (detection.isInstallment && amount) {
      installments = calculateInstallmentSchedule(parseFloat(amount), detection.supportedMonths, currency);
    }

    return res.status(200).json({
      status: 'success',
      msg: 'Kart BIN məlumatı təhlil edildi.',
      data: {
        ...detection,
        installments
      }
    });
  });

  initiatePayment = asyncHandler(async (req, res) => {
    const {
      bookingId,
      currency,
      provider = 'BIRBANK',
      returnUrl,
      cancelUrl,
      installmentMonths = 1,
      paymentType = 'FULL' // 'FULL', 'DEPOSIT', 'BALANCE'
    } = req.body;

    if (!bookingId) {
      throw ApiError.badRequest('Rezervasiya ID (bookingId) daxil edilməlidir.');
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: true }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    const expectedAmount = paymentOrchestrator.computeExpectedAmount(booking, paymentType);
    if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
      throw ApiError.badRequest('Bu rezervasiya üçün ödəniləcək etibarlı məbləğ tapılmadı.');
    }

    const result = await paymentOrchestrator.initiatePayment({
      bookingId,
      amount: expectedAmount,
      currency: currency || booking.tour?.currency || 'AZN',
      provider,
      returnUrl,
      cancelUrl,
      installmentMonths: parseInt(installmentMonths, 10) || 1,
      paymentType
    });

    return res.status(200).json({
      status: 'success',
      msg: 'Ödəniş sessiyası uğurla başladıldı.',
      data: result
    });
  });

  getBalanceInfo = asyncHandler(async (req, res) => {
    const { bookingId } = req.params;
    const token = req.query.token;

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: {
        tour: {
          select: {
            id: true,
            title: true,
            startDate: true,
            endDate: true,
            meetingPointAddress: true,
            currency: true,
            images: true,
            guideId: true
          }
        },
        company: {
          select: {
            id: true,
            name: true,
            phoneNumber: true,
            logoUrl: true
          }
        }
      }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    const hasAuthAccess = isAuthorizedForBooking(req.user, booking);
    const hasValidToken = Boolean(booking.balanceToken) && safeTokenEqual(String(token || ''), booking.balanceToken);

    if (!hasAuthAccess && !hasValidToken) {
      throw ApiError.forbidden('Bu rezervasiyanın qalıq ödəniş məlumatlarına baxmaq üçün etibarlı token və ya səlahiyyətli hesab tələb olunur.');
    }

    const isVendorCaller = req.user?.role === ROLES.VENDOR;
    const agencyRole = isVendorCaller ? String(req.user.agencyRole || '').trim().toUpperCase() : null;
    const isOwningCustomer = Boolean(
      req.user?.email && booking.contactEmail && req.user.email.toLowerCase() === booking.contactEmail.toLowerCase()
    );
    const isPrivilegedVendor = isVendorCaller && ['OWNER', 'MANAGER'].includes(agencyRole);

    if (isVendorCaller && agencyRole === 'GUIDE' && booking.tour?.guideId !== req.user.id && !isOwningCustomer) {
      throw ApiError.forbidden('Bu tura giriş icazəniz yoxdur.');
    }

    let parsedPassengers = [];
    try {
      parsedPassengers = booking.passengersData ? JSON.parse(booking.passengersData) : [];
    } catch {
      parsedPassengers = [];
    }

    let safePassengers;
    if (req.user?.role === ROLES.SUPERADMIN || isOwningCustomer || isPrivilegedVendor) {
      safePassengers = parsedPassengers;
    } else if (isVendorCaller) {
      safePassengers = sanitizePassengersForRestrictedVendor(parsedPassengers, agencyRole);
    } else {
      safePassengers = sanitizePassengersForPublic(parsedPassengers);
    }

    const isGuideMasked = isVendorCaller && agencyRole === 'GUIDE' && !isOwningCustomer;

    return res.status(200).json({
      status: 'success',
      msg: 'Qalıq ödəniş məlumatları əldə edildi.',
      data: {
        bookingId: booking.id,
        bookingNumber: booking.id.replace('TR-', 'TS-'),
        passengerName: `${booking.passengerName} ${booking.passengerSurname}`,
        contactNumber: hasAuthAccess ? booking.contactNumber : maskSensitiveValue(booking.contactNumber),
        contactEmail: booking.contactEmail,
        isFinancialMasked: isGuideMasked,
        totalAmount: isGuideMasked ? 0 : Number(booking.totalAmount),
        paidAmount: isGuideMasked ? 0 : Number(booking.paidAmount),
        remainingAmount: Number(booking.remainingAmount),
        currency: booking.tour?.currency || 'AZN',
        paymentStatus: booking.paymentStatus,
        paymentType: booking.paymentType,
        depositDueDate: booking.depositDueDate,
        depositPaidAt: booking.depositPaidAt,
        balancePaidAt: booking.balancePaidAt,
        seats: booking.seats,
        tour: booking.tour,
        company: booking.company,
        passengers: safePassengers
      }
    });
  });

  payBalance = asyncHandler(async (req, res) => {
    const bookingId = req.params.bookingId || req.body.bookingId;
    const {
      provider = 'BIRBANK',
      token: bodyToken,
      returnUrl,
      cancelUrl,
      installmentMonths = 1
    } = req.body || {};
    const token = bodyToken || req.query.token;

    if (!bookingId) {
      throw ApiError.badRequest('Rezervasiya ID (bookingId) daxil edilməlidir.');
    }

    const booking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: true }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    const hasAuthAccess = isAuthorizedForBooking(req.user, booking);
    const hasValidToken = Boolean(booking.balanceToken) && safeTokenEqual(String(token || ''), booking.balanceToken);

    if (!hasAuthAccess && !hasValidToken) {
      throw ApiError.forbidden('Qalıq ödənişi başlatmaq üçün etibarlı token və ya səlahiyyətli hesab tələb olunur.');
    }

    const remainingAmount = Number(booking.remainingAmount);
    if (remainingAmount <= 0 || booking.paymentStatus === 'PAID') {
      throw ApiError.badRequest('Bu sifarişin qalıq borcu yoxdur, tam ödənilib.');
    }

    const result = await paymentOrchestrator.initiatePayment({
      bookingId,
      amount: remainingAmount,
      currency: booking.tour?.currency || 'AZN',
      provider,
      returnUrl,
      cancelUrl,
      installmentMonths: parseInt(installmentMonths, 10) || 1,
      paymentType: 'BALANCE'
    });

    return res.status(200).json({
      status: 'success',
      msg: 'Qalıq ödəniş sessiyası uğurla başladıldı.',
      data: result
    });
  });

  simulateSuccess = asyncHandler(async (req, res) => {
    if (env.NODE_ENV === 'production') {
      throw ApiError.forbidden('Ödəniş simulyasiyası production mühitində qadağandır.');
    }

    const { bookingId, paymentType = 'FULL', amount, provider } = req.body || {};
    if (!bookingId) {
      throw ApiError.badRequest('bookingId daxil edilməlidir.');
    }

    const result = await paymentOrchestrator.simulatePaymentSuccess({
      bookingId,
      paymentType,
      amount: amount !== undefined ? parseFloat(amount) : undefined,
      provider: provider || 'BIRBANK'
    });

    return res.status(200).json({
      status: 'success',
      msg: 'Ödəniş simulyasiyası uğurla tamamlandı.',
      data: result
    });
  });

  handleWebhook = asyncHandler(async (req, res) => {
    const { provider } = req.params;
    const idempotencyKey =
      req.headers['idempotency-key'] ||
      req.headers['x-idempotency-key'] ||
      req.body?.idempotencyKey ||
      deriveDeterministicIdempotencyKey(provider, req.body);

    const result = await paymentOrchestrator.handleWebhook({
      provider,
      idempotencyKey: String(idempotencyKey),
      headers: req.headers,
      payload: req.body,
      rawBody: req.rawBody
    });

    return res.status(200).json({
      status: 'success',
      msg: 'Webhook uğurla emal edildi.',
      data: result
    });
  });

  getProviders = asyncHandler(async (_req, res) => {
    const availableProviders = Array.from(paymentOrchestrator.providers.keys());
    return res.status(200).json({
      status: 'success',
      msg: 'Dəstəklənən ödəniş provayderləri gətirildi.',
      data: availableProviders
    });
  });
}

export const paymentsController = new PaymentsController();
export default paymentsController;
