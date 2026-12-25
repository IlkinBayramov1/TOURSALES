import crypto from 'crypto';
import path from 'path';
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
import seatService, { parseVendorHoldSeats, resolveTourCapacity } from '../tours/seat.service.js';
import {
  parseAdditionalCountries,
  parseFlightDetails,
  parseHotelOptions,
  parseIntercityTransfers
} from '../tours/tours.service.js';
import {
  OCCUPYING_BOOKING_STATUSES,
  resolveVehicleSpec,
  computeSeatCoordinates
} from '../../config/vehicles.js';
import { resolveCompanyPlan, getCommissionRateForTour, getPlanEntitlements } from '../subscriptions/plan.helper.js';
import voucherService from '../vouchers/voucher.service.js';
import { resolveRegionStops } from '../../config/azRegions.js';
import cacheService from '../../utils/cache.js';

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

export function parsePackageInclusions(raw) {
  return safeJsonArray(raw)
    .map((item) => (typeof item === 'string' ? item.trim() : String(item ?? '').trim()))
    .filter(Boolean);
}

function formatBookingTourExtras(tour) {
  if (!tour) return tour;
  const isForeign = tour.type === 'FOREIGN';
  return {
    ...tour,
    additionalCountries: parseAdditionalCountries(tour.additionalCountries, tour.destinationCountry || ''),
    flightDetails: parseFlightDetails(tour.flightDetails),
    hotelOptions: isForeign ? parseHotelOptions(tour.hotelOptions) : [],
    intercityTransfers: isForeign ? parseIntercityTransfers(tour.intercityTransfers) : [],
  };
}

function buildBookingPackageSnapshot(b) {
  const packageId = b?.packageId || null;
  const packageName = b?.packageName || null;
  const rawPrice = b?.packageUnitPrice;
  const numericPrice = rawPrice !== null && rawPrice !== undefined && rawPrice !== '' ? Number(rawPrice) : null;
  const packageUnitPrice = numericPrice !== null && Number.isFinite(numericPrice) ? numericPrice : null;
  const packageInclusions = parsePackageInclusions(b?.packageInclusions);

  return {
    packageId,
    packageName,
    packageUnitPrice,
    packageInclusions,
  };
}

export function getNormalizedAgencyRole(reqUser) {
  if (!reqUser || reqUser.role !== ROLES.VENDOR) return null;
  const normalized = String(reqUser.agencyRole || '').trim().toUpperCase();
  return normalized || null;
}

export function assertGuideTourAccess(tour, reqUser) {
  if (!reqUser || reqUser.role === ROLES.SUPERADMIN) return;
  if (reqUser.role === ROLES.VENDOR) {
    const agencyRole = getNormalizedAgencyRole(reqUser);
    if (agencyRole === 'GUIDE') {
      if (!tour || tour.guideId !== reqUser.id) {
        throw ApiError.forbidden('Bu tura giriş icazəniz yoxdur. Yalnız sizə təhkim edilmiş turlara baxa bilərsiniz.');
      }
    }
  }
}

const BAKU_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Baku',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatBakuDateStr(dateVal) {
  if (!dateVal) return null;
  const d = dateVal instanceof Date ? dateVal : new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;
  return BAKU_DATE_FORMATTER.format(d);
}

export function assertBookingEligibleForBoarding(booking, tourId, reqUser, { requireTourId = true } = {}) {
  if (!booking) {
    throw ApiError.notFound('Bilet tapılmadı.');
  }

  assertGuideTourAccess(booking.tour, reqUser);

  if (requireTourId && !tourId) {
    throw ApiError.badRequest('Tur seçimi mütləqdir.');
  }

  if (tourId && booking.tourId !== tourId) {
    throw ApiError.badRequest(
      `Bu bilet başqa tura aiddir. (Biletin turu: "${booking.tour?.title || booking.tourId}")`
    );
  }

  const bookingStatus = String(booking.status || '').trim().toUpperCase();
  if (['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(bookingStatus)) {
    throw ApiError.badRequest('Ləğv edilmiş, geri qaytarılmış və ya müddəti bitmiş bilet ilə minik mümkün deyil.');
  }

  const paymentStatus = String(booking.paymentStatus || '').trim().toUpperCase();
  const totalAmount = Number(booking.totalAmount || 0);
  const paidAmount = Number(booking.paidAmount || 0);
  if (
    bookingStatus === 'PENDING' ||
    ['PENDING', 'FAILED', 'REFUNDED', 'EXPIRED'].includes(paymentStatus) ||
    (totalAmount > 0 && paidAmount <= 0)
  ) {
    throw ApiError.badRequest('Ödənilməmiş bilet ilə minik mümkün deyil.');
  }
}

export function buildBoardingWarnings(booking) {
  const warnings = [];
  let isNotTodayTour = false;
  const startRaw = booking?.tour?.startDate || null;
  const startStr = formatBakuDateStr(startRaw);

  if (startStr) {
    const todayStr = formatBakuDateStr(new Date());
    const endRaw = booking?.tour?.endDate || startRaw;
    const rawEndStr = formatBakuDateStr(endRaw) || startStr;
    const endStr = rawEndStr < startStr ? startStr : rawEndStr;

    if (todayStr && (todayStr < startStr || todayStr > endStr)) {
      isNotTodayTour = true;
      const [year, month, day] = startStr.split('-');
      warnings.push(`Diqqət: Bu turun səfər tarixi bu gün deyil (${day}.${month}.${year}).`);
    }
  }

  const totalAmount = Number(booking?.totalAmount || 0);
  const paidAmount = Number(booking?.paidAmount || 0);
  const remainingAmount = Number(
    booking?.remainingAmount !== null && booking?.remainingAmount !== undefined
      ? booking.remainingAmount
      : Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100)
  );
  const paymentStatus = String(booking?.paymentStatus || '').trim().toUpperCase();
  const hasRemainingDebt = remainingAmount > 0 && paymentStatus !== 'PAID';

  if (hasRemainingDebt) {
    warnings.push(`Diqqət: Müştərinin qalıq borcu var (${remainingAmount} AZN).`);
  }

  return {
    isNotTodayTour,
    tourStartDate: startRaw,
    hasRemainingDebt,
    remainingAmount,
    warnings,
  };
}

export function hasExplicitPassengerNames(booking) {
  if (!booking?.passengersData) return false;
  let rawList = [];
  if (Array.isArray(booking.passengersData)) {
    rawList = booking.passengersData;
  } else if (typeof booking.passengersData === 'string') {
    try {
      const parsed = JSON.parse(booking.passengersData);
      if (Array.isArray(parsed)) rawList = parsed;
    } catch {
      return false;
    }
  }

  if (rawList.length <= 1) return false;

  const baseName = [booking?.passengerName, booking?.passengerSurname]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toLowerCase();

  const escapedBase = baseName ? baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  const baseIndexedRegex = escapedBase ? new RegExp(`^${escapedBase}\\s*\\(\\d+\\)$`, 'i') : null;

  const normalizedNames = [];
  for (const item of rawList) {
    const trimmed = typeof item?.fullName === 'string' ? item.fullName.trim() : '';
    if (!trimmed) return false;

    const lower = trimmed.toLowerCase();
    if (/^(sərnişin|müştəri)(\s*\(\d+\)|\s+\d+)?$/i.test(lower)) {
      return false;
    }
    if (baseIndexedRegex && baseIndexedRegex.test(lower)) {
      return false;
    }
    normalizedNames.push(lower);
  }

  const distinctNames = new Set(normalizedNames);
  return distinctNames.size > 1;
}

function runInBookingTx(fn) {
  if (typeof prisma.$transaction === 'function') {
    return prisma.$transaction(fn);
  }
  return fn(prisma);
}

async function acquireLockedBooking(tx, bookingId, fallbackBooking = null) {
  if (!bookingId) return null;
  const client = tx?.booking ? tx : prisma;
  if (typeof tx?.$queryRaw === 'function') {
    await tx.$queryRaw`SELECT id FROM \`Booking\` WHERE id = ${bookingId} FOR UPDATE`;
  }
  if (typeof client.booking?.findFirst === 'function' && (!fallbackBooking || typeof tx?.$queryRaw === 'function')) {
    return client.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: { tour: true },
    });
  }
  return fallbackBooking;
}

function normalizeSeatSelection(seatNumber = null, seatNumbers = null) {
  if (Array.isArray(seatNumbers) && seatNumbers.length > 0) {
    return seatNumbers.map((s) => Number(s)).filter((n) => Number.isFinite(n));
  }
  if (seatNumber !== undefined && seatNumber !== null && seatNumber !== '' && !Number.isNaN(Number(seatNumber))) {
    return [Number(seatNumber)];
  }
  return [];
}

function resolveTargetSeatSet(passengers, seatNumber = null, seatNumbers = null) {
  const normalizedSeats = normalizeSeatSelection(seatNumber, seatNumbers);
  const hasExplicitSeats = normalizedSeats.length > 0;
  if (hasExplicitSeats) {
    const targetSeatSet = new Set(normalizedSeats);
    const matched = passengers.filter((p) => targetSeatSet.has(Number(p.seatNumber)));
    if (matched.length === 0) {
      throw ApiError.badRequest('Seçilmiş oturacaq(lar) bu sifarişdə tapılmadı.');
    }
    return { targetSeatSet, matched, hasExplicitSeats: true };
  }
  return {
    targetSeatSet: new Set(passengers.map((p) => Number(p.seatNumber))),
    matched: passengers,
    hasExplicitSeats: false,
  };
}

export function buildBookingDocumentItems(bookingId, rawDocuments) {
  const paths = safeJsonArray(rawDocuments);
  return paths
    .filter((p) => typeof p === 'string' && p.trim().length > 0)
    .map((p) => {
      const fileId = path.basename(p);
      return {
        fileId,
        fileName: fileId,
        downloadUrl: `/api/v1/bookings/${bookingId}/documents/${encodeURIComponent(fileId)}`,
      };
    });
}

function buildBalancePaymentUrl(bookingId, balanceToken) {
  if (!bookingId || !balanceToken) return null;
  const frontendUrl = (env.FRONTEND_WEB_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return `${frontendUrl}/pay/balance/${bookingId}?token=${balanceToken}`;
}

function serializeTransactions(transactions) {
  if (!Array.isArray(transactions)) return [];
  return transactions.map((tx) => ({
    ...tx,
    amount: Number(tx.amount || 0),
    commission: tx.commission !== null && tx.commission !== undefined ? Number(tx.commission) : null,
    netAmount: tx.netAmount !== null && tx.netAmount !== undefined ? Number(tx.netAmount) : null,
  }));
}

export function computeBookingCancelPreview(booking) {
  const paidAmountNum = Number(booking?.paidAmount || 0);
  const policyRule = '>=72 saat: 100%, 24-72 saat: 70%, <24 saat: 30%';

  if (!booking) {
    return {
      canCancel: false,
      reason: 'Rezervasiya tapılmadı.',
      diffHours: 0,
      refundPercent: 0,
      refundAmount: 0,
      retainedAmount: paidAmountNum,
      paidAmount: paidAmountNum,
      policyRule,
    };
  }

  if (booking.status === 'CANCELLED') {
    return {
      canCancel: false,
      reason: 'Bu rezervasiya artıq ləğv edilib.',
      diffHours: 0,
      refundPercent: 0,
      refundAmount: 0,
      retainedAmount: paidAmountNum,
      paidAmount: paidAmountNum,
      policyRule,
    };
  }

  if (!booking.tour?.startDate) {
    return {
      canCancel: false,
      reason: 'Turun başlama tarixi təyin edilməyib.',
      diffHours: 0,
      refundPercent: 0,
      refundAmount: 0,
      retainedAmount: paidAmountNum,
      paidAmount: paidAmountNum,
      policyRule,
    };
  }

  const now = new Date();
  const tourStart = new Date(booking.tour.startDate);
  const diffHours = Number(((tourStart.getTime() - now.getTime()) / (1000 * 60 * 60)).toFixed(2));

  if (diffHours <= 0) {
    return {
      canCancel: false,
      reason: 'Başlamış və ya artıq keçmiş turları ləğv etmək olmaz.',
      diffHours,
      refundPercent: 0,
      refundAmount: 0,
      retainedAmount: paidAmountNum,
      paidAmount: paidAmountNum,
      policyRule,
    };
  }

  let refundPercent = 30;
  if (diffHours >= 72) {
    refundPercent = 100;
  } else if (diffHours >= 24) {
    refundPercent = 70;
  }

  const refundAmount = Number(((paidAmountNum * refundPercent) / 100).toFixed(2));
  const retainedAmount = Number((paidAmountNum - refundAmount).toFixed(2));

  return {
    canCancel: true,
    reason: null,
    diffHours,
    refundPercent,
    refundAmount,
    retainedAmount,
    paidAmount: paidAmountNum,
    policyRule,
  };
}

function sanitizePassengersForRole(passengers = [], reqUser = null) {
  if (!Array.isArray(passengers)) return [];
  if (!reqUser || reqUser.role === ROLES.SUPERADMIN || reqUser.role !== ROLES.VENDOR) {
    return passengers;
  }

  const agencyRole = getNormalizedAgencyRole(reqUser);
  if (agencyRole === 'OWNER' || agencyRole === 'MANAGER') {
    return passengers;
  }

  if (agencyRole === 'ACCOUNTANT') {
    return passengers.map((p) => {
      const {
        passportNumber: _pn,
        passportUrl: _pu,
        birthDate: _bd,
        gender: _g,
        emergencyPhone: _ep,
        notes: _n,
        ...rest
      } = p;
      return rest;
    });
  }

  if (agencyRole === 'GUIDE') {
    return passengers.map((p) => {
      const {
        passportNumber: _pn,
        passportUrl: _pu,
        birthDate: _bd,
        gender: _g,
        ...rest
      } = p;
      return rest;
    });
  }

  return passengers.map((p) => ({
    seatNumber: p.seatNumber,
    fullName: p.fullName,
    phone: p.phone,
    isCheckedIn: p.isCheckedIn,
    checkedInAt: p.checkedInAt || null,
    checkedInBy: p.checkedInBy || null,
  }));
}

export function sanitizeBookingForRole(payload, reqUser = null) {
  if (!payload || !reqUser || reqUser.role === ROLES.SUPERADMIN || reqUser.role !== ROLES.VENDOR) {
    return payload;
  }

  const agencyRole = getNormalizedAgencyRole(reqUser);
  if (agencyRole === 'OWNER' || agencyRole === 'MANAGER') {
    return payload;
  }

  if (agencyRole === 'ACCOUNTANT') {
    const sanitizedPassengers = sanitizePassengersForRole(payload.passengers, reqUser);
    return {
      ...payload,
      documents: [],
      documentItems: [],
      passengerPassport: null,
      passengers: sanitizedPassengers,
      ...(payload.passengersData !== undefined ? { passengersData: JSON.stringify(sanitizedPassengers) } : {}),
      chatConversationId: null,
      cancelPreview: payload.cancelPreview
        ? {
            ...payload.cancelPreview,
            canCancel: false,
            reason: 'Mühasib rolü sifarişi ləğv edə bilməz.',
          }
        : null,
    };
  }

  if (agencyRole === 'GUIDE') {
    const tourGuideId = payload.tour?.guideId ?? payload.guideId ?? null;
    if (tourGuideId !== reqUser.id) {
      throw ApiError.forbidden('Bu sifariş sizə təhkim edilmiş tura aid deyil.');
    }

    const sanitizedPassengers = sanitizePassengersForRole(payload.passengers, reqUser);
    const remAmount = Number(payload.remainingAmount || 0);

    return {
      ...payload,
      isFinancialMasked: true,
      totalAmount: 0,
      totalPrice: 0,
      paidAmount: 0,
      packageUnitPrice: null,
      remainingAmount: remAmount,
      hasRemainingDebt: remAmount > 0 && payload.paymentStatus !== 'PAID',
      transactions: [],
      installmentMonths: null,
      installmentCardType: null,
      balanceToken: null,
      balancePaymentUrl: null,
      documents: [],
      documentItems: [],
      passengerPassport: null,
      passengers: sanitizedPassengers,
      ...(payload.passengersData !== undefined ? { passengersData: JSON.stringify(sanitizedPassengers) } : {}),
      chatConversationId: null,
      cancelPreview: null,
    };
  }

  throw ApiError.forbidden('Agentlik daxili rolunuz təyin edilməyib. Bu məlumatlara giriş icazəniz yoxdur.');
}

function parseDateBoundary(value, isEnd = false) {
  if (!value) return null;
  const str = String(value).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T${isEnd ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

function buildBookingSearchWhere({ companyId = null, query = {}, reqUser = null }) {
  const {
    tourId,
    status,
    tourType,
    paymentStatus,
    channel,
    startDate,
    endDate,
    dateFrom,
    dateTo,
    dateType = 'booking',
    tourDateFrom,
    tourDateTo,
    search,
  } = query;

  const where = {
    deletedAt: null,
  };
  const andConditions = [];
  const tourConditions = {};

  if (companyId) {
    where.companyId = companyId;
  }
  if (tourId) {
    where.tourId = tourId;
  }
  if (paymentStatus) {
    where.paymentStatus = paymentStatus;
  }
  if (channel) {
    where.bookingChannel = channel;
  }
  if (tourType) {
    tourConditions.type = tourType;
  }

  if (status && status !== 'ALL') {
    if (status === 'PARTIALLY_PAID') {
      andConditions.push({ status: { not: 'CANCELLED' } });
      andConditions.push({
        OR: [
          { paymentStatus: 'PARTIALLY_PAID' },
          { remainingAmount: { gt: 0 }, paidAmount: { gt: 0 } },
        ],
      });
    } else {
      where.status = status;
    }
  }

  if (startDate || endDate) {
    where.bookingDate = {};
    const parsedStart = parseDateBoundary(startDate, false);
    const parsedEnd = parseDateBoundary(endDate, true);
    if (parsedStart) where.bookingDate.gte = parsedStart;
    if (parsedEnd) where.bookingDate.lte = parsedEnd;
  }

  if (dateFrom || dateTo) {
    const parsedFrom = parseDateBoundary(dateFrom, false);
    const parsedTo = parseDateBoundary(dateTo, true);
    if (parsedFrom || parsedTo) {
      if (String(dateType).toLowerCase() === 'trip') {
        tourConditions.startDate = { ...(tourConditions.startDate || {}) };
        if (parsedFrom) tourConditions.startDate.gte = parsedFrom;
        if (parsedTo) tourConditions.startDate.lte = parsedTo;
      } else {
        where.createdAt = { ...(where.createdAt || {}) };
        if (parsedFrom) where.createdAt.gte = parsedFrom;
        if (parsedTo) where.createdAt.lte = parsedTo;
      }
    }
  }

  if (tourDateFrom || tourDateTo) {
    const parsedTourFrom = parseDateBoundary(tourDateFrom, false);
    const parsedTourTo = parseDateBoundary(tourDateTo, true);
    if (parsedTourFrom || parsedTourTo) {
      tourConditions.startDate = { ...(tourConditions.startDate || {}) };
      if (parsedTourFrom) tourConditions.startDate.gte = parsedTourFrom;
      if (parsedTourTo) tourConditions.startDate.lte = parsedTourTo;
    }
  }

  const agencyRole = getNormalizedAgencyRole(reqUser);
  if (reqUser?.role === ROLES.VENDOR && agencyRole === 'GUIDE') {
    tourConditions.guideId = reqUser.id;
  }

  if (Object.keys(tourConditions).length > 0) {
    where.tour = { ...tourConditions, deletedAt: null };
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    andConditions.push({
      OR: [
        { id: { contains: q, mode: 'insensitive' } },
        { passengerName: { contains: q, mode: 'insensitive' } },
        { passengerSurname: { contains: q, mode: 'insensitive' } },
        { contactNumber: { contains: q, mode: 'insensitive' } },
        { contactEmail: { contains: q, mode: 'insensitive' } },
        { busSeatNumber: { contains: q, mode: 'insensitive' } },
        { passengersData: { contains: q, mode: 'insensitive' } },
        { tour: { title: { contains: q, mode: 'insensitive' } } },
      ],
    });
  }

  if (andConditions.length > 0) {
    where.AND = andConditions;
  }

  return where;
}

async function resolveBookingFromQrToken(qrToken, bookingId = null, tourId = null, companyId = null) {
  const rawInput = String(qrToken || bookingId || '').trim();
  const explicitBookingId = bookingId ? String(bookingId).trim() : null;

  if (!rawInput) {
    throw ApiError.badRequest('QR token və ya bilet nömrəsi təqdim edilməlidir.');
  }

  let extractedToken = rawInput;
  let extractedBookingId = explicitBookingId;

  if (/^https?:\/\//i.test(rawInput) || rawInput.includes('/vouchers/')) {
    try {
      const parsedUrl = rawInput.startsWith('http')
        ? new URL(rawInput)
        : new URL(rawInput, 'http://localhost');
      const queryBookingId = parsedUrl.searchParams.get('bookingId');
      if (queryBookingId && !extractedBookingId) {
        extractedBookingId = queryBookingId.trim();
      }
      const voucherMatch = parsedUrl.pathname.match(/\/vouchers\/([^/]+)\/verify/i);
      if (voucherMatch && voucherMatch[1]) {
        extractedToken = decodeURIComponent(voucherMatch[1]).trim();
      }
    } catch {
      // Fallback to raw input matching
    }
  }

  let verifiedBookingId = null;
  if (extractedToken && extractedToken.includes('.')) {
    try {
      const verified = voucherService.verifySignedToken(extractedToken, extractedBookingId || null);
      if (verified?.bookingId) {
        verifiedBookingId = verified.bookingId;
      }
    } catch (err) {
      if (/^https?:\/\//i.test(rawInput) || rawInput.includes('/vouchers/')) {
        throw err;
      }
    }
  }

  const orConditions = [];
  if (verifiedBookingId) {
    orConditions.push({ id: verifiedBookingId });
  }
  if (extractedBookingId) {
    orConditions.push({ id: extractedBookingId });
  }
  if (extractedToken) {
    orConditions.push({ qrToken: extractedToken });
    orConditions.push({ id: extractedToken });
  }

  const booking = await prisma.booking.findFirst({
    where: {
      OR: orConditions,
      deletedAt: null,
    },
    include: { tour: true },
  });

  if (!booking) {
    throw ApiError.notFound('Bilet tapılmadı və ya etibarsızdır.');
  }

  if (companyId && booking.companyId !== companyId) {
    throw ApiError.forbidden('Bu bilet sizin şirkətinizə aid deyil.');
  }

  return booking;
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

  const bookingCheckedAt = b?.checkedInAt
    ? (b.checkedInAt instanceof Date ? b.checkedInAt.toISOString() : b.checkedInAt)
    : null;

  return passList.map((p, idx) => {
    const finVal = p?.finCode || p?.idNumber || b?.passengerPassport || '';
    const isChecked = p?.isCheckedIn !== undefined ? Boolean(p.isCheckedIn) : Boolean(b?.isCheckedIn);

    return {
      seatNumber: p?.seatNumber !== undefined && p?.seatNumber !== null ? Number(p.seatNumber) : idx + 1,
      fullName: p?.fullName || [b?.passengerName, b?.passengerSurname].filter(Boolean).join(' ').trim() || `Sərnişin ${idx + 1}`,
      phone: p?.phone || b?.contactNumber || '',
      finCode: finVal,
      idNumber: p?.idNumber || finVal,
      passportNumber: p?.passportNumber || '',
      passportUrl: p?.passportUrl || '',
      birthDate: p?.birthDate || '',
      gender: p?.gender || '',
      emergencyPhone: p?.emergencyPhone || '',
      notes: p?.notes || '',
      isCheckedIn: isChecked,
      checkedInAt: isChecked ? (p?.checkedInAt || bookingCheckedAt) : null,
      checkedInBy: isChecked ? (p?.checkedInBy || b?.checkedInBy || null) : null,
    };
  });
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
      ...(b.tour ? { tour: formatBookingTourExtras(b.tour) } : {}),
      ...buildBookingPackageSnapshot(b),
      bookingCode: b.id,
      bookingNumber: b.id,
      totalAmount,
      totalPrice: totalAmount,
      paidAmount,
      remainingAmount,
      hasRemainingDebt: remainingAmount > 0 && b.paymentStatus !== 'PAID',
      balancePaymentUrl: buildBalancePaymentUrl(b.id, b.balanceToken),
      guideId: b.tour?.guideId || null,
      guideName: b.tour?.guide?.name || '',
      guidePhone: b.tour?.guide?.phoneNumber || '',
      passengers,
      documents: safeJsonArray(b.documents),
      documentItems: buildBookingDocumentItems(b.id, b.documents),
      user: emailKey ? userMap.get(emailKey) || null : null,
      transactions: serializeTransactions(b.transactions),
    };
  });
}

class BookingsService {
  async getAll(filters = {}, companyId = null, reqUser = null) {
    const where = buildBookingSearchWhere({ companyId, query: filters, reqUser });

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
            busCapacity: true,
            transportType: true,
            driverName: true,
            driverPhone: true,
            guideId: true,
            destinationCountry: true,
            additionalCountries: true,
            hotelName: true,
            hotelCategory: true,
            hotelOptions: true,
            intercityTransfers: true,
            flightIncluded: true,
            flightDetails: true,
            guide: {
              select: { id: true, name: true, phoneNumber: true }
            }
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

    const attached = await attachUsersToBookings(bookings);
    return attached.map((item) => sanitizeBookingForRole(item, reqUser));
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
        transactions: {
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!booking) return null;

    if (typeof optionsOrCompanyId === 'string') {
      if (booking.companyId !== optionsOrCompanyId) {
        throw ApiError.forbidden('Bu rezervasiyaya baxmaq üçün icazəniz yoxdur.');
      }
      return {
        ...booking,
        ...(booking.tour ? { tour: formatBookingTourExtras(booking.tour) } : {}),
        ...buildBookingPackageSnapshot(booking),
      };
    }

    const totalAmount = Number(booking.totalAmount || 0);
    const paidAmount = Number(booking.paidAmount || 0);
    const remainingAmount = Number(
      booking.remainingAmount !== null && booking.remainingAmount !== undefined
        ? booking.remainingAmount
        : Math.max(0, totalAmount - paidAmount)
    );

    const enriched = {
      ...booking,
      ...(booking.tour ? { tour: formatBookingTourExtras(booking.tour) } : {}),
      ...buildBookingPackageSnapshot(booking),
      bookingCode: booking.id,
      bookingNumber: booking.id,
      totalAmount,
      totalPrice: totalAmount,
      paidAmount,
      remainingAmount,
      hasRemainingDebt: remainingAmount > 0 && booking.paymentStatus !== 'PAID',
      balancePaymentUrl: buildBalancePaymentUrl(booking.id, booking.balanceToken),
      guideId: booking.tour?.guideId || null,
      guideName: booking.tour?.guide?.name || '',
      guidePhone: booking.tour?.guide?.phoneNumber || '',
      passengers: parseBookingPassengers(booking),
      documents: safeJsonArray(booking.documents),
      documentItems: buildBookingDocumentItems(booking.id, booking.documents),
      transactions: serializeTransactions(booking.transactions),
    };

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

      if (user?.role === ROLES.VENDOR && !isOwner) {
        assertGuideTourAccess(booking.tour, user);
      }

      if (!isSuperAdmin && !isCompanyStaff) {
        const sanitizeCompany = (c) => {
          if (!c) return c;
          const { iban, voen, availableBalance, ...safe } = c;
          return safe;
        };
        enriched.company = sanitizeCompany(enriched.company);
        if (enriched.tour?.company) {
          enriched.tour.company = sanitizeCompany(enriched.tour.company);
        }
        if (!user) {
          delete enriched.balanceToken;
          enriched.documents = [];
          enriched.documentItems = [];
        }
      }

      if (user?.role === ROLES.VENDOR && !isOwner) {
        return sanitizeBookingForRole(enriched, user);
      }
    }

    return enriched;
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
    const requestedPackageId = typeof data.packageId === 'string'
      ? (data.packageId.trim() || null)
      : (data.packageId || null);
    const requestedHotelId = typeof data.hotelId === 'string'
      ? (data.hotelId.trim() || null)
      : (data.hotelId || null);
    const pricing = await pricingEngine.calculateFinalPrice({
      tourId: data.tourId,
      seats: requestedSeats,
      loyaltyPoints: customer?.loyaltyPoints || 0,
      promoCode: null,
      targetCurrency: 'AZN',
      packageId: requestedPackageId,
      hotelId: requestedHotelId,
      requirePackage: (tour.pricingMode || 'SINGLE') === 'PACKAGES'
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
        where: { tourId: data.tourId, status: { in: OCCUPYING_BOOKING_STATUSES }, deletedAt: null },
        select: {
          id: true,
          seats: true,
          busSeatNumber: true,
          status: true,
          paymentStatus: true,
          paidAmount: true,
          contactEmail: true,
          qrToken: true
        }
      });

      const liveTour = tx.tour
        ? await tx.tour.findUnique({
            where: { id: data.tourId },
            select: {
              type: true,
              transportType: true,
              busCapacity: true,
              maxParticipants: true,
              vendorHoldSeats: true
            }
          })
        : null;

      const tourType = liveTour?.type || tour.type;
      const spec = resolveVehicleSpec(
        liveTour?.transportType ?? tour.transportType,
        liveTour?.busCapacity ?? tour.busCapacity
      );
      const physicalBusCapacity =
        liveTour?.busCapacity ||
        tour.busCapacity ||
        liveTour?.maxParticipants ||
        tour.maxParticipants ||
        (tourType === 'DOMESTIC' ? spec.defaultCapacity : 30);

      const normalizedEmail = String(data.contactEmail || reqUser?.email || '').trim().toLowerCase();
      const rawSeatTokens = busSeatNumber
        ? busSeatNumber.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      let requestedSeatNums = [];
      let normalizedBusSeatNumber = busSeatNumber;

      if (tourType === 'DOMESTIC' && rawSeatTokens.length > 0) {
        if (rawSeatTokens.length !== requestedSeats) {
          throw ApiError.badRequest(
            `Seçilmiş oturacaqların sayı (${rawSeatTokens.length}) sifariş edilən yer sayı (${requestedSeats}) ilə uyğun gəlmir.`
          );
        }

        const seenRequested = new Set();
        for (const token of rawSeatTokens) {
          const seatNum = Number(token);
          if (!Number.isInteger(seatNum) || seatNum < 1 || seatNum > physicalBusCapacity) {
            throw ApiError.badRequest(
              `Etibarsız oturacaq nömrəsi (#${token}). Oturacaq 1 ilə ${physicalBusCapacity} arasında tam ədəd olmalıdır.`
            );
          }
          if (seenRequested.has(seatNum)) {
            throw ApiError.badRequest(`Təkrarlanan oturacaq nömrəsi (#${seatNum}) seçilə bilməz.`);
          }
          seenRequested.add(seatNum);
          requestedSeatNums.push(seatNum);
        }
        normalizedBusSeatNumber = requestedSeatNums.join(',');
      }

      let reusablePendingBooking = null;
      if (normalizedEmail) {
        reusablePendingBooking = activeBookings.find((b) => {
          if (b.status !== 'PENDING' || b.paymentStatus !== 'PENDING' || Number(b.paidAmount) !== 0) {
            return false;
          }
          if (String(b.contactEmail || '').trim().toLowerCase() !== normalizedEmail) {
            return false;
          }
          if (requestedSeatNums.length > 0 && b.busSeatNumber) {
            const bSeats = b.busSeatNumber
              .split(',')
              .map((x) => parseInt(x.trim(), 10))
              .filter((n) => Number.isInteger(n) && n > 0);
            return requestedSeatNums.some((s) => bSeats.includes(s));
          }
          return rawSeatTokens.length === 0 && !b.busSeatNumber;
        }) || null;
      }

      const otherActiveBookings = reusablePendingBooking
        ? activeBookings.filter((b) => b.id !== reusablePendingBooking.id)
        : activeBookings;

      const validVendorHolds = parseVendorHoldSeats(liveTour?.vendorHoldSeats ?? tour.vendorHoldSeats).filter(
        (h) => h.seatNumber >= 1 && h.seatNumber <= physicalBusCapacity
      );
      const vendorHoldMap = new Map(validVendorHolds.map((h) => [h.seatNumber, h]));

      const rawMaxParticipants = liveTour?.maxParticipants ?? tour.maxParticipants;
      const computedSellable = tourType === 'DOMESTIC'
        ? Math.max(0, physicalBusCapacity - vendorHoldMap.size)
        : rawMaxParticipants;
      const effectiveMaxParticipants = tourType === 'DOMESTIC' && Number.isFinite(Number(rawMaxParticipants))
        ? Math.min(Number(rawMaxParticipants), computedSellable)
        : rawMaxParticipants;

      const currentSoldSeats = otherActiveBookings.reduce((sum, b) => sum + b.seats, 0);

      if (currentSoldSeats + requestedSeats > effectiveMaxParticipants) {
        const available = Math.max(0, effectiveMaxParticipants - currentSoldSeats);
        throw ApiError.badRequest(`Kifayət qədər boş yer yoxdur (Paralel sifariş). Qalan yer sayı: ${available}`);
      }

      if (tourType === 'DOMESTIC' && requestedSeatNums.length > 0) {
        const takenSeats = new Set();
        for (const b of otherActiveBookings) {
          if (b.busSeatNumber) {
            for (const rawS of b.busSeatNumber.split(',')) {
              const parsed = parseInt(rawS.trim(), 10);
              if (Number.isInteger(parsed) && parsed > 0) {
                takenSeats.add(parsed);
              }
            }
          }
        }

        const nowMs = Date.now();
        for (const seatNum of requestedSeatNums) {
          if (vendorHoldMap.has(seatNum)) {
            const hold = vendorHoldMap.get(seatNum);
            throw ApiError.conflict(
              `Seçilmiş oturacaq (#${seatNum}) xidməti yer kimi bloklanıb (${hold.reason || 'Xidməti Yer'}).`
            );
          }

          if (takenSeats.has(seatNum)) {
            throw ApiError.conflict(`Seçilmiş oturacaq (#${seatNum}) artıq başqa sifarişdə bron edilib.`);
          }

          const lock = seatService?.seatLocks?.get(`${data.tourId}:${seatNum}`);
          if (
            lock &&
            !lock.isVendorHold &&
            lock.expiresAt > nowMs &&
            lock.userId &&
            reqUser?.id &&
            lock.userId !== reqUser.id
          ) {
            throw ApiError.conflict(
              `Seçilmiş oturacaq (#${seatNum}) hazırda başqa istifadəçi tərəfindən müvəqqəti kilidlənib.`
            );
          }
        }
      }

      const qrToken = reusablePendingBooking?.qrToken || `QR-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;

      const bookingPayload = {
        tourId: data.tourId,
        companyId: targetCompanyId,
        passengerName: data.passengerName,
        passengerSurname: data.passengerSurname,
        passengerPassport,
        contactNumber: data.contactNumber,
        contactEmail: data.contactEmail,
        seats: requestedSeats,
        busSeatNumber: normalizedBusSeatNumber,
        status: isPendingPayment ? 'PENDING' : 'CONFIRMED',
        paymentStatus,
        paymentType: isDeposit ? 'DEPOSIT' : 'FULL',
        paidAmount,
        remainingAmount,
        totalAmount,
        depositDueDate,
        depositPaidAt: isDeposit && paidAmount > 0 ? new Date() : null,
        balanceToken,
        qrToken,
        installmentMonths: parseInt(data.installmentMonths, 10) || 1,
        installmentCardType: data.installmentCardType || null,
        promoCode: validatedCampaign ? validatedCampaign.promoCode : null,
        packageId: pricing.packageId || null,
        packageName: pricing.packageName || null,
        packageUnitPrice: pricing.packagePrice !== undefined && pricing.packagePrice !== null && pricing.packageId && Number.isFinite(Number(pricing.packagePrice)) ? Number(pricing.packagePrice) : null,
        packageInclusions: (pricing.packageId || (Array.isArray(pricing.packageInclusions) && pricing.packageInclusions.length > 0)) && Array.isArray(pricing.packageInclusions) ? JSON.stringify(pricing.packageInclusions) : null,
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

        // Müştəri ödənişi dərhal agentliyin əsas mövcud balansına əlavə olunur
        await tx.company.update({
          where: { id: targetCompanyId },
          data: { availableBalance: { increment: netAmount } }
        });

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

      if (!isPendingPayment && validatedCampaign) {
        await campaignsService.recordPromoUsageInTx(tx, {
          promoCode: validatedCampaign.promoCode,
          userId: usageUserId
        });
      }

      return newBooking;
    });

    cacheService.clear();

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
      ['OWNER', 'MANAGER'].includes(String(reqUser.agencyRole || '').trim().toUpperCase());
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
          remainingAmount: 0,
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

        // Yeni ödənişlər birbaşa availableBalance-a düşdüyü üçün əvvəlcə varsa köhnə pendingBalance, sonra əsas balansdan çıxılır
        const pendingDecrement = currentPending > 0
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

      if (booking.status === 'CONFIRMED' && booking.promoCode) {
        await campaignsService.revertPromoUsageInTx(tx, { promoCode: booking.promoCode });
      }

      return updated;
    });

    cacheService.clear();

    if (booking.tour?.type === 'DOMESTIC' && booking.busSeatNumber) {
      const seatsArray = String(booking.busSeatNumber)
        .split(',')
        .map((s) => parseInt(s.trim(), 10))
        .filter((n) => Number.isInteger(n) && n > 0);
      if (seatsArray.length > 0) {
        if (seatService?.seatLocks) {
          for (const sNum of seatsArray) {
            seatService.seatLocks.delete(`${booking.tourId}:${sNum}`);
          }
        }
        notificationsService.broadcastSeatReleased(booking.tourId, seatsArray);
      }
    }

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

  async exportBookingsToExcel(filters = {}, companyId = null, reqUser = null) {
    const bookings = companyId
      ? await this.getVendorBookings(companyId, filters, reqUser)
      : await this.getAll(filters, companyId, reqUser);

    const columns = [
      { header: 'Bilet ID', key: 'id', width: 15 },
      { header: 'Müştəri Ad Soyad', key: 'passengerName', width: 25 },
      { header: 'Telefon', key: 'contactNumber', width: 15 },
      { header: 'Email', key: 'contactEmail', width: 25 },
      { header: 'Turun Adı', key: 'tourTitle', width: 25 },
      { header: 'Paket', key: 'packageName', width: 18 },
      { header: 'Tur ID', key: 'tourId', width: 15 },
      { header: 'Tarix', key: 'bookingDate', width: 15 },
      { header: 'Status', key: 'status', width: 15 },
      { header: 'Ödəniş Statusu', key: 'paymentStatus', width: 15 },
      { header: 'Yer Sayı', key: 'seats', width: 10 },
      { header: 'Ödənilən (AZN)', key: 'paidAmount', width: 15 },
      { header: 'Qalıq (AZN)', key: 'remainingAmount', width: 15 },
      { header: 'Platforma Kanalı', key: 'bookingChannel', width: 15 }
    ];

    const formattedData = bookings.map((b) => {
      const rawDate = b.bookingDate || b.createdAt;
      const formattedDate = rawDate ? new Date(rawDate).toISOString().split('T')[0] : '';
      return {
        id: b.id,
        passengerName: `${b.passengerName || ''} ${b.passengerSurname || ''}`.trim(),
        contactNumber: b.contactNumber,
        contactEmail: b.contactEmail,
        tourTitle: b.tour?.title || b.tourTitle || 'N/A',
        packageName: b.packageName || '—',
        tourId: b.tourId,
        bookingDate: formattedDate,
        status: b.status,
        paymentStatus: b.paymentStatus,
        seats: b.seats,
        paidAmount: b.paidAmount,
        remainingAmount: b.remainingAmount,
        bookingChannel: b.bookingChannel
      };
    });

    return generateExcel(formattedData, columns, 'Rezervasiyalar');
  }

  // --- VENDOR SPECIFIC METHODS ---

  _formatVendorBookingTour(tour) {
    if (!tour) return null;
    const {
      busCapacity,
      sellableCapacity,
      vendorHoldCount,
      spec,
      vehicleLabel
    } = resolveTourCapacity(tour);
    const { vendorHoldSeats: _rawVendorHoldSeats, ...tourBase } = tour;
    const isForeign = tour.type === 'FOREIGN';
    return {
      ...tourBase,
      additionalCountries: parseAdditionalCountries(tour.additionalCountries, tour.destinationCountry || ''),
      flightDetails: parseFlightDetails(tour.flightDetails),
      hotelOptions: isForeign ? parseHotelOptions(tour.hotelOptions) : [],
      intercityTransfers: isForeign ? parseIntercityTransfers(tour.intercityTransfers) : [],
      busCapacity,
      sellableCapacity,
      maxParticipants: sellableCapacity,
      vendorHoldCount,
      vehicleLabel,
      transportType: spec.code
    };
  }

  async getVendorBookings(companyId, query = {}, reqUser = null) {
    const where = buildBookingSearchWhere({ companyId, query, reqUser });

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
            busCapacity: true,
            maxParticipants: true,
            vendorHoldSeats: true,
            transportType: true,
            driverName: true,
            driverPhone: true,
            guideId: true,
            destinationCountry: true,
            additionalCountries: true,
            hotelName: true,
            hotelCategory: true,
            hotelOptions: true,
            intercityTransfers: true,
            flightIncluded: true,
            flightDetails: true,
            guide: {
              select: { id: true, name: true, phoneNumber: true }
            }
          }
        },
        transactions: {
          orderBy: { createdAt: 'desc' }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    return bookings.map((b) => {
      const passList = parseBookingPassengers(b);
      const formattedTour = this._formatVendorBookingTour(b.tour);
      const totalAmount = Number(b.totalAmount || 0);
      const paidAmount = Number(b.paidAmount || 0);
      const remainingAmount = Number(
        b.remainingAmount !== null && b.remainingAmount !== undefined
          ? b.remainingAmount
          : Math.max(0, totalAmount - paidAmount)
      );

      const mapped = {
        id: b.id,
        bookingNumber: b.id,
        ...buildBookingPackageSnapshot(b),
        userId: b.contactEmail,
        passengerName: b.passengerName,
        passengerSurname: b.passengerSurname,
        passengerPassport: b.passengerPassport || '',
        contactNumber: b.contactNumber,
        contactEmail: b.contactEmail,
        tourId: b.tourId,
        tour: formattedTour,
        tourTitle: formattedTour ? formattedTour.title : 'Tur',
        tourType: formattedTour?.type || 'DOMESTIC',
        tourStartDate: formattedTour?.startDate,
        tourEndDate: formattedTour?.endDate,
        meetingPointAddress: formattedTour?.meetingPointAddress || '',
        busPlateNumber: formattedTour?.busPlateNumber || '',
        busCapacity: formattedTour?.busCapacity || null,
        sellableCapacity: formattedTour?.sellableCapacity ?? null,
        vendorHoldCount: formattedTour?.vendorHoldCount ?? 0,
        vehicleLabel: formattedTour?.vehicleLabel || null,
        transportType: formattedTour?.transportType || null,
        driverName: formattedTour?.driverName || '',
        driverPhone: formattedTour?.driverPhone || '',
        guideId: formattedTour?.guideId || null,
        guideName: formattedTour?.guide?.name || '',
        guidePhone: formattedTour?.guide?.phoneNumber || '',
        companyId: b.companyId,
        seats: b.seats || 1,
        busSeatNumber: b.busSeatNumber,
        totalAmount,
        totalPrice: totalAmount,
        paidAmount,
        remainingAmount,
        hasRemainingDebt: remainingAmount > 0 && b.paymentStatus !== 'PAID',
        isFinancialMasked: false,
        paymentType: b.paymentType || 'FULL',
        depositDueDate: b.depositDueDate ? b.depositDueDate.toISOString() : null,
        depositPaidAt: b.depositPaidAt ? b.depositPaidAt.toISOString() : null,
        balancePaidAt: b.balancePaidAt ? b.balancePaidAt.toISOString() : null,
        balanceToken: b.balanceToken,
        balancePaymentUrl: buildBalancePaymentUrl(b.id, b.balanceToken),
        installmentMonths: b.installmentMonths || 1,
        installmentCardType: b.installmentCardType,
        currency: 'AZN',
        status: b.status,
        paymentMethod: b.installmentCardType || 'BIRBANK',
        paymentStatus: b.paymentStatus,
        bookingChannel: b.bookingChannel || 'PLATFORM',
        documents: safeJsonArray(b.documents),
        documentItems: buildBookingDocumentItems(b.id, b.documents),
        transactions: serializeTransactions(b.transactions),
        passengers: passList,
        isCheckedIn: b.isCheckedIn,
        checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
        checkedInBy: b.checkedInBy,
        qrToken: b.qrToken || b.id,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString()
      };

      return sanitizeBookingForRole(mapped, reqUser);
    });
  }

  async getVendorStats(companyId, reqUser = null) {
    const agencyRole = getNormalizedAgencyRole(reqUser);
    const isGuideCaller = reqUser?.role === ROLES.VENDOR && agencyRole === 'GUIDE';

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const next7DaysEnd = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000 + (24 * 60 * 60 * 1000 - 1));

    const tourScope = isGuideCaller ? { tour: { guideId: reqUser.id, deletedAt: null } } : {};

    const [activeBookings, last7DaysBookings, debtorBookings, upcomingTours] = await Promise.all([
      prisma.booking.findMany({
        where: {
          companyId,
          status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
          deletedAt: null,
          ...tourScope,
        },
        select: {
          id: true,
          status: true,
          seats: true,
          totalAmount: true,
          isCheckedIn: true,
          passengersData: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          companyId,
          deletedAt: null,
          createdAt: { gte: sevenDaysAgo },
          status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
          ...tourScope,
        },
        select: {
          id: true,
          paidAmount: true,
          totalAmount: true,
        },
      }),
      prisma.booking.findMany({
        where: {
          companyId,
          deletedAt: null,
          status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
          remainingAmount: { gt: 0 },
          ...tourScope,
        },
        select: {
          id: true,
          remainingAmount: true,
        },
      }),
      prisma.tour.findMany({
        where: {
          companyId,
          deletedAt: null,
          status: 'Active',
          startDate: { gte: startOfToday, lte: next7DaysEnd },
          ...(isGuideCaller ? { guideId: reqUser.id } : {}),
        },
        select: {
          id: true,
          bookings: {
            where: {
              deletedAt: null,
              status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
            },
            select: {
              seats: true,
              passengersData: true,
            },
          },
        },
      }),
    ]);

    const totalBookings = activeBookings.length;
    let totalPassengers = 0;
    let checkedInCount = 0;
    let totalRevenue = 0;

    for (const b of activeBookings) {
      totalRevenue += Number(b.totalAmount || 0);
      const passList = safeJsonArray(b.passengersData);
      if (passList.length > 0) {
        totalPassengers += passList.length;
        checkedInCount += passList.filter((p) => p.isCheckedIn).length;
      } else {
        totalPassengers += b.seats || 1;
        if (b.isCheckedIn) {
          checkedInCount += b.seats || 1;
        }
      }
    }

    const checkedInRate = totalPassengers > 0 ? Math.round((checkedInCount / totalPassengers) * 100) : 0;

    const last7DaysCount = last7DaysBookings.length;
    const last7DaysAmount = Math.round(
      last7DaysBookings.reduce((sum, b) => sum + Number(b.paidAmount || 0), 0) * 100
    ) / 100;

    const debtorBookingsCount = debtorBookings.length;
    const totalRemainingDebt = Math.round(
      debtorBookings.reduce((sum, b) => sum + Number(b.remainingAmount || 0), 0) * 100
    ) / 100;

    const upcoming7DaysToursCount = upcomingTours.length;
    let upcoming7DaysPassengersCount = 0;
    for (const t of upcomingTours) {
      for (const b of t.bookings || []) {
        const passList = safeJsonArray(b.passengersData);
        upcoming7DaysPassengersCount += passList.length > 0 ? passList.length : (b.seats || 1);
      }
    }

    return {
      totalBookings,
      totalPassengers,
      checkedInCount,
      checkedInRate,
      totalRevenue: isGuideCaller ? 0 : Math.round(totalRevenue * 100) / 100,
      last7DaysCount,
      last7DaysAmount: isGuideCaller ? 0 : last7DaysAmount,
      totalRemainingDebt,
      debtorBookingsCount,
      upcoming7DaysToursCount,
      upcoming7DaysPassengersCount,
    };
  }

  async getVendorBookingById(id, companyId, reqUser = null) {
    const b = await prisma.booking.findFirst({
      where: { id, companyId, deletedAt: null },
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
            busCapacity: true,
            maxParticipants: true,
            vendorHoldSeats: true,
            transportType: true,
            driverName: true,
            driverPhone: true,
            departureNotes: true,
            guideId: true,
            destinationCountry: true,
            additionalCountries: true,
            hotelName: true,
            hotelCategory: true,
            hotelOptions: true,
            intercityTransfers: true,
            flightIncluded: true,
            flightDetails: true,
            guide: {
              select: { id: true, name: true, phoneNumber: true }
            }
          }
        },
        company: { select: { id: true, name: true, phoneNumber: true, email: true } },
        transactions: { orderBy: { createdAt: 'desc' } }
      }
    });

    if (!b) return null;

    assertGuideTourAccess(b.tour, reqUser);

    const passList = parseBookingPassengers(b);
    const formattedTour = this._formatVendorBookingTour(b.tour);

    const totalAmount = Number(b.totalAmount || 0);
    const paidAmount = Number(b.paidAmount || 0);
    const remainingAmount = Number(
      b.remainingAmount !== null && b.remainingAmount !== undefined
        ? b.remainingAmount
        : Math.max(0, totalAmount - paidAmount)
    );

    const agencyRole = getNormalizedAgencyRole(reqUser);
    const canViewChat =
      !reqUser ||
      reqUser.role === ROLES.SUPERADMIN ||
      (reqUser.role === ROLES.VENDOR && ['OWNER', 'MANAGER'].includes(agencyRole));

    let chatConversationId = null;
    const cleanEmail = b.contactEmail ? String(b.contactEmail).trim() : '';
    if (canViewChat && cleanEmail) {
      const emailCandidates = [...new Set([cleanEmail, cleanEmail.toLowerCase()])];
      const matchedUser = await prisma.user.findFirst({
        where: { email: { in: emailCandidates }, deletedAt: null },
        select: { id: true }
      });

      if (matchedUser) {
        const conversations = await prisma.conversation.findMany({
          where: {
            companyId: b.companyId,
            userId: matchedUser.id,
            deletedByVendorAt: null,
            OR: [
              { threadScope: 'DIRECT' },
              { contextBookingId: b.id }
            ]
          },
          orderBy: { lastMessageAt: 'desc' },
          select: { id: true, threadScope: true, contextBookingId: true }
        });

        const preferred =
          conversations.find((c) => c.contextBookingId === b.id) ||
          conversations.find((c) => c.threadScope === 'DIRECT') ||
          conversations[0] ||
          null;
        chatConversationId = preferred?.id || null;
      }
    }

    const boardingWarningInfo = buildBoardingWarnings(b);

    const payload = {
      id: b.id,
      bookingNumber: b.id,
      ...buildBookingPackageSnapshot(b),
      userId: b.contactEmail,
      passengerName: b.passengerName,
      passengerSurname: b.passengerSurname,
      passengerPassport: b.passengerPassport || '',
      contactNumber: b.contactNumber,
      contactEmail: b.contactEmail,
      tourId: b.tourId,
      tour: formattedTour,
      tourTitle: formattedTour ? formattedTour.title : 'Tur',
      tourType: formattedTour?.type || 'DOMESTIC',
      tourStartDate: formattedTour?.startDate,
      tourEndDate: formattedTour?.endDate,
      meetingPointAddress: formattedTour?.meetingPointAddress || '',
      busPlateNumber: formattedTour?.busPlateNumber || '',
      busCapacity: formattedTour?.busCapacity || null,
      sellableCapacity: formattedTour?.sellableCapacity ?? null,
      vendorHoldCount: formattedTour?.vendorHoldCount ?? 0,
      vehicleLabel: formattedTour?.vehicleLabel || null,
      transportType: formattedTour?.transportType || null,
      driverName: formattedTour?.driverName || '',
      driverPhone: formattedTour?.driverPhone || '',
      guideId: formattedTour?.guideId || null,
      guideName: formattedTour?.guide?.name || '',
      guidePhone: formattedTour?.guide?.phoneNumber || '',
      departureNotes: formattedTour?.departureNotes || '',
      companyId: b.companyId,
      companyName: b.company?.name,
      companyPhone: b.company?.phoneNumber || '',
      seats: b.seats || 1,
      busSeatNumber: b.busSeatNumber,
      totalAmount,
      totalPrice: totalAmount,
      paidAmount,
      remainingAmount,
      hasRemainingDebt: boardingWarningInfo.hasRemainingDebt,
      isNotTodayTour: boardingWarningInfo.isNotTodayTour,
      boardingWarnings: boardingWarningInfo.warnings,
      isFinancialMasked: false,
      paymentType: b.paymentType || 'FULL',
      depositDueDate: b.depositDueDate ? b.depositDueDate.toISOString() : null,
      depositPaidAt: b.depositPaidAt ? b.depositPaidAt.toISOString() : null,
      balancePaidAt: b.balancePaidAt ? b.balancePaidAt.toISOString() : null,
      balanceToken: b.balanceToken,
      balancePaymentUrl: buildBalancePaymentUrl(b.id, b.balanceToken),
      installmentMonths: b.installmentMonths || 1,
      installmentCardType: b.installmentCardType,
      currency: 'AZN',
      status: b.status,
      paymentMethod: b.installmentCardType || 'BIRBANK',
      paymentStatus: b.paymentStatus,
      bookingChannel: b.bookingChannel || 'PLATFORM',
      documents: safeJsonArray(b.documents),
      documentItems: buildBookingDocumentItems(b.id, b.documents),
      chatConversationId,
      cancelPreview: computeBookingCancelPreview(b),
      transactions: serializeTransactions(b.transactions),
      passengers: passList,
      isCheckedIn: b.isCheckedIn,
      checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
      checkedInBy: b.checkedInBy,
      qrToken: b.qrToken || b.id,
      createdAt: b.createdAt.toISOString(),
      updatedAt: b.updatedAt.toISOString()
    };

    return sanitizeBookingForRole(payload, reqUser);
  }

  async getVendorBookingCancelPreview(id, companyId, reqUser = null) {
    if (reqUser?.role === ROLES.VENDOR) {
      const agencyRole = getNormalizedAgencyRole(reqUser);
      if (!['OWNER', 'MANAGER'].includes(agencyRole)) {
        throw ApiError.forbidden('Ləğv önizləməsinə baxmaq üçün yalnız Şirkət Sahibi və ya Menecer icazəlidir.');
      }
    }

    const booking = await prisma.booking.findFirst({
      where: { id, ...(companyId ? { companyId } : {}), deletedAt: null },
      include: { tour: true }
    });

    if (!booking) {
      throw ApiError.notFound('Rezervasiya tapılmadı.');
    }

    return computeBookingCancelPreview(booking);
  }

  async getVendorRoster(tourId, companyId, reqUser = null) {
    if (!tourId) {
      throw ApiError.badRequest('Tur seçimi mütləqdir.');
    }
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, companyId, deletedAt: null }
    });
    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı və ya bu şirkətə aid deyil.');
    }

    assertGuideTourAccess(tour, reqUser);

    const isGuideCaller = reqUser?.role === ROLES.VENDOR && getNormalizedAgencyRole(reqUser) === 'GUIDE';

    const bookings = await prisma.booking.findMany({
      where: {
        tourId,
        companyId,
        status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
        deletedAt: null
      },
      orderBy: { createdAt: 'asc' }
    });

    const roster = [];
    for (const b of bookings) {
      const passList = parseBookingPassengers(b);
      const totalAmount = Number(b.totalAmount || 0);
      const paidAmount = Number(b.paidAmount || 0);
      const remainingAmount = Number(
        b.remainingAmount !== null && b.remainingAmount !== undefined
          ? b.remainingAmount
          : Math.max(0, totalAmount - paidAmount)
      );
      const isFullyPaid = b.paymentStatus === 'PAID' || remainingAmount === 0;

      const seatCount = Math.max(1, passList.length || b.seats || 1);
      const perSeatTotal = Math.round((totalAmount / seatCount) * 100) / 100;
      const perSeatPaid = Math.round((paidAmount / seatCount) * 100) / 100;
      const perSeatRemaining = remainingAmount > 0 ? Math.round((remainingAmount / seatCount) * 100) / 100 : 0;

      passList.forEach((p, idx) => {
        const seatNum = p.seatNumber || idx + 1;
        const item = {
          id: `${b.id}-${seatNum}`,
          bookingId: b.id,
          bookingNumber: b.id,
          seatNumber: seatNum,
          fullName: p.fullName,
          phone: p.phone,
          finCode: p.finCode || '',
          idNumber: p.idNumber || p.finCode || '',
          emergencyPhone: p.emergencyPhone || null,
          notes: p.notes || '',
          specialNotes: p.notes || null,
          packageId: b.packageId || null,
          packageName: b.packageName || null,
          status: b.status,
          paymentStatus: b.paymentStatus,
          paymentType: b.paymentType || 'FULL',
          remainingAmount: perSeatRemaining,
          seatsCount: seatCount,
          isFullyPaid,
          hasRemainingDebt: perSeatRemaining > 0 && !isFullyPaid,
          isCheckedIn: Boolean(p.isCheckedIn),
          checkedInAt: p.checkedInAt || null,
          checkedInBy: p.checkedInBy || null
        };

        if (isGuideCaller) {
          item.isFinancialMasked = true;
        } else {
          item.isFinancialMasked = false;
          item.passportNumber = p.passportNumber || '';
          item.passportUrl = p.passportUrl || '';
          item.birthDate = p.birthDate || '';
          item.gender = p.gender || '';
          item.totalAmount = perSeatTotal;
          item.paidAmount = perSeatPaid;
          item.bookingTotalAmount = totalAmount;
        }

        roster.push(item);
      });
    }

    roster.sort((a, b) => a.seatNumber - b.seatNumber);
    return roster;
  }

  async _performSelectiveCheckIn({
    booking,
    tourId = null,
    requireTourId = false,
    seatNumbers = null,
    seatNumber = null,
    actorName,
    reqUser = null,
  }) {
    if (!booking) {
      throw ApiError.notFound('Bilet tapılmadı.');
    }

    let broadcastPayload = null;
    const response = await runInBookingTx(async (tx) => {
      const client = tx?.booking ? tx : prisma;
      const activeBooking = await acquireLockedBooking(tx, booking.id, booking);
      if (!activeBooking) {
        throw ApiError.notFound('Bilet tapılmadı.');
      }

      assertBookingEligibleForBoarding(activeBooking, tourId, reqUser, { requireTourId });

      const warningInfo = buildBoardingWarnings(activeBooking);
      const passengers = parseBookingPassengers(activeBooking);
      const sanitizedPassengers = sanitizePassengersForRole(passengers, reqUser);

      const allAlreadyCheckedIn = passengers.length > 0 && passengers.every((p) => p.isCheckedIn);
      if (allAlreadyCheckedIn) {
        return {
          success: true,
          verified: true,
          isDuplicate: true,
          alreadyCheckedIn: true,
          requiresSelection: false,
          message: 'Bu bilet üzrə bütün sərnişinlər artıq minik qeydiyyatından keçib!',
          checkedInAt: activeBooking.checkedInAt
            ? (activeBooking.checkedInAt instanceof Date ? activeBooking.checkedInAt.toISOString() : activeBooking.checkedInAt)
            : null,
          checkedInBy: activeBooking.checkedInBy || null,
          bookingNumber: activeBooking.id,
          bookingId: activeBooking.id,
          tourId: activeBooking.tourId,
          tourTitle: activeBooking.tour ? activeBooking.tour.title : 'Tur',
          passengers: sanitizedPassengers,
          passengerNames: sanitizedPassengers.map((p) => p.fullName),
          seatNumbers: sanitizedPassengers.map((p) => p.seatNumber),
          ...warningInfo,
        };
      }

      const { targetSeatSet, matched, hasExplicitSeats } = resolveTargetSeatSet(
        passengers,
        seatNumber,
        seatNumbers
      );

      if (passengers.length > 1 && hasExplicitPassengerNames(activeBooking) && !hasExplicitSeats) {
        return {
          success: true,
          verified: true,
          requiresSelection: true,
          isDuplicate: false,
          alreadyCheckedIn: false,
          message: 'Qrup sifarişi: minən sərnişinləri seçin.',
          bookingNumber: activeBooking.id,
          bookingId: activeBooking.id,
          tourId: activeBooking.tourId,
          tourTitle: activeBooking.tour ? activeBooking.tour.title : 'Tur',
          passengers: sanitizedPassengers,
          passengerNames: sanitizedPassengers.map((p) => p.fullName),
          seatNumbers: sanitizedPassengers.map((p) => p.seatNumber),
          ...warningInfo,
        };
      }

      if (hasExplicitSeats && matched.every((p) => p.isCheckedIn)) {
        return {
          success: true,
          verified: true,
          isDuplicate: true,
          alreadyCheckedIn: true,
          requiresSelection: false,
          message: 'Seçilmiş sərnişin(lər) artıq minik qeydiyyatından keçib!',
          checkedInAt: activeBooking.checkedInAt
            ? (activeBooking.checkedInAt instanceof Date ? activeBooking.checkedInAt.toISOString() : activeBooking.checkedInAt)
            : null,
          checkedInBy: activeBooking.checkedInBy || null,
          bookingNumber: activeBooking.id,
          bookingId: activeBooking.id,
          tourId: activeBooking.tourId,
          tourTitle: activeBooking.tour ? activeBooking.tour.title : 'Tur',
          passengers: sanitizedPassengers,
          passengerNames: matched.map((p) => p.fullName),
          seatNumbers: matched.map((p) => p.seatNumber),
          ...warningInfo,
        };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const newlyCheckedSeats = [];
      const newlyCheckedNames = [];

      const updatedPassList = passengers.map((p) => {
        const seatNum = Number(p.seatNumber);
        if (targetSeatSet.has(seatNum) && !p.isCheckedIn) {
          newlyCheckedSeats.push(seatNum);
          newlyCheckedNames.push(p.fullName);
          return {
            ...p,
            isCheckedIn: true,
            checkedInAt: nowIso,
            checkedInBy: actorName,
          };
        }
        return p;
      });

      const allChecked = updatedPassList.every((p) => p.isCheckedIn);

      await client.booking.update({
        where: { id: activeBooking.id },
        data: {
          isCheckedIn: allChecked,
          checkedInAt: now,
          checkedInBy: actorName,
          passengersData: JSON.stringify(updatedPassList),
        },
      });

      const sanitizedUpdated = sanitizePassengersForRole(updatedPassList, reqUser);
      const checkedCount = updatedPassList.filter((p) => p.isCheckedIn).length;

      broadcastPayload = {
        tourId: activeBooking.tourId,
        bookingId: activeBooking.id,
        seatNumbers: newlyCheckedSeats,
        passengerNames: newlyCheckedNames,
        isCheckedIn: true,
        checkedInAt: nowIso,
        checkedInBy: actorName,
      };

      return {
        success: true,
        verified: true,
        requiresSelection: false,
        isDuplicate: false,
        alreadyCheckedIn: false,
        message: allChecked
          ? 'Sərnişin minik qeydiyyatı təsdiqləndi.'
          : `${newlyCheckedSeats.length} sərnişin mindirildi (${checkedCount}/${updatedPassList.length}).`,
        bookingNumber: activeBooking.id,
        bookingId: activeBooking.id,
        tourId: activeBooking.tourId,
        passengerNames: newlyCheckedNames,
        seatNumbers: newlyCheckedSeats,
        passengers: sanitizedUpdated,
        checkedInAt: nowIso,
        checkedInBy: actorName,
        tourTitle: activeBooking.tour ? activeBooking.tour.title : 'Tur',
        ...warningInfo,
      };
    });

    if (broadcastPayload) {
      notificationsService.broadcastPassengerCheckIn(broadcastPayload);
    }

    return response;
  }

  async checkInTicket(payload, companyId, userId, reqUser = null) {
    const { qrToken, bookingNumber, bookingId, tourId, seatNumbers, seatNumber } = payload || {};
    if (!tourId) {
      throw ApiError.badRequest('Tur seçimi mütləqdir.');
    }

    const booking = await resolveBookingFromQrToken(
      qrToken || bookingNumber || bookingId,
      bookingId || bookingNumber || null,
      tourId,
      companyId
    );

    return this._performSelectiveCheckIn({
      booking,
      tourId,
      requireTourId: true,
      seatNumbers,
      seatNumber,
      actorName: userId || 'VENDOR',
      reqUser,
    });
  }

  async boardPassenger(
    bookingId,
    { seatNumber = null, seatNumbers = null, tourId = null, requireTourId = false } = {},
    companyId = null,
    actorId = null,
    actorName = null,
    reqUser = null
  ) {
    let broadcastPayload = null;
    const response = await runInBookingTx(async (tx) => {
      const client = tx?.booking ? tx : prisma;
      const booking = await acquireLockedBooking(tx, bookingId);
      if (!booking) {
        throw ApiError.notFound('Bilet tapılmadı.');
      }

      if (companyId && booking.companyId !== companyId) {
        throw ApiError.forbidden('Bu bilet sizin şirkətinizə aid deyil.');
      }

      assertBookingEligibleForBoarding(booking, tourId, reqUser, { requireTourId });

      const warningInfo = buildBoardingWarnings(booking);
      const passengers = parseBookingPassengers(booking);
      const { targetSeatSet, matched: targetPassengers } = resolveTargetSeatSet(
        passengers,
        seatNumber,
        seatNumbers
      );

      if (targetPassengers.length > 0 && targetPassengers.every((p) => p.isCheckedIn)) {
        return {
          success: true,
          idempotent: true,
          alreadyCheckedIn: true,
          isDuplicate: true,
          isCheckedIn: true,
          message: 'Bu sərnişin artıq mindirilib.',
          bookingId: booking.id,
          bookingNumber: booking.id,
          tourId: booking.tourId,
          tourTitle: booking.tour ? booking.tour.title : 'Tur',
          seatNumbers: targetPassengers.map((p) => Number(p.seatNumber)),
          passengerNames: targetPassengers.map((p) => p.fullName),
          passengers: sanitizePassengersForRole(passengers, reqUser),
          checkedInAt: booking.checkedInAt
            ? (booking.checkedInAt instanceof Date ? booking.checkedInAt.toISOString() : booking.checkedInAt)
            : null,
          checkedInBy: booking.checkedInBy || null,
          ...warningInfo,
        };
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const effectiveActor = actorName || actorId || 'VENDOR';
      const newlyCheckedSeats = [];
      const newlyCheckedNames = [];

      const updatedPassList = passengers.map((p) => {
        const sNum = Number(p.seatNumber);
        if (targetSeatSet.has(sNum) && !p.isCheckedIn) {
          newlyCheckedSeats.push(sNum);
          newlyCheckedNames.push(p.fullName);
          return {
            ...p,
            isCheckedIn: true,
            checkedInAt: nowIso,
            checkedInBy: effectiveActor,
          };
        }
        return p;
      });

      const allChecked = updatedPassList.every((p) => p.isCheckedIn);

      await client.booking.update({
        where: { id: booking.id },
        data: {
          isCheckedIn: allChecked,
          checkedInAt: now,
          checkedInBy: effectiveActor,
          passengersData: JSON.stringify(updatedPassList),
        },
      });

      broadcastPayload = {
        tourId: booking.tourId,
        bookingId: booking.id,
        seatNumbers: newlyCheckedSeats,
        passengerNames: newlyCheckedNames,
        isCheckedIn: true,
        checkedInAt: nowIso,
        checkedInBy: effectiveActor,
      };

      return {
        success: true,
        idempotent: false,
        alreadyCheckedIn: false,
        isDuplicate: false,
        isCheckedIn: true,
        message: allChecked
          ? 'Sərnişin minik qeydiyyatı təsdiqləndi.'
          : `${newlyCheckedSeats.length} sərnişin mindirildi.`,
        bookingId: booking.id,
        bookingNumber: booking.id,
        tourId: booking.tourId,
        tourTitle: booking.tour ? booking.tour.title : 'Tur',
        seatNumbers: newlyCheckedSeats,
        passengerNames: newlyCheckedNames,
        passengers: sanitizePassengersForRole(updatedPassList, reqUser),
        checkedInAt: nowIso,
        checkedInBy: effectiveActor,
        ...warningInfo,
      };
    });

    if (broadcastPayload) {
      notificationsService.broadcastPassengerCheckIn(broadcastPayload);
    }

    return response;
  }

  async undoBoardPassenger(
    bookingId,
    { seatNumber = null, seatNumbers = null, tourId = null, requireTourId = false } = {},
    companyId = null,
    actorId = null,
    actorName = null,
    reqUser = null
  ) {
    let broadcastPayload = null;
    const response = await runInBookingTx(async (tx) => {
      const client = tx?.booking ? tx : prisma;
      const booking = await acquireLockedBooking(tx, bookingId);
      if (!booking) {
        throw ApiError.notFound('Bilet tapılmadı.');
      }

      if (companyId && booking.companyId !== companyId) {
        throw ApiError.forbidden('Bu bilet sizin şirkətinizə aid deyil.');
      }

      assertGuideTourAccess(booking.tour, reqUser);

      if (requireTourId && !tourId) {
        throw ApiError.badRequest('Tur seçimi mütləqdir.');
      }

      if (tourId && booking.tourId !== tourId) {
        throw ApiError.badRequest(
          `Bu bilet başqa tura aiddir. (Biletin turu: "${booking.tour?.title || booking.tourId}")`
        );
      }

      const bookingStatus = String(booking.status || '').trim().toUpperCase();
      if (['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(bookingStatus)) {
        throw ApiError.badRequest('Ləğv edilmiş, geri qaytarılmış və ya müddəti bitmiş bilet üzrə minik statusu dəyişdirilə bilməz.');
      }

      const warningInfo = buildBoardingWarnings(booking);
      const passengers = parseBookingPassengers(booking);
      const { targetSeatSet, matched: targetPassengers } = resolveTargetSeatSet(
        passengers,
        seatNumber,
        seatNumbers
      );

      if (targetPassengers.length > 0 && targetPassengers.every((p) => !p.isCheckedIn)) {
        return {
          success: true,
          idempotent: true,
          alreadyPending: true,
          isCheckedIn: false,
          message: 'Bu sərnişin artıq gözləmədədir.',
          bookingId: booking.id,
          bookingNumber: booking.id,
          tourId: booking.tourId,
          tourTitle: booking.tour ? booking.tour.title : 'Tur',
          seatNumbers: targetPassengers.map((p) => Number(p.seatNumber)),
          passengerNames: targetPassengers.map((p) => p.fullName),
          passengers: sanitizePassengersForRole(passengers, reqUser),
          checkedInAt: null,
          checkedInBy: null,
          ...warningInfo,
        };
      }

      const undoneSeats = [];
      const undoneNames = [];

      const updatedPassList = passengers.map((p) => {
        const sNum = Number(p.seatNumber);
        if (targetSeatSet.has(sNum) && p.isCheckedIn) {
          undoneSeats.push(sNum);
          undoneNames.push(p.fullName);
          return {
            ...p,
            isCheckedIn: false,
            checkedInAt: null,
            checkedInBy: null,
          };
        }
        return p;
      });

      const allChecked = updatedPassList.every((p) => p.isCheckedIn);
      const anyChecked = updatedPassList.some((p) => p.isCheckedIn);

      await client.booking.update({
        where: { id: booking.id },
        data: {
          isCheckedIn: allChecked,
          checkedInAt: anyChecked ? booking.checkedInAt : null,
          checkedInBy: anyChecked ? booking.checkedInBy : null,
          passengersData: JSON.stringify(updatedPassList),
        },
      });

      broadcastPayload = {
        tourId: booking.tourId,
        bookingId: booking.id,
        seatNumbers: undoneSeats,
        passengerNames: undoneNames,
        isCheckedIn: false,
        checkedInAt: null,
        checkedInBy: actorName || actorId || null,
      };

      return {
        success: true,
        idempotent: false,
        alreadyPending: false,
        isCheckedIn: false,
        message: 'Sərnişin miniyi geri alındı.',
        bookingId: booking.id,
        bookingNumber: booking.id,
        tourId: booking.tourId,
        tourTitle: booking.tour ? booking.tour.title : 'Tur',
        seatNumbers: undoneSeats,
        passengerNames: undoneNames,
        passengers: sanitizePassengersForRole(updatedPassList, reqUser),
        checkedInAt: null,
        checkedInBy: null,
        ...warningInfo,
      };
    });

    if (broadcastPayload) {
      notificationsService.broadcastPassengerCheckIn(broadcastPayload);
    }

    return response;
  }

  async _legacyToggleCheckIn({
    bookingId,
    passengerSeat = null,
    companyId = null,
    actorId = null,
    actorName = null,
    reqUser = null,
    desiredState = undefined,
    tourId = null,
  }) {
    if (desiredState === true) {
      return this.boardPassenger(
        bookingId,
        { seatNumber: passengerSeat, tourId },
        companyId,
        actorId,
        actorName,
        reqUser
      );
    }
    if (desiredState === false) {
      return this.undoBoardPassenger(
        bookingId,
        { seatNumber: passengerSeat, tourId },
        companyId,
        actorId,
        actorName,
        reqUser
      );
    }

    let broadcastPayload = null;
    const response = await runInBookingTx(async (tx) => {
      const client = tx?.booking ? tx : prisma;
      const booking = await acquireLockedBooking(tx, bookingId);
      if (!booking) {
        throw ApiError.notFound('Bilet tapılmadı.');
      }

      if (companyId && booking.companyId !== companyId) {
        throw ApiError.forbidden('Bu bilet sizin şirkətinizə aid deyil.');
      }

      const passList = parseBookingPassengers(booking);
      const seatNum = passengerSeat !== undefined && passengerSeat !== null && passengerSeat !== ''
        ? parseInt(passengerSeat, 10)
        : null;

      let currentChecked = false;
      if (seatNum !== null && !Number.isNaN(seatNum)) {
        const target = passList.find((p) => Number(p.seatNumber) === seatNum);
        if (!target) {
          throw ApiError.badRequest('Seçilmiş oturacaq bu sifarişdə tapılmadı.');
        }
        currentChecked = Boolean(target.isCheckedIn);
      } else {
        currentChecked = passList.length > 0 ? passList.every((p) => p.isCheckedIn) : Boolean(booking.isCheckedIn);
      }

      const newCheckedIn = !currentChecked;

      if (newCheckedIn) {
        assertBookingEligibleForBoarding(booking, tourId, reqUser, { requireTourId: false });
      } else {
        assertGuideTourAccess(booking.tour, reqUser);
        if (tourId && booking.tourId !== tourId) {
          throw ApiError.badRequest(
            `Bu bilet başqa tura aiddir. (Biletin turu: "${booking.tour?.title || booking.tourId}")`
          );
        }
        const bookingStatus = String(booking.status || '').trim().toUpperCase();
        if (['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(bookingStatus)) {
          throw ApiError.badRequest('Ləğv edilmiş, geri qaytarılmış və ya müddəti bitmiş bilet üzrə minik statusu dəyişdirilə bilməz.');
        }
      }

      const warningInfo = buildBoardingWarnings(booking);
      const now = new Date();
      const nowIso = now.toISOString();
      const effectiveActor = actorName || actorId || 'VENDOR';

      let updatedPassList;
      if (seatNum !== null && !Number.isNaN(seatNum)) {
        updatedPassList = passList.map((p) =>
          Number(p.seatNumber) === seatNum
            ? {
                ...p,
                isCheckedIn: newCheckedIn,
                checkedInAt: newCheckedIn ? nowIso : null,
                checkedInBy: newCheckedIn ? effectiveActor : null,
              }
            : p
        );
      } else {
        updatedPassList = passList.map((p) => ({
          ...p,
          isCheckedIn: newCheckedIn,
          checkedInAt: newCheckedIn ? nowIso : null,
          checkedInBy: newCheckedIn ? effectiveActor : null,
        }));
      }

      const allChecked = updatedPassList.every((p) => p.isCheckedIn);
      const anyChecked = updatedPassList.some((p) => p.isCheckedIn);

      await client.booking.update({
        where: { id: booking.id },
        data: {
          isCheckedIn: allChecked,
          checkedInAt: newCheckedIn ? now : (anyChecked ? booking.checkedInAt : null),
          checkedInBy: newCheckedIn ? effectiveActor : (anyChecked ? booking.checkedInBy : null),
          passengersData: JSON.stringify(updatedPassList),
        },
      });

      broadcastPayload = {
        tourId: booking.tourId,
        bookingId: booking.id,
        seatNumbers: seatNum !== null && !Number.isNaN(seatNum) ? [seatNum] : [parseInt(booking.busSeatNumber, 10) || 1],
        isCheckedIn: newCheckedIn,
        checkedInAt: newCheckedIn ? nowIso : null,
        checkedInBy: effectiveActor,
      };

      return {
        success: true,
        bookingId: booking.id,
        seatNumber: seatNum,
        isCheckedIn: newCheckedIn,
        checkedInAt: newCheckedIn ? nowIso : null,
        ...warningInfo,
      };
    });

    if (broadcastPayload) {
      notificationsService.broadcastPassengerCheckIn(broadcastPayload);
    }

    return response;
  }

  async toggleCheckIn(bookingId, passengerSeat, companyId, userId, reqUser = null, desiredState = undefined, tourId = null) {
    return this._legacyToggleCheckIn({
      bookingId,
      passengerSeat,
      companyId,
      actorId: reqUser?.id || userId,
      actorName: userId || 'VENDOR',
      reqUser,
      desiredState,
      tourId,
    });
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

  async exportVendorRosterToExcel(tourId, companyId, reqUser = null) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, companyId, deletedAt: null }
    });
    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    assertGuideTourAccess(tour, reqUser);
    await this.assertCanExportManifest(companyId);

    const roster = await this.getVendorRoster(tourId, companyId, reqUser);

    const columns = [
      { header: 'Yer №', key: 'seatNumber', width: 10 },
      { header: 'Sərnişin Ad Soyad', key: 'fullName', width: 28 },
      { header: 'Telefon Nömrəsi', key: 'phone', width: 18 },
      { header: 'FİN Kod (Ş/V)', key: 'finCode', width: 16 },
      { header: 'Təcili Əlaqə', key: 'emergencyPhone', width: 18 },
      { header: 'Qeyd', key: 'notes', width: 25 },
      { header: 'Paket', key: 'packageName', width: 18 },
      { header: 'Bilet №', key: 'bookingNumber', width: 16 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Minik Qeydiyyatı', key: 'checkInStatus', width: 18 }
    ];

    const formattedData = roster.map(r => ({
      seatNumber: r.seatNumber,
      fullName: r.fullName,
      phone: r.phone,
      finCode: r.finCode || '—',
      emergencyPhone: r.emergencyPhone || '—',
      notes: r.notes || '—',
      packageName: r.packageName || '—',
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

    const bookings = await prisma.booking.findMany({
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

    return bookings.map((b) => ({
      ...b,
      ...buildBookingPackageSnapshot(b),
    }));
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

    if (String(agencyRole || '').trim().toUpperCase() === 'GUIDE') {
      where.guideId = userId;
    }

    const tours = await prisma.tour.findMany({
      where,
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        bookings: {
          where: { status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] }, deletedAt: null }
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
        const passList = parseBookingPassengers(b);
        totalBookedSeats += passList.length;
        checkedInCount += passList.filter((p) => p.isCheckedIn).length;
      });

      const {
        busCapacity: capacity,
        sellableCapacity,
        vendorHoldCount,
        spec,
        vehicleLabel
      } = resolveTourCapacity(t);
      const emptySeatsCount = Math.max(0, sellableCapacity - totalBookedSeats);
      const progressPercent = totalBookedSeats > 0 ? Math.round((checkedInCount / totalBookedSeats) * 100) : 0;
      const boardingProgressPercent = sellableCapacity > 0 ? Math.round((checkedInCount / sellableCapacity) * 100) : 0;

      const sortedRegions = [...(t.regions || [])].sort(
        (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
      );
      const routeStops = t.type === 'DOMESTIC' ? resolveRegionStops(sortedRegions) : [];
      const regions = routeStops.length > 0
        ? routeStops.map((s) => s.code)
        : sortedRegions.map((r) => r.name).filter(Boolean);

      return {
        id: t.id,
        title: t.title,
        type: t.type,
        startDate: t.startDate,
        endDate: t.endDate,
        meetingPointAddress: t.meetingPointAddress || '',
        meetingPointLat: t.meetingPointLat ?? null,
        meetingPointLng: t.meetingPointLng ?? null,
        meetingLat: t.meetingPointLat ?? null,
        meetingLng: t.meetingPointLng ?? null,
        regions,
        routeStops,
        transportType: spec.code,
        busType: spec.code,
        vehicleLabel,
        seatLayout: spec.seatLayout,
        busCapacity: capacity,
        totalCapacity: capacity,
        sellableCapacity,
        vendorHoldCount,
        emptySeatsCount,
        busPlateNumber: t.busPlateNumber || '',
        driverName: t.driverName || '',
        driverPhone: t.driverPhone || '',
        departureNotes: t.departureNotes || '',
        guideId: t.guideId,
        guide: t.guide,
        totalBookedSeats,
        checkedInCount,
        pendingCount: Math.max(0, totalBookedSeats - checkedInCount),
        progressPercent,
        boardingProgressPercent
      };
    });
  }

  async getGuideManifest(tourId, companyId, reqUser = null) {
    if (!tourId) {
      throw ApiError.badRequest('Tur seçimi mütləqdir.');
    }
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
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

    assertGuideTourAccess(tour, reqUser);

    const isGuideCaller = reqUser?.role === ROLES.VENDOR && getNormalizedAgencyRole(reqUser) === 'GUIDE';

    const bookings = await prisma.booking.findMany({
      where: {
        tourId,
        status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
        deletedAt: null
      },
      orderBy: [{ busSeatNumber: 'asc' }, { createdAt: 'asc' }]
    });

    const {
      busCapacity: capacity,
      sellableCapacity,
      vendorHoldCount,
      validHolds: vendorHoldSeats,
      spec,
      vehicleLabel: guideManifestVehicleLabel
    } = resolveTourCapacity(tour);
    const vendorHoldMap = new Map(vendorHoldSeats.map((h) => [h.seatNumber, h]));

    const seatMap = [];
    const passengers = [];
    const seatAllocation = new Map();
    const occupiedForFallback = new Set(vendorHoldMap.keys());

    let totalRevenue = 0;
    let totalDebtAmount = 0;
    let debtorCount = 0;

    const preparedBookings = bookings.map((b) => {
      const passList = parseBookingPassengers(b);
      let rawPassengers = [];
      if (b.passengersData) {
        try {
          const parsedRaw = typeof b.passengersData === 'string' ? JSON.parse(b.passengersData) : b.passengersData;
          if (Array.isArray(parsedRaw)) rawPassengers = parsedRaw;
        } catch {
          rawPassengers = [];
        }
      }

      const explicitBusSeats = b.busSeatNumber
        ? String(b.busSeatNumber)
            .split(',')
            .map((s) => parseInt(s.trim(), 10))
            .filter((n) => Number.isInteger(n) && n > 0)
        : [];

      const totalAmount = Number(b.totalAmount || 0);
      const paidAmount = Number(b.paidAmount || 0);
      const remainingBalance = Number(
        b.remainingAmount !== null && b.remainingAmount !== undefined
          ? b.remainingAmount
          : Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100)
      );
      const isFullyPaid = b.paymentStatus === 'PAID' || remainingBalance === 0;
      const paymentStatus = b.paymentStatus || (isFullyPaid ? 'PAID' : 'PENDING');

      totalRevenue += totalAmount;
      if (remainingBalance > 0 && !isFullyPaid) {
        totalDebtAmount += remainingBalance;
        debtorCount++;
      }

      const seatCount = Math.max(1, passList.length || b.seats || 1);
      const perSeatTotal = Math.round((totalAmount / seatCount) * 100) / 100;
      const perSeatPaid = Math.round((paidAmount / seatCount) * 100) / 100;
      const perSeatRemaining = remainingBalance > 0 ? Math.round((remainingBalance / seatCount) * 100) / 100 : 0;

      const buildPassObj = (p, seatNum) => {
        const passObj = {
          seatNumber: seatNum,
          fullName: p.fullName,
          phone: p.phone,
          finCode: p.finCode || '',
          emergencyPhone: p.emergencyPhone || null,
          notes: p.notes || '',
          specialNotes: p.notes || null,
          isCheckedIn: Boolean(p.isCheckedIn),
          bookingId: b.id,
          bookingNumber: b.id,
          packageId: b.packageId || null,
          packageName: b.packageName || null,
          qrToken: b.qrToken,
          paymentStatus,
          remainingBalance: perSeatRemaining,
          seatsCount: seatCount,
          isFullyPaid,
          hasRemainingDebt: perSeatRemaining > 0 && !isFullyPaid,
          checkedInAt: p.checkedInAt || null,
          checkedInBy: p.checkedInBy || null
        };

        if (isGuideCaller) {
          passObj.totalAmount = undefined;
          passObj.paidAmount = undefined;
          passObj.bookingTotalAmount = undefined;
          passObj.isFinancialMasked = true;
        } else {
          passObj.totalAmount = perSeatTotal;
          passObj.paidAmount = perSeatPaid;
          passObj.bookingTotalAmount = totalAmount;
          passObj.isFinancialMasked = false;
        }

        return passObj;
      };

      return { b, passList, rawPassengers, explicitBusSeats, buildPassObj };
    });

    // Pass 1: allocate bookings that have explicit busSeatNumber
    for (const item of preparedBookings) {
      if (item.explicitBusSeats.length === 0) continue;

      item.passList.forEach((p, idx) => {
        const rawSeat = item.rawPassengers[idx]?.seatNumber;
        const parsedRawSeat = rawSeat !== undefined && rawSeat !== null ? parseInt(rawSeat, 10) : NaN;
        const seatNum = Number.isInteger(parsedRawSeat) && parsedRawSeat > 0
          ? parsedRawSeat
          : (item.explicitBusSeats[idx] || parseInt(p.seatNumber, 10) || idx + 1);

        const passObj = item.buildPassObj(p, seatNum);
        occupiedForFallback.add(seatNum);
        passengers.push(passObj);
        seatAllocation.set(seatNum, passObj);
      });
    }

    // Pass 2: allocate fallback seats for bookings without busSeatNumber, skipping taken/hold seats
    let nextFallbackCursor = 1;
    const allocateNextAvailableSeat = () => {
      while (occupiedForFallback.has(nextFallbackCursor)) {
        nextFallbackCursor++;
      }
      occupiedForFallback.add(nextFallbackCursor);
      return nextFallbackCursor;
    };

    for (const item of preparedBookings) {
      if (item.explicitBusSeats.length > 0) continue;

      item.passList.forEach((p, idx) => {
        const rawSeat = item.rawPassengers[idx]?.seatNumber;
        const parsedRawSeat = rawSeat !== undefined && rawSeat !== null ? parseInt(rawSeat, 10) : NaN;
        const seatNum =
          Number.isInteger(parsedRawSeat) && parsedRawSeat > 0 && !occupiedForFallback.has(parsedRawSeat)
            ? parsedRawSeat
            : allocateNextAvailableSeat();

        occupiedForFallback.add(seatNum);
        const passObj = item.buildPassObj(p, seatNum);
        passengers.push(passObj);
        seatAllocation.set(seatNum, passObj);
      });
    }

    for (let s = 1; s <= capacity; s++) {
      const { row, column, side } = computeSeatCoordinates(s, spec.seatLayout);
      if (seatAllocation.has(s)) {
        const p = seatAllocation.get(s);
        seatMap.push({
          seatNumber: s,
          row,
          column,
          side,
          status: p.isCheckedIn ? 'CHECKED_IN' : 'RESERVED',
          holdReason: null,
          passenger: p
        });
      } else if (vendorHoldMap.has(s)) {
        const hold = vendorHoldMap.get(s);
        seatMap.push({
          seatNumber: s,
          row,
          column,
          side,
          status: 'VENDOR_HOLD',
          holdReason: hold.reason || 'Xidməti Yer',
          passenger: null
        });
      } else {
        seatMap.push({
          seatNumber: s,
          row,
          column,
          side,
          status: 'EMPTY',
          holdReason: null,
          passenger: null
        });
      }
    }

    const totalBookedSeats = passengers.length;
    const checkedInCount = passengers.filter((p) => p.isCheckedIn).length;
    const pendingCount = Math.max(0, totalBookedSeats - checkedInCount);
    const emptySeatsCount = Math.max(0, sellableCapacity - totalBookedSeats);
    const progressPercentage = totalBookedSeats > 0 ? Math.round((checkedInCount / totalBookedSeats) * 100) : 0;
    const boardingProgressPercent = sellableCapacity > 0 ? Math.round((checkedInCount / sellableCapacity) * 100) : 0;
    const tourWarningInfo = buildBoardingWarnings({ tour, remainingAmount: 0, paymentStatus: 'PAID' });
    const sortedRegions = [...(tour.regions || [])].sort(
      (a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)
    );
    const routeStops = tour.type === 'DOMESTIC' ? resolveRegionStops(sortedRegions) : [];
    const regions = routeStops.length > 0
      ? routeStops.map((s) => s.code)
      : sortedRegions.map((r) => r.name).filter(Boolean);

    return {
      tour: {
        id: tour.id,
        title: tour.title,
        type: tour.type,
        startDate: tour.startDate,
        endDate: tour.endDate,
        meetingPointAddress: tour.meetingPointAddress || '',
        meetingPointLat: tour.meetingPointLat ?? null,
        meetingPointLng: tour.meetingPointLng ?? null,
        meetingLat: tour.meetingPointLat ?? null,
        meetingLng: tour.meetingPointLng ?? null,
        regions,
        routeStops,
        transportType: spec.code,
        busType: spec.code,
        vehicleLabel: guideManifestVehicleLabel,
        seatLayout: spec.seatLayout,
        busCapacity: capacity,
        busPlateNumber: tour.busPlateNumber || '',
        driverName: tour.driverName || '',
        driverPhone: tour.driverPhone || '',
        departureNotes: tour.departureNotes || '',
        guideId: tour.guideId,
        guide: tour.guide,
        isNotTodayTour: tourWarningInfo.isNotTodayTour,
        warnings: tourWarningInfo.warnings,
      },
      stats: {
        totalCapacity: capacity,
        sellableCapacity,
        vendorHoldCount,
        emptySeatsCount,
        totalBookedSeats,
        checkedInCount,
        pendingCount,
        progressPercentage,
        boardingProgressPercent,
        isFinancialMasked: isGuideCaller,
        totalRevenue: isGuideCaller ? undefined : Math.round(totalRevenue * 100) / 100,
        totalDebtAmount: Math.round(totalDebtAmount * 100) / 100,
        debtorCount
      },
      seatMap,
      passengers: passengers.sort((a, b) => a.seatNumber - b.seatNumber)
    };
  }

  async scanQrCheckIn({ qrToken, bookingId, bookingNumber, tourId, seatNumbers, seatNumber } = {}, guideId, guideName, companyId, reqUser = null) {
    if (!tourId) {
      throw ApiError.badRequest('Tur seçimi mütləqdir.');
    }

    const booking = await resolveBookingFromQrToken(
      qrToken || bookingNumber || bookingId,
      bookingId || bookingNumber || null,
      tourId,
      companyId
    );

    return this._performSelectiveCheckIn({
      booking,
      tourId,
      requireTourId: true,
      seatNumbers,
      seatNumber,
      actorName: guideName || guideId || 'Bələdçi',
      reqUser,
    });
  }

  async toggleGuideCheckIn(bookingId, passengerSeat, guideId, guideName, companyId, reqUser = null, desiredState = undefined, tourId = null) {
    return this._legacyToggleCheckIn({
      bookingId,
      passengerSeat,
      companyId,
      actorId: guideId,
      actorName: guideName || guideId || 'Bələdçi',
      reqUser,
      desiredState,
      tourId,
    });
  }

  async syncOfflineCheckIns(tourId, checkInItems = [], guideId, guideName, companyId, reqUser = null) {
    if (!tourId) {
      throw ApiError.badRequest('Oflayn sinxronizasiya üçün tur seçimi (tourId) mütləqdir.');
    }

    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null }
    });
    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }
    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun məlumatlarını sinxronlaşdırmaq hüququnuz yoxdur.');
    }
    assertGuideTourAccess(tour, reqUser);

    let syncedCount = 0;
    let failedCount = 0;
    const errors = [];

    for (const item of checkInItems) {
      try {
        const seatNumbers = Array.isArray(item.seatNumbers)
          ? item.seatNumbers
          : (item.seatNumber !== undefined && item.seatNumber !== null ? [Number(item.seatNumber)] : undefined);

        await this.scanQrCheckIn(
          {
            qrToken: item.qrToken || item.bookingId,
            bookingId: item.bookingId,
            tourId,
            seatNumbers,
          },
          guideId,
          guideName,
          companyId,
          reqUser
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
    meetingPoint,
    meetingPointLat,
    meetingPointLng,
    meetingLat,
    meetingLng,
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

    const resolveCoord = (primaryVal, aliasVal, label, min, max) => {
      const hasPrimary = primaryVal !== undefined;
      const hasAlias = aliasVal !== undefined;
      if (!hasPrimary && !hasAlias) return undefined;
      const raw = hasPrimary ? primaryVal : aliasVal;
      if (raw === null || (typeof raw === 'string' && raw.trim() === '')) {
        return null;
      }
      if (typeof raw === 'boolean' || typeof raw === 'object') {
        throw ApiError.badRequest(`${label} düzgün ədədi koordinat olmalıdır.`);
      }
      const num = typeof raw === 'number' ? raw : Number(String(raw).trim());
      if (!Number.isFinite(num) || num < min || num > max) {
        throw ApiError.badRequest(`${label} [${min}, ${max}] aralığında olmalıdır.`);
      }
      return num;
    };

    const resolvedLat = resolveCoord(meetingPointLat, meetingLat, 'Toplanış enliyi (latitude)', -90, 90);
    const resolvedLng = resolveCoord(meetingPointLng, meetingLng, 'Toplanış uzunluğu (longitude)', -180, 180);
    const resolvedMeetingPointAddress = meetingPointAddress !== undefined ? meetingPointAddress : meetingPoint;

    const data = {};
    if (guideId !== undefined) data.guideId = guideId || null;
    if (driverName !== undefined) data.driverName = driverName;
    if (driverPhone !== undefined) data.driverPhone = driverPhone;
    if (busPlateNumber !== undefined) data.busPlateNumber = busPlateNumber;
    if (resolvedMeetingPointAddress !== undefined) data.meetingPointAddress = resolvedMeetingPointAddress;
    if (resolvedLat !== undefined) data.meetingPointLat = resolvedLat;
    if (resolvedLng !== undefined) data.meetingPointLng = resolvedLng;
    if (departureNotes !== undefined) data.departureNotes = departureNotes;

    const updatedTour = await prisma.tour.update({
      where: { id: tourId },
      data,
      include: {
        regions: { orderBy: { sortOrder: 'asc' } },
        guide: {
          select: { id: true, name: true, phoneNumber: true, email: true }
        }
      }
    });

    cacheService.clear();
    return updatedTour;
  }

  /**
   * Bulk check-in passengers for a tour
   */
  async bulkCheckIn(tourId, bookingIds = null, guideId, guideName, companyId, reqUser = null) {
    if (!tourId) {
      throw ApiError.badRequest('Tur seçimi mütləqdir.');
    }
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null }
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun sərnişinlərini təsdiqləmək hüququnuz yoxdur.');
    }

    assertGuideTourAccess(tour, reqUser);

    const where = {
      tourId,
      status: { in: ['CONFIRMED', 'PARTIALLY_PAID', 'COMPLETED'] },
      paymentStatus: { notIn: ['PENDING', 'FAILED', 'REFUNDED', 'EXPIRED'] },
      deletedAt: null
    };

    if (Array.isArray(bookingIds) && bookingIds.length > 0) {
      where.id = { in: bookingIds };
    }

    const bookings = await prisma.booking.findMany({ where });
    let totalCheckedIn = 0;
    const now = new Date();
    const nowIso = now.toISOString();
    const actorName = guideName || guideId || 'Bələdçi';

    for (const candidate of bookings) {
      await runInBookingTx(async (tx) => {
        const client = tx?.booking ? tx : prisma;
        const b = await acquireLockedBooking(tx, candidate.id, candidate);
        if (!b) return;

        const bStatus = String(b.status || '').trim().toUpperCase();
        const bPayStatus = String(b.paymentStatus || '').trim().toUpperCase();
        if (['CANCELLED', 'REFUNDED', 'EXPIRED', 'PENDING'].includes(bStatus)) return;
        if (['PENDING', 'FAILED', 'REFUNDED', 'EXPIRED'].includes(bPayStatus)) return;
        if (Number(b.totalAmount || 0) > 0 && Number(b.paidAmount || 0) <= 0) return;

        const passList = parseBookingPassengers(b).map((p) => ({
          ...p,
          isCheckedIn: true,
          checkedInAt: p.checkedInAt || nowIso,
          checkedInBy: p.checkedInBy || actorName,
        }));
        totalCheckedIn += passList.length;

        await client.booking.update({
          where: { id: b.id },
          data: {
            isCheckedIn: true,
            checkedInAt: b.checkedInAt || now,
            checkedInBy: b.checkedInBy || actorName,
            passengersData: JSON.stringify(passList)
          }
        });
      });
    }

    notificationsService.broadcastPassengerCheckIn({
      tourId,
      bookingId: 'BULK_ALL',
      seatNumbers: [],
      passengerNames: ['Hamısı'],
      isCheckedIn: true,
      checkedInAt: nowIso,
      checkedInBy: actorName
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
  async exportGuideManifest(tourId, companyId, reqUser = null) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null }
    });
    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }
    if (companyId && tour.companyId !== companyId) {
      throw ApiError.forbidden('Bu turun manifestinə baxmaq hüququnuz yoxdur.');
    }
    assertGuideTourAccess(tour, reqUser);

    await this.assertCanExportManifest(companyId);

    const manifest = await this.getGuideManifest(tourId, companyId, reqUser);
    const { passengers } = manifest;
    const isGuideCaller = reqUser?.role === ROLES.VENDOR && getNormalizedAgencyRole(reqUser) === 'GUIDE';

    const columns = isGuideCaller
      ? [
          { header: 'Yer №', key: 'seatNumber', width: 10 },
          { header: 'Sərnişin Ad Soyad', key: 'fullName', width: 28 },
          { header: 'Telefon Nömrəsi', key: 'phone', width: 18 },
          { header: 'FİN Kod', key: 'finCode', width: 14 },
          { header: 'Təcili Əlaqə', key: 'emergencyPhone', width: 18 },
          { header: 'Qeyd', key: 'notes', width: 25 },
          { header: 'Paket', key: 'packageName', width: 18 },
          { header: 'Bilet №', key: 'bookingNumber', width: 16 },
          { header: 'Minik Qeydiyyatı', key: 'checkInStatus', width: 18 },
          { header: 'Minik Vaxtı', key: 'checkedInAt', width: 20 },
          { header: 'Borc Statusu', key: 'debtStatus', width: 16 },
          { header: 'Qalıq Borc (AZN)', key: 'remainingBalance', width: 16 },
        ]
      : [
          { header: 'Yer №', key: 'seatNumber', width: 10 },
          { header: 'Sərnişin Ad Soyad', key: 'fullName', width: 28 },
          { header: 'Telefon Nömrəsi', key: 'phone', width: 18 },
          { header: 'FİN Kod', key: 'finCode', width: 14 },
          { header: 'Təcili Əlaqə', key: 'emergencyPhone', width: 18 },
          { header: 'Qeyd', key: 'notes', width: 25 },
          { header: 'Paket', key: 'packageName', width: 18 },
          { header: 'Bilet №', key: 'bookingNumber', width: 16 },
          { header: 'Minik Qeydiyyatı', key: 'checkInStatus', width: 18 },
          { header: 'Minik Vaxtı', key: 'checkedInAt', width: 20 },
          { header: 'Ödəniş Statusu', key: 'paymentStatus', width: 16 },
          { header: 'Ümumi Məbləğ (AZN)', key: 'totalAmount', width: 18 },
          { header: 'Ödənilmiş (AZN)', key: 'paidAmount', width: 16 },
          { header: 'Qalıq Borc (AZN)', key: 'remainingBalance', width: 16 },
        ];

    const formattedData = passengers.map((p) => {
      const baseRow = {
        seatNumber: p.seatNumber,
        fullName: p.fullName,
        phone: p.phone,
        finCode: p.finCode || '—',
        emergencyPhone: p.emergencyPhone || '—',
        notes: p.notes || '—',
        packageName: p.packageName || '—',
        bookingNumber: p.bookingId,
        checkInStatus: p.isCheckedIn ? 'Mindirildi' : 'Gözləyir',
        checkedInAt: p.checkedInAt ? new Date(p.checkedInAt).toLocaleString('az-AZ') : '—',
        remainingBalance: p.remainingBalance > 0 ? `${p.remainingBalance} AZN` : '0 AZN',
      };

      if (isGuideCaller) {
        return {
          ...baseRow,
          debtStatus: p.remainingBalance > 0 ? 'Qalıq Borc Var' : 'Borc yoxdur',
        };
      }

      return {
        ...baseRow,
        paymentStatus: p.paymentStatus === 'PAID' ? 'Tam Ödənilib' : (p.remainingBalance > 0 ? 'Qalıq Borc Var' : p.paymentStatus),
        totalAmount: p.totalAmount,
        paidAmount: p.paidAmount,
      };
    });

    return generateExcel(formattedData, columns, `Manifest`);
  }
}

export const bookingsService = new BookingsService();
export default bookingsService;
