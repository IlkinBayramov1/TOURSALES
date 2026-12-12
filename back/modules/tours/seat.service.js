import prisma from '../../config/db.js';
import ApiError from '../../core/api.error.js';
import cacheService from '../../utils/cache.js';
import notificationsService from '../notifications/notifications.service.js';

export function parseVendorHoldSeats(raw) {
  if (!raw) return [];

  let parsed = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(parsed)) return [];

  const deduped = new Map();
  for (const item of parsed) {
    const rawSeat = typeof item === 'object' && item !== null ? item.seatNumber : item;
    const seatNumber = parseInt(rawSeat, 10);
    if (!Number.isInteger(seatNumber) || seatNumber <= 0) continue;

    const reason =
      (typeof item === 'object' && item !== null && item.reason
        ? String(item.reason).trim()
        : '') || 'Xidməti Yer';

    const entry = { seatNumber, reason };
    if (typeof item === 'object' && item !== null) {
      if (item.userId !== undefined && item.userId !== null && String(item.userId).trim() !== '') {
        entry.userId = String(item.userId);
      }
      if (item.lockedAt !== undefined && item.lockedAt !== null && String(item.lockedAt).trim() !== '') {
        entry.lockedAt = String(item.lockedAt);
      }
    }

    deduped.set(seatNumber, entry);
  }

  return Array.from(deduped.values());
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

  // 1. Tur üçün avtobus oturacaq matrisinin alınması (raw userId/IP heç vaxt ifşa olunmur)
  async getSeatMatrix(tourId, currentUserId = null) {
    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      include: { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] }, deletedAt: null } } }
    });

    if (!tour) throw ApiError.notFound('Tur tapılmadı.');

    const totalSeats = tour.busCapacity || tour.maxParticipants || (tour.type === 'DOMESTIC' ? 48 : 30);

    const vendorHoldSeats = parseVendorHoldSeats(tour.vendorHoldSeats).filter(
      (h) => h.seatNumber >= 1 && h.seatNumber <= totalSeats
    );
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

      matrix.push({
        seatNumber: i,
        row: Math.ceil(i / 4),
        column: ((i - 1) % 4) + 1,
        status,
        isMine,
        lockedBy,
        isVendorHold,
        holdReason
      });
    }

    const vendorHoldCount = vendorHoldSeats.length;
    const sellableCapacity = Math.max(0, totalSeats - vendorHoldCount);
    const availableSeats = matrix.filter((s) => s.status === 'AVAILABLE').length;
    const busType = totalSeats <= 20 ? 'SPRINTER' : 'STANDARD_48';

    return {
      tourId,
      busCapacity: totalSeats,
      totalSeats,
      sellableCapacity,
      maxParticipants: sellableCapacity,
      vendorHoldCount,
      availableSeats,
      busType,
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
    const parsedSeats = [...new Set(
      seatNumbers.map((s) => parseInt(s, 10)).filter((n) => !isNaN(n) && n > 0)
    )];
    if (parsedSeats.length === 0) {
      throw ApiError.badRequest('Etibarlı oturacaq nömrəsi tapılmadı.');
    }

    const tour = await prisma.tour.findFirst({
      where: { id: tourId, deletedAt: null },
      select: { id: true, vendorHoldSeats: true }
    });
    if (!tour) {
      throw ApiError.notFound('Tur tapılmadı.');
    }

    const vendorHoldSet = new Set(parseVendorHoldSeats(tour.vendorHoldSeats).map((h) => h.seatNumber));

    const existingBookings = await prisma.booking.findMany({
      where: {
        tourId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        deletedAt: null
      },
      select: { busSeatNumber: true }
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

    notificationsService.broadcastSeatLocked(tourId, parsedSeats, userId, expiresAt);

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
      notificationsService.broadcastSeatReleased(tourId, released);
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

    const physicalBusCapacity = tour.busCapacity || tour.maxParticipants || (tour.type === 'DOMESTIC' ? 48 : 30);
    const parsedSeat = parseInt(seatNumber, 10);
    if (isNaN(parsedSeat) || parsedSeat < 1 || parsedSeat > physicalBusCapacity) {
      throw ApiError.badRequest(`Oturacaq nömrəsi 1 ilə ${physicalBusCapacity} arasında olmalıdır.`);
    }

    const cleanReason = (reason && String(reason).trim()) || 'Xidməti Yer';

    const existingBookings = await prisma.booking.findMany({
      where: {
        tourId,
        status: { in: ['CONFIRMED', 'PENDING'] },
        deletedAt: null
      },
      select: { busSeatNumber: true }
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

    const currentHolds = parseVendorHoldSeats(tour.vendorHoldSeats).filter(
      (h) => h.seatNumber >= 1 && h.seatNumber <= physicalBusCapacity
    );
    const isCurrentlyHeld = currentHolds.some((h) => h.seatNumber === parsedSeat);
    const isNowHold = !isCurrentlyHeld;

    let updatedHolds;
    if (!isNowHold) {
      updatedHolds = currentHolds.filter((h) => h.seatNumber !== parsedSeat);
    } else {
      if (bookedSeats.has(parsedSeat)) {
        throw ApiError.conflict(`#${parsedSeat} nömrəli yer artıq sərnişin tərəfindən bron edilib, xidməti kilidləmə mümkün deyil.`);
      }

      updatedHolds = [
        ...currentHolds,
        {
          seatNumber: parsedSeat,
          reason: cleanReason,
          userId: user.id || 'vendor',
          lockedAt: new Date().toISOString()
        }
      ];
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

    if (isNowHold) {
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      notificationsService.broadcastSeatLocked(tourId, [parsedSeat], 'VENDOR', expiresAt, {
        isVendorHold: true,
        holdReason: cleanReason
      });
    } else {
      notificationsService.broadcastSeatReleased(tourId, [parsedSeat]);
    }

    const bookedCount = bookedSeats.size;
    const availableSeats = Math.max(0, sellableCapacity - bookedCount);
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
      availableSeats,
      vendorHoldCount,
      bookedCount,
      message
    };
  }
}

export const seatService = new SeatService();
export default seatService;
