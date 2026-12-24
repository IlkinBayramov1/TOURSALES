import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import cacheService from '../../utils/cache.js';
import notificationsService from '../notifications/notifications.service.js';
import {
  OCCUPYING_BOOKING_STATUSES,
  resolveVehicleSpec,
  formatVehicleDisplayName,
  computeSeatCoordinates
} from '../../config/vehicles.js';

export function normalizeVendorHoldSeats(
  raw,
  {
    maxCapacity = null,
    userId = null,
    lockedAt = null,
    refreshLockedAt = false,
    strict = false
  } = {}
) {
  if (raw === undefined || raw === null) return [];

  let parsed = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      if (strict) {
        throw ApiError.badRequest('Xidməti oturacaqlar siyahısı (vendorHoldSeats) düzgün JSON formatında deyil.');
      }
      return [];
    }
  }

  if (!Array.isArray(parsed)) {
    if (strict) {
      throw ApiError.badRequest('Xidməti oturacaqlar siyahısı (vendorHoldSeats) massiv formatında olmalıdır.');
    }
    return [];
  }

  const hasMaxCap = Number.isInteger(maxCapacity) && maxCapacity > 0;
  const deduped = new Map();

  for (const item of parsed) {
    if (item === null || item === undefined || typeof item === 'boolean' || Array.isArray(item)) {
      if (strict) {
        throw ApiError.badRequest('Xidməti oturacaq məlumatı düzgün formatda deyil.');
      }
      continue;
    }

    const rawSeat = typeof item === 'object' ? item.seatNumber : item;
    if (
      rawSeat === null ||
      rawSeat === undefined ||
      typeof rawSeat === 'boolean' ||
      typeof rawSeat === 'object' ||
      String(rawSeat).trim() === ''
    ) {
      if (strict) {
        throw ApiError.badRequest('Xidməti oturacaq nömrəsi düzgün tam ədəd olmalıdır.');
      }
      continue;
    }

    const seatNumber = Number(String(rawSeat).trim());
    if (!Number.isInteger(seatNumber) || seatNumber < 1) {
      if (strict) {
        throw ApiError.badRequest(`Etibarsız xidməti oturacaq nömrəsi: ${rawSeat}`);
      }
      continue;
    }

    if (hasMaxCap && seatNumber > maxCapacity) {
      if (strict) {
        throw ApiError.badRequest(
          `Xidməti oturacaq nömrəsi (#${seatNumber}) 1 ilə ${maxCapacity} arasında olmalıdır.`
        );
      }
      continue;
    }

    const reason =
      (typeof item === 'object' && item.reason
        ? String(item.reason).trim()
        : '') || 'Xidməti Yer';

    const entry = { seatNumber, reason };

    const rawUserId =
      typeof item === 'object' &&
      item.userId !== undefined &&
      item.userId !== null &&
      String(item.userId).trim() !== ''
        ? String(item.userId).trim()
        : (userId !== undefined && userId !== null && String(userId).trim() !== '' ? String(userId).trim() : null);
    if (rawUserId) {
      entry.userId = rawUserId;
    }

    const existingLockedAt =
      typeof item === 'object' &&
      item.lockedAt !== undefined &&
      item.lockedAt !== null &&
      String(item.lockedAt).trim() !== ''
        ? String(item.lockedAt).trim()
        : null;
    const defaultLockedAt =
      lockedAt !== undefined && lockedAt !== null && String(lockedAt).trim() !== ''
        ? String(lockedAt).trim()
        : null;

    if (refreshLockedAt) {
      const refreshed = defaultLockedAt || new Date().toISOString();
      entry.lockedAt = refreshed;
    } else if (existingLockedAt || defaultLockedAt) {
      entry.lockedAt = existingLockedAt || defaultLockedAt;
    }

    deduped.set(seatNumber, entry);
  }

  return Array.from(deduped.values()).sort((a, b) => a.seatNumber - b.seatNumber);
}

export function parseVendorHoldSeats(raw) {
  return normalizeVendorHoldSeats(raw, { strict: false });
}

export function computeOccupiedSeatsCount(bookings = []) {
  if (!Array.isArray(bookings) || bookings.length === 0) return 0;
  const bookedSeats = new Set();
  let sumSeats = 0;
  for (const b of bookings) {
    sumSeats += Number(b.seats || 1);
    if (b.busSeatNumber) {
      for (const s of String(b.busSeatNumber).split(',')) {
        const parsed = parseInt(s.trim(), 10);
        if (Number.isInteger(parsed) && parsed > 0) {
          bookedSeats.add(parsed);
        }
      }
    }
  }
  return Math.max(bookedSeats.size, sumSeats);
}

export function resolveTourCapacity(tour) {
  const rawHolds = parseVendorHoldSeats(tour?.vendorHoldSeats);
  const isDomestic = tour?.type === 'DOMESTIC';
  const hasBusCap = tour?.busCapacity != null && Number(tour.busCapacity) > 0;
  const rawMaxPart = tour?.maxParticipants != null && Number(tour.maxParticipants) > 0
    ? Number(tour.maxParticipants)
    : null;

  let busCapacity;
  let validHolds;
  let vendorHoldCount;
  let sellableCapacity;

  if (hasBusCap) {
    busCapacity = Number(tour.busCapacity);
    validHolds = rawHolds.filter((h) => h.seatNumber >= 1 && h.seatNumber <= busCapacity);
    vendorHoldCount = validHolds.length;
    sellableCapacity = isDomestic
      ? Math.max(0, busCapacity - vendorHoldCount)
      : (rawMaxPart || busCapacity);
  } else if (isDomestic && rawMaxPart && rawHolds.length > 0) {
    sellableCapacity = rawMaxPart;
    busCapacity = sellableCapacity + rawHolds.length;
    validHolds = rawHolds.filter((h) => h.seatNumber >= 1 && h.seatNumber <= busCapacity);
    vendorHoldCount = validHolds.length;
  } else {
    const fallbackSpec = resolveVehicleSpec(tour?.transportType, rawMaxPart);
    busCapacity = rawMaxPart || (isDomestic ? fallbackSpec.defaultCapacity : 30);
    validHolds = isDomestic
      ? rawHolds.filter((h) => h.seatNumber >= 1 && h.seatNumber <= busCapacity)
      : [];
    vendorHoldCount = validHolds.length;
    sellableCapacity = isDomestic
      ? Math.max(0, busCapacity - vendorHoldCount)
      : (rawMaxPart || busCapacity);
  }

  const spec = resolveVehicleSpec(tour?.transportType, busCapacity);
  const vehicleLabel = formatVehicleDisplayName(spec, sellableCapacity);

  return {
    busCapacity,
    sellableCapacity,
    vendorHoldCount,
    validHolds,
    spec,
    vehicleLabel
  };
}

function clampDuration(seconds, fallback = 600) {
  const num = Number(seconds);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(600, Math.max(60, Math.floor(num)));
}

class SeatService {
  constructor() {
    // In-memory seat locks storage: { "TOUR_ID:SEAT_NUM": { userId, expiresAt, isVendorHold, reason } }
    this.seatLocks = new Map();

    // Start background auto-sweeper for expired locks every 10 seconds
    this.sweeperInterval = setInterval(() => {
      this.cleanupExpiredLocks();
    }, 10000);
    if (this.sweeperInterval.unref) {
      this.sweeperInterval.unref();
    }
  }

  /**
   * Periodic sweeper: identifies expired locks, removes them and broadcasts release
   */
  cleanupExpiredLocks() {
    const now = Date.now();
    const expiredByTour = new Map();

    for (const [lockKey, lock] of this.seatLocks.entries()) {
      if (lock.expiresAt <= now) {
        this.seatLocks.delete(lockKey);
        const [tourId, seatStr] = lockKey.split(':');
        const seatNum = parseInt(seatStr, 10);
        if (!expiredByTour.has(tourId)) {
          expiredByTour.set(tourId, []);
        }
        expiredByTour.get(tourId).push(seatNum);
      }
    }

    for (const [tourId, seats] of expiredByTour.entries()) {
      if (seats.length > 0) {
        notificationsService.broadcastSeatReleased(tourId, seats);
      }
    }
  }

  _buildCapacityBroadcastPayload(tour, bookings = []) {
    const {
      busCapacity,
      sellableCapacity,
      vendorHoldCount,
      vehicleLabel
    } = resolveTourCapacity(tour);
    const occupiedCount = computeOccupiedSeatsCount(bookings);
    const availableSeats = Math.max(0, sellableCapacity - occupiedCount);
    return {
      busCapacity,
      sellableCapacity,
      maxParticipants: sellableCapacity,
      availableSeats,
      vendorHoldCount,
      vehicleLabel
    };
  }

  // 1. Tur üçün avtobus oturacaq matrisinin alınması (raw userId/IP heç vaxt ifşa olunmur)
  async getSeatMatrix(tourId, currentUserId = null) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: { bookings: { where: { status: { in: OCCUPYING_BOOKING_STATUSES }, deletedAt: null } } }
    });

    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const {
      busCapacity: totalSeats,
      sellableCapacity,
      vendorHoldCount,
      validHolds: vendorHoldSeats,
      spec,
      vehicleLabel
    } = resolveTourCapacity(tour);
    const vendorHoldMap = new Map(vendorHoldSeats.map((h) => [h.seatNumber, h]));

    const bookedSeats = new Set();
    tour.bookings.forEach((b) => {
      if (b.busSeatNumber) {
        b.busSeatNumber.split(',').forEach((s) => {
          const parsed = parseInt(s.trim(), 10);
          if (!isNaN(parsed)) bookedSeats.add(parsed);
        });
      }
    });

    const now = Date.now();
    const matrix = [];

    for (let i = 1; i <= totalSeats; i++) {
      const lockKey = `${tourId}:${i}`;
      const lock = this.seatLocks.get(lockKey);

      let status = 'AVAILABLE';
      let isMine = false;
      let lockedBy = null;
      let isVendorHold = false;
      let holdReason = null;

      if (bookedSeats.has(i)) {
        status = 'BOOKED';
        if (lock && !lock.isVendorHold && lock.expiresAt <= now) {
          this.seatLocks.delete(lockKey);
        }
      } else if (vendorHoldMap.has(i)) {
        const hold = vendorHoldMap.get(i);
        status = 'LOCKED';
        isMine = false;
        lockedBy = 'VENDOR';
        isVendorHold = true;
        holdReason = hold.reason || 'Xidməti Yer';
        if (lock && lock.expiresAt <= now) {
          this.seatLocks.delete(lockKey);
        }
      } else if (lock && !lock.isVendorHold && lock.expiresAt > now) {
        status = 'LOCKED';
        isMine = Boolean(currentUserId && lock.userId === currentUserId);
        isVendorHold = false;
        lockedBy = isMine ? 'ME' : 'OTHER';
        holdReason = lock.reason || null;
      } else if (lock && (lock.isVendorHold || lock.expiresAt <= now)) {
        this.seatLocks.delete(lockKey);
      }

      const { row, column, side } = computeSeatCoordinates(i, spec.seatLayout);

      matrix.push({
        seatNumber: i,
        row,
        column,
        side,
        status,
        isMine,
        lockedBy,
        isVendorHold,
        holdReason
      });
    }

    const occupiedCount = Math.max(
      bookedSeats.size,
      tour.bookings.reduce((sum, b) => sum + Number(b.seats || 1), 0)
    );
    const availableSeats = Math.max(0, sellableCapacity - occupiedCount);

    return {
      tourId,
      busCapacity: totalSeats,
      totalSeats,
      sellableCapacity,
      maxParticipants: sellableCapacity,
      vendorHoldCount,
      availableSeats,
      busType: spec.code,
      transportType: spec.code,
      vehicleLabel,
      seatLayout: spec.seatLayout,
      seats: matrix,
      matrix
    };
  }

  /**
   * 2. Qrup / Toplu Oturacaqların Atomik Kilidlənməsi (Batch Atomic Locking)
   * durationSeconds: minimum 60s, maksimum 600s (default 600s = 10 dəqiqə)
   */
  async lockSeats(tourId, seatNumbers, userId, durationSeconds = 600) {
    if (!Array.isArray(seatNumbers) || seatNumbers.length === 0) {
      throw ApiError.badRequest('Oturacaq nömrələri massiv şəklində daxil edilməlidir.');
    }

    const safeDuration = clampDuration(durationSeconds, 600);
    const parsedSeats = [];
    const seenSeats = new Set();
    for (const rawSeat of seatNumbers) {
      if (rawSeat === null || rawSeat === undefined || typeof rawSeat === 'boolean' || typeof rawSeat === 'object' || String(rawSeat).trim() === '') {
        throw ApiError.badRequest('Etibarlı oturacaq nömrəsi tapılmadı.');
      }
      const seatNum = Number(String(rawSeat).trim());
      if (!Number.isInteger(seatNum) || seatNum < 1) {
        throw ApiError.badRequest(`Oturacaq nömrəsi müsbət tam ədəd olmalıdır (${rawSeat}).`);
      }
      if (!seenSeats.has(seatNum)) {
        seenSeats.add(seatNum);
        parsedSeats.push(seatNum);
      }
    }
    if (parsedSeats.length === 0) {
      throw ApiError.badRequest('Etibarlı oturacaq nömrəsi tapılmadı.');
    }

    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      select: {
        id: true,
        type: true,
        transportType: true,
        busCapacity: true,
        maxParticipants: true,
        vendorHoldSeats: true
      }
    });
    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    const {
      busCapacity: totalSeats,
      validHolds
    } = resolveTourCapacity(tour);

    for (const seatNum of parsedSeats) {
      if (seatNum < 1 || seatNum > totalSeats) {
        throw ApiError.badRequest(`Oturacaq nömrəsi 1 ilə ${totalSeats} arasında olmalıdır (#${seatNum}).`);
      }
    }

    const vendorHoldSet = new Set(validHolds.map((h) => h.seatNumber));

    const existingBookings = await prisma.booking.findMany({
      where: {
        tourId,
        status: { in: OCCUPYING_BOOKING_STATUSES },
        deletedAt: null
      },
      select: { busSeatNumber: true, seats: true }
    });

    const bookedSeats = new Set();
    existingBookings.forEach((b) => {
      if (b.busSeatNumber) {
        b.busSeatNumber.split(',').forEach((s) => {
          const parsed = parseInt(s.trim(), 10);
          if (!isNaN(parsed)) bookedSeats.add(parsed);
        });
      }
    });

    const now = Date.now();
    const conflictedSeats = [];

    for (const seatNum of parsedSeats) {
      if (bookedSeats.has(seatNum)) {
        conflictedSeats.push({ seatNumber: seatNum, reason: 'ALREADY_BOOKED' });
        continue;
      }

      if (vendorHoldSet.has(seatNum)) {
        conflictedSeats.push({ seatNumber: seatNum, reason: 'VENDOR_HOLD' });
        continue;
      }

      const lockKey = `${tourId}:${seatNum}`;
      const lock = this.seatLocks.get(lockKey);
      if (lock && !lock.isVendorHold && lock.expiresAt > now && lock.userId !== userId) {
        conflictedSeats.push({ seatNumber: seatNum, reason: 'LOCKED_BY_OTHER_USER' });
      }
    }

    if (conflictedSeats.length > 0) {
      const conflictNums = conflictedSeats.map((c) => `#${c.seatNumber}`).join(', ');
      throw ApiError.conflict(`Seçilmiş oturacaqlardan bəziləri artıq məşğuldur: ${conflictNums}`);
    }

    const expiresAt = new Date(now + safeDuration * 1000);

    for (const seatNum of parsedSeats) {
      const lockKey = `${tourId}:${seatNum}`;
      this.seatLocks.set(lockKey, { userId, expiresAt: expiresAt.getTime() });
    }

    const broadcastCapacity = this._buildCapacityBroadcastPayload(tour, existingBookings);
    notificationsService.broadcastSeatLocked(tourId, parsedSeats, userId, expiresAt, {
      ...broadcastCapacity,
      isVendorHold: false,
      holdReason: null,
      lockedBy: userId
    });

    return {
      tourId,
      seatNumbers: parsedSeats,
      status: 'LOCKED',
      isMine: true,
      expiresAt,
      lockTimeRemaining: safeDuration
    };
  }

  async lockSeat(tourId, seatNumber, userId, durationSeconds = 600) {
    const res = await this.lockSeats(tourId, [seatNumber], userId, durationSeconds);
    return {
      tourId,
      seatNumber: res.seatNumbers[0],
      status: 'LOCKED',
      isMine: true,
      expiresAt: res.expiresAt,
      lockTimeRemaining: res.lockTimeRemaining
    };
  }

  /**
   * 3. Qrup / Toplu Oturacaq Kilidlərinin Azad Edilməsi
   */
  async releaseSeats(tourId, seatNumbers, userId) {
    if (!Array.isArray(seatNumbers) || seatNumbers.length === 0) {
      return { tourId, releasedSeats: [], status: 'NO_SEATS_SPECIFIED' };
    }

    const parsedSeats = seatNumbers.map((s) => parseInt(s, 10)).filter((n) => !isNaN(n) && n > 0);
    const released = [];

    for (const seatNum of parsedSeats) {
      const lockKey = `${tourId}:${seatNum}`;
      const lock = this.seatLocks.get(lockKey);

      if (lock && !lock.isVendorHold && (lock.userId === userId || lock.expiresAt <= Date.now())) {
        this.seatLocks.delete(lockKey);
        released.push(seatNum);
      }
    }

    if (released.length > 0) {
      const [tour, existingBookings] = await Promise.all([
        prisma.tour.findFirst({
          where: { id: tourId, deletedAt: null },
          select: {
            id: true,
            type: true,
            transportType: true,
            busCapacity: true,
            maxParticipants: true,
            vendorHoldSeats: true
          }
        }),
        prisma.booking.findMany({
          where: {
            tourId,
            status: { in: OCCUPYING_BOOKING_STATUSES },
            deletedAt: null
          },
          select: { busSeatNumber: true, seats: true }
        })
      ]);
      const broadcastCapacity = tour
        ? this._buildCapacityBroadcastPayload(tour, existingBookings)
        : {};
      notificationsService.broadcastSeatReleased(tourId, released, broadcastCapacity);
    }

    return {
      tourId,
      releasedSeats: released,
      status: released.length > 0 ? 'RELEASED' : 'NOT_LOCKED'
    };
  }

  async releaseSeat(tourId, seatNumber, userId) {
    const res = await this.releaseSeats(tourId, [seatNumber], userId);
    return {
      tourId,
      seatNumber: parseInt(seatNumber, 10),
      status: res.releasedSeats.length > 0 ? 'RELEASED' : 'NOT_LOCKED'
    };
  }

  /**
   * 4. Kilid Müddətini Uzatma (Heartbeat / Extend Lock)
   */
  async extendSeatLock(tourId, seatNumbers, userId, extensionSeconds = 600) {
    const safeExtension = clampDuration(extensionSeconds, 600);
    const parsedSeats = (Array.isArray(seatNumbers) ? seatNumbers : [seatNumbers])
      .map((s) => parseInt(s, 10))
      .filter((n) => !isNaN(n) && n > 0);

    const now = Date.now();
    const newExpiresAt = new Date(now + safeExtension * 1000);
    const extendedSeats = [];

    for (const seatNum of parsedSeats) {
      const lockKey = `${tourId}:${seatNum}`;
      const lock = this.seatLocks.get(lockKey);
      if (lock && lock.userId === userId) {
        lock.expiresAt = newExpiresAt.getTime();
        extendedSeats.push(seatNum);
      }
    }

    if (extendedSeats.length > 0) {
      notificationsService.broadcastSeatLocked(tourId, extendedSeats, userId, newExpiresAt);
    }

    return {
      tourId,
      extendedSeats,
      expiresAt: newExpiresAt,
      lockTimeRemaining: safeExtension,
      status: extendedSeats.length > 0 ? 'EXTENDED' : 'NOT_FOUND'
    };
  }

  /**
   * 5. Vendor Xidməti Yer Kilidləmə / Açma (Strict tour.companyId ownership verification)
   */
  async toggleVendorSeatLock(tourId, seatNumber, reason = 'Xidməti Yer', user = {}) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      select: {
        id: true,
        companyId: true,
        type: true,
        transportType: true,
        busCapacity: true,
        maxParticipants: true,
        vendorHoldSeats: true
      }
    });

    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    if (user?.role !== 'SuperAdmin' && (!user?.companyId || tour.companyId !== user.companyId)) {
      throw ApiError.forbidden('Bu turun oturacaqlarını kilidləmək üçün icazəniz yoxdur.');
    }

    const {
      busCapacity: physicalBusCapacity,
      validHolds: currentHolds,
      spec
    } = resolveTourCapacity(tour);
    const parsedSeat = parseInt(seatNumber, 10);
    if (isNaN(parsedSeat) || parsedSeat < 1 || parsedSeat > physicalBusCapacity) {
      throw ApiError.badRequest(`Oturacaq nömrəsi 1 ilə ${physicalBusCapacity} arasında olmalıdır.`);
    }

    const cleanReason = (reason && String(reason).trim()) || 'Xidməti Yer';

    const existingBookings = await prisma.booking.findMany({
      where: {
        tourId,
        status: { in: OCCUPYING_BOOKING_STATUSES },
        deletedAt: null
      },
      select: { busSeatNumber: true, seats: true }
    });

    const bookedSeats = new Set();
    let totalOccupiedSeats = 0;
    existingBookings.forEach((b) => {
      totalOccupiedSeats += Number(b.seats || 1);
      if (b.busSeatNumber) {
        b.busSeatNumber.split(',').forEach((s) => {
          const parsed = parseInt(s.trim(), 10);
          if (!isNaN(parsed)) bookedSeats.add(parsed);
        });
      }
    });

    const isCurrentlyHeld = currentHolds.some((h) => h.seatNumber === parsedSeat);
    const isNowHold = !isCurrentlyHeld;

    let updatedHolds;
    if (!isNowHold) {
      updatedHolds = currentHolds.filter((h) => h.seatNumber !== parsedSeat);
    } else {
      if (bookedSeats.has(parsedSeat)) {
        throw ApiError.conflict(`#${parsedSeat} nömrəli yer artıq sərnişin tərəfindən bron edilib, xidməti kilidləmə mümkün deyil.`);
      }

      if (physicalBusCapacity - (currentHolds.length + 1) <= 0) {
        throw ApiError.badRequest('Satışa çıxarıla bilən ən azı 1 oturacaq qalmalıdır.');
      }

      if (physicalBusCapacity - (currentHolds.length + 1) < totalOccupiedSeats) {
        throw ApiError.conflict(
          `Xidməti bloklama mümkün deyil: mövcud rezervasiyalar (${totalOccupiedSeats} yer) üçün kifayət qədər satış tutumu qalmır.`
        );
      }

      updatedHolds = normalizeVendorHoldSeats(
        [
          ...currentHolds,
          {
            seatNumber: parsedSeat,
            reason: cleanReason,
            userId: user.id || 'vendor',
            lockedAt: new Date().toISOString()
          }
        ],
        { maxCapacity: physicalBusCapacity, strict: false }
      );
    }

    const vendorHoldCount = updatedHolds.length;
    const sellableCapacity = Math.max(0, physicalBusCapacity - vendorHoldCount);

    await prisma.tour.update({
      where: { id: tourId },
      data: {
        vendorHoldSeats: updatedHolds.length > 0 ? JSON.stringify(updatedHolds) : null,
        busCapacity: physicalBusCapacity,
        maxParticipants: sellableCapacity
      }
    });

    cacheService.clear();

    const lockKey = `${tourId}:${parsedSeat}`;
    this.seatLocks.delete(lockKey);

    const bookedCount = Math.max(bookedSeats.size, totalOccupiedSeats);
    const availableSeats = Math.max(0, sellableCapacity - bookedCount);
    const vehicleLabel = formatVehicleDisplayName(spec, sellableCapacity);

    const socketCapacityPayload = {
      busCapacity: physicalBusCapacity,
      sellableCapacity,
      maxParticipants: sellableCapacity,
      availableSeats,
      vendorHoldCount,
      vehicleLabel
    };

    if (isNowHold) {
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      notificationsService.broadcastSeatLocked(tourId, [parsedSeat], 'VENDOR', expiresAt, {
        ...socketCapacityPayload,
        isVendorHold: true,
        holdReason: cleanReason,
        lockedBy: 'VENDOR'
      });
    } else {
      notificationsService.broadcastSeatReleased(tourId, [parsedSeat], {
        ...socketCapacityPayload,
        isVendorHold: false,
        holdReason: null
      });
    }

    const message = isNowHold
      ? `#${parsedSeat} nömrəli yer xidməti kilidləndi (${cleanReason}).`
      : `#${parsedSeat} nömrəli yer kiliddən azad edildi.`;

    return {
      tourId,
      seatNumber: parsedSeat,
      status: isNowHold ? 'LOCKED' : 'AVAILABLE',
      isVendorHold: isNowHold,
      reason: isNowHold ? cleanReason : null,
      busCapacity: physicalBusCapacity,
      maxParticipants: sellableCapacity,
      capacity: sellableCapacity,
      sellableCapacity,
      availableSeats,
      vendorHoldCount,
      bookedCount,
      busType: spec.code,
      transportType: spec.code,
      vehicleLabel,
      seatLayout: spec.seatLayout,
      message
    };
  }
}

export const seatService = new SeatService();
export default seatService;
