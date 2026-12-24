import crypto from 'crypto';
import QRCode from 'qrcode';
import prisma from '../../config/db.js';
import env from '../../config/env.js';
import ApiError from '../../core/api.error.js';
import PDFGenerator from '../../utils/pdf-generator.js';

const SAFE_COMPANY_SELECT = {
  id: true,
  name: true,
  legalName: true,
  logoUrl: true,
  phoneNumber: true,
  email: true,
  rating: true,
  address: true
};

function parsePackageInclusions(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => (typeof item === 'string' ? item.trim() : String(item ?? '').trim())).filter(Boolean);
  }
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => (typeof item === 'string' ? item.trim() : String(item ?? '').trim())).filter(Boolean);
  } catch {
    return [];
  }
}

class VoucherService {
  constructor() {
    this.secretKey = env.JWT_SECRET || 'toursales_voucher_secret_key';
  }

  _getApiBaseUrl() {
    const base = env.API_BASE_URL || process.env.API_BASE_URL || `http://localhost:${env.PORT || 5000}`;
    return String(base).replace(/\/+$/, '');
  }

  _safeEqual(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
    const bufA = Buffer.from(a, 'utf-8');
    const bufB = Buffer.from(b, 'utf-8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }

  // 1. Cryptographic QR Token Generation (HMAC-SHA256)
  generateQrToken(bookingId) {
    const payload = JSON.stringify({ bookingId, ts: Date.now() });
    const hmac = crypto.createHmac('sha256', this.secretKey).update(payload).digest('hex');
    return Buffer.from(payload).toString('base64') + '.' + hmac;
  }

  // Always requires a "." separator and valid HMAC verified with crypto.timingSafeEqual
  verifySignedToken(token, expectedBookingId = null) {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
      throw ApiError.unauthorized('Saxta və ya imzasız vauçer QR kodu!');
    }

    const dotIdx = token.lastIndexOf('.');
    const partA = token.slice(0, dotIdx);
    const providedHmac = token.slice(dotIdx + 1);

    if (!partA || !providedHmac) {
      throw ApiError.unauthorized('Saxta və ya dəyişdirilmiş bilet QR kodu!');
    }

    // Format 1: bookingId.hmac (used by PDF QR codes)
    const directExpectedHmac = crypto
      .createHmac('sha256', this.secretKey)
      .update(partA)
      .digest('hex');

    if (this._safeEqual(providedHmac, directExpectedHmac)) {
      if (expectedBookingId && partA !== expectedBookingId) {
        throw ApiError.unauthorized('Vauçer tokeni bu rezervasiyaya aid deyil!');
      }
      return { bookingId: partA };
    }

    // Format 2: base64(JSON).hmac (used by generateQrToken)
    let payloadStr = '';
    try {
      payloadStr = Buffer.from(partA, 'base64').toString('utf-8');
    } catch {
      throw ApiError.unauthorized('Saxta və ya dəyişdirilmiş bilet QR kodu!');
    }

    const jsonExpectedHmac = crypto
      .createHmac('sha256', this.secretKey)
      .update(payloadStr)
      .digest('hex');

    if (!this._safeEqual(providedHmac, jsonExpectedHmac)) {
      throw ApiError.unauthorized('Saxta və ya dəyişdirilmiş bilet QR kodu!');
    }

    let parsed;
    try {
      parsed = JSON.parse(payloadStr);
    } catch {
      throw ApiError.unauthorized('Vauçer məlumatı etibarsızdır!');
    }

    if (!parsed || !parsed.bookingId) {
      throw ApiError.unauthorized('Bilet ID token daxilində tapılmadı!');
    }

    if (expectedBookingId && parsed.bookingId !== expectedBookingId) {
      throw ApiError.unauthorized('Vauçer tokeni bu rezervasiyaya aid deyil!');
    }

    return { bookingId: parsed.bookingId };
  }

  async _findBookingOrHotelBooking(bookingId) {
    if (!bookingId) return null;

    const tourBooking = await prisma.booking.findFirst({
      where: { id: bookingId, deletedAt: null },
      include: {
        tour: {
          include: {
            company: { select: SAFE_COMPANY_SELECT }
          }
        },
        company: { select: SAFE_COMPANY_SELECT }
      }
    });

    if (tourBooking) {
      return { kind: 'TOUR', record: tourBooking };
    }

    const hotelBooking = await prisma.hotelBooking.findFirst({
      where: {
        OR: [{ id: bookingId }, { bookingNumber: bookingId }],
        deletedAt: null
      },
      include: {
        hotel: true,
        roomType: true,
        company: { select: SAFE_COMPANY_SELECT },
        user: { select: { id: true, email: true, name: true } }
      }
    });

    if (hotelBooking) {
      return { kind: 'HOTEL', record: hotelBooking };
    }

    return null;
  }

  _assertVoucherAccess(found, { user = null, token = null } = {}) {
    const rec = found.record;

    // 1. Valid signed token grants read/download access
    if (token) {
      const verified = this.verifySignedToken(token);
      if (verified.bookingId === rec.id || (found.kind === 'HOTEL' && verified.bookingId === rec.bookingNumber)) {
        return;
      }
      throw ApiError.unauthorized('Vauçer tokeni bu rezervasiyaya aid deyil.');
    }

    // 2. Otherwise require authenticated owner, owning vendor company, or SuperAdmin
    if (!user) {
      throw ApiError.unauthorized('Vauçerə baxmaq üçün daxil olun və ya imzalanmış vauçer tokeni təqdim edin.');
    }

    if (user.role === 'SuperAdmin') {
      return;
    }

    if (user.role === 'Vendor' && user.companyId) {
      const owningCompanyId = found.kind === 'TOUR'
        ? (rec.tour?.companyId || rec.companyId)
        : (rec.hotel?.companyId || rec.companyId);
      if (owningCompanyId === user.companyId) {
        return;
      }
    }

    if (found.kind === 'TOUR') {
      if (user.email && rec.contactEmail && user.email.toLowerCase() === rec.contactEmail.toLowerCase()) {
        return;
      }
    } else {
      const isUserMatch = rec.userId && rec.userId === user.id;
      const isEmailMatch = user.email && rec.primaryGuestEmail && user.email.toLowerCase() === rec.primaryGuestEmail.toLowerCase();
      if (isUserMatch || isEmailMatch) {
        return;
      }
    }

    throw ApiError.forbidden('Bu vauçerə baxmaq üçün icazəniz yoxdur.');
  }

  // 2. Backend QR Verification Endpoint Logic (Supports Tour & Hotel bookings)
  async verifyVoucherToken(token, bookingIdQuery = null) {
    try {
      const { bookingId } = this.verifySignedToken(token, bookingIdQuery || null);

      const found = await this._findBookingOrHotelBooking(bookingId);
      if (!found) {
        return {
          valid: false,
          status: 'NOT_FOUND',
          message: 'Bilet tapılmadı və ya bazadan silinib.'
        };
      }

      if (found.kind === 'HOTEL') {
        const hb = found.record;
        const isExpired = new Date(hb.checkOutDate) < new Date();
        const isCancelled = hb.status === 'CANCELLED';

        let verificationStatus = 'VALID';
        if (isCancelled) verificationStatus = 'CANCELLED';
        else if (isExpired) verificationStatus = 'EXPIRED';

        return {
          valid: !isCancelled && !isExpired,
          voucherType: 'HOTEL',
          verificationStatus,
          bookingId: hb.id,
          bookingNumber: hb.bookingNumber,
          passenger: hb.primaryGuestName,
          hotelName: hb.hotel?.name || 'N/A',
          roomName: hb.roomType?.name || 'N/A',
          checkInDate: hb.checkInDate,
          checkOutDate: hb.checkOutDate,
          nightsCount: hb.nightsCount,
          roomsCount: hb.roomsCount,
          guestsCount: hb.guestsCount,
          paymentStatus: hb.paymentStatus,
          companyName: hb.company?.name || 'N/A',
          verifiedAt: new Date().toISOString()
        };
      }

      const booking = found.record;
      const isExpired = booking.tour?.startDate ? new Date(booking.tour.startDate) < new Date() : false;
      const isCancelled = booking.status === 'CANCELLED';

      let verificationStatus = 'VALID';
      if (isCancelled) verificationStatus = 'CANCELLED';
      else if (isExpired) verificationStatus = 'EXPIRED';

      return {
        valid: !isCancelled && !isExpired,
        voucherType: 'TOUR',
        verificationStatus,
        bookingId: booking.id,
        passenger: `${booking.passengerName} ${booking.passengerSurname}`,
        passport: booking.passengerPassport || 'Yoxdur',
        tourTitle: booking.tour ? booking.tour.title : 'N/A',
        tourType: booking.tour ? booking.tour.type : 'DOMESTIC',
        tourStartDate: booking.tour ? booking.tour.startDate : null,
        packageId: booking.packageId || null,
        packageName: booking.packageName || null,
        seats: booking.seats,
        busSeatNumber: booking.tour?.type === 'FOREIGN' ? null : (booking.busSeatNumber || 'Təyin edilməyib'),
        paymentStatus: booking.paymentStatus,
        companyName: booking.company ? booking.company.name : 'N/A',
        verifiedAt: new Date().toISOString()
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw ApiError.badRequest('QR biletinin doğrulanması uğursuz oldu.');
    }
  }

  // 3. Download PDF Voucher Stream (Tour & Hotel)
  async generatePdfVoucher(bookingId, authContext = {}) {
    const found = await this._findBookingOrHotelBooking(bookingId);
    if (!found) throw ApiError.notFound('Rezervasiya tapılmadı.');

    this._assertVoucherAccess(found, authContext);

    if (found.kind === 'HOTEL') {
      return PDFGenerator.generateHotelVoucherPDF(found.record);
    }
    return PDFGenerator.generateVoucherPDF(found.record);
  }

  // 4. Get Full Voucher Details with Cryptographic QR Token (Tour & Hotel)
  async getVoucherDetails(bookingId, authContext = {}) {
    const found = await this._findBookingOrHotelBooking(bookingId);
    if (!found) throw ApiError.notFound('Bilet və ya rezervasiya tapılmadı.');

    this._assertVoucherAccess(found, authContext);

    const rec = found.record;
    const qrToken = this.generateQrToken(rec.id);
    const verifyUrl = `${this._getApiBaseUrl()}/api/v1/vouchers/${encodeURIComponent(qrToken)}/verify?bookingId=${encodeURIComponent(rec.id)}`;

    let qrDataUrl = '';
    try {
      qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 280 });
    } catch {
      qrDataUrl = '';
    }

    if (found.kind === 'HOTEL') {
      const { balanceToken, ...safeHotelBooking } = rec;
      const totalAmt = Number(rec.totalAmount || 0);
      const paidAmt = Number(rec.paidAmount || 0);

      let hotelImages = [];
      try {
        hotelImages = typeof rec.hotel?.images === 'string' ? JSON.parse(rec.hotel.images) : (rec.hotel?.images || []);
      } catch {
        hotelImages = [];
      }

      return {
        voucherType: 'HOTEL',
        booking: {
          ...safeHotelBooking,
          totalAmount: totalAmt,
          totalPrice: totalAmt,
          paidAmount: paidAmt,
          remainingAmount: Math.max(0, Math.round((totalAmt - paidAmt) * 100) / 100),
          companyName: rec.company?.name || 'Lisenziyalı Otel Partnyoru',
          hotelImages
        },
        hotel: rec.hotel,
        roomType: rec.roomType,
        company: rec.company,
        qrToken,
        qrDataUrl,
        pdfUrl: `/api/v1/vouchers/${rec.id}/pdf?token=${encodeURIComponent(qrToken)}`
      };
    }

    const { balanceToken, ...safeTourBooking } = rec;
    let passengers = [];
    if (rec.passengersData) {
      try {
        passengers = JSON.parse(rec.passengersData);
      } catch {
        passengers = [];
      }
    }

    const company = rec.tour?.company || rec.company;
    const packageInclusions = parsePackageInclusions(rec.packageInclusions);
    const rawPkgPrice = rec.packageUnitPrice;
    const numericPkgPrice = rawPkgPrice !== null && rawPkgPrice !== undefined && rawPkgPrice !== ''
      ? Number(rawPkgPrice)
      : null;
    const packageUnitPrice = numericPkgPrice !== null && Number.isFinite(numericPkgPrice)
      ? numericPkgPrice
      : null;

    return {
      voucherType: 'TOUR',
      booking: {
        ...safeTourBooking,
        packageId: rec.packageId || null,
        packageName: rec.packageName || null,
        packageUnitPrice,
        packageInclusions,
        passengers: passengers.length > 0 ? passengers : [
          {
            seatNumber: rec.busSeatNumber ? parseInt(rec.busSeatNumber.split(',')[0], 10) : 1,
            fullName: `${rec.passengerName} ${rec.passengerSurname}`,
            phone: rec.contactNumber,
            finCode: rec.passengerPassport,
            passportNumber: rec.passengerPassport
          }
        ],
        totalPrice: Number(rec.totalAmount),
        companyName: company?.name || 'Lisenziyalı Turizm Partnyoru'
      },
      company,
      qrToken,
      qrDataUrl,
      pdfUrl: `/api/v1/vouchers/${rec.id}/pdf?token=${encodeURIComponent(qrToken)}`
    };
  }
}

export const voucherService = new VoucherService();
export default voucherService;
