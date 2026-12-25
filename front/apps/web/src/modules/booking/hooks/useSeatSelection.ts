'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  SeatMatrix,
  BusSeat,
  formatVehicleDisplayName,
  resolveVehicleSpec,
} from '@toursales/types';
import { bookingApi } from '../api/bookingApi';
import { useToast } from '../../../shared/context/ToastContext';
import { webSocketService, SeatLockedEvent, SeatReleasedEvent } from '../../../shared/services/webSocketService';
import { useAuth } from '../../../shared/context/AuthContext';

type SeatSocketAuthoritativeFields = {
  availableSeats?: number;
  sellableCapacity?: number;
  maxParticipants?: number;
  capacity?: number;
  vendorHoldCount?: number;
  busCapacity?: number;
  totalSeats?: number;
  busType?: string;
  transportType?: string;
  vehicleLabel?: string;
};

type SeatLockedSocketPayload = SeatLockedEvent & SeatSocketAuthoritativeFields;
type SeatReleasedSocketPayload = SeatReleasedEvent & SeatSocketAuthoritativeFields;

const buildSyncedSeatMatrix = (
  base: SeatMatrix,
  nextSeats: BusSeat[],
  overrides?: SeatSocketAuthoritativeFields
): SeatMatrix => {
  const totalSeats =
    overrides?.totalSeats ??
    overrides?.busCapacity ??
    base.totalSeats ??
    base.busCapacity ??
    nextSeats.length;

  const computedVendorHoldCount = nextSeats.filter(
    (s: BusSeat) => s.status === 'LOCKED' && Boolean(s.isVendorHold)
  ).length;
  const vendorHoldCount =
    typeof overrides?.vendorHoldCount === 'number'
      ? overrides.vendorHoldCount
      : computedVendorHoldCount;

  const sellableCapacity =
    typeof overrides?.sellableCapacity === 'number'
      ? overrides.sellableCapacity
      : typeof overrides?.maxParticipants === 'number'
      ? overrides.maxParticipants
      : typeof overrides?.capacity === 'number'
      ? overrides.capacity
      : Math.max(0, totalSeats - vendorHoldCount);

  const computedAvailableSeats = nextSeats.filter(
    (s: BusSeat) => s.status === 'AVAILABLE'
  ).length;
  const availableSeats =
    typeof overrides?.availableSeats === 'number'
      ? overrides.availableSeats
      : computedAvailableSeats;

  const transportType = overrides?.transportType ?? base.transportType;
  const busType = overrides?.busType ?? base.busType;
  const hasSpecificTransport = Boolean(
    transportType && !['bus', 'flight'].includes(transportType.trim().toLowerCase())
  );
  const isLegacyGenericBusType =
    !hasSpecificTransport &&
    busType === 'STANDARD_48' &&
    totalSeats > 0 &&
    totalSeats <= 35;
  const rawVehicleType = hasSpecificTransport
    ? transportType
    : isLegacyGenericBusType
    ? undefined
    : busType || transportType;
  const vehicleSpec = resolveVehicleSpec(rawVehicleType, totalSeats);

  const computedVehicleLabel = formatVehicleDisplayName(vehicleSpec, sellableCapacity);
  const rawLabel = overrides ? overrides.vehicleLabel : base.vehicleLabel;
  const isStaleFullCapacityLabel =
    vendorHoldCount > 0 &&
    sellableCapacity < totalSeats &&
    typeof rawLabel === 'string' &&
    rawLabel.includes(`${totalSeats} Yer`);
  const vehicleLabel =
    typeof rawLabel === 'string' && rawLabel.trim() && !isStaleFullCapacityLabel
      ? rawLabel
      : computedVehicleLabel;

  return {
    ...base,
    busType: busType || base.busType,
    transportType: transportType ?? base.transportType,
    totalSeats,
    busCapacity: overrides?.busCapacity ?? base.busCapacity ?? totalSeats,
    seats: nextSeats,
    vendorHoldCount,
    sellableCapacity,
    availableSeats,
    vehicleLabel,
  };
};

export const useSeatSelection = (tourId: string) => {
  const [seatMatrix, setSeatMatrix] = useState<SeatMatrix | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [lockTimeRemaining, setLockTimeRemaining] = useState<number>(600); // 10 minutes in seconds (Master Plan)
  const [isSocketConnected, setIsSocketConnected] = useState<boolean>(webSocketService.isConnected());
  const { warning, error: toastError, success } = useToast();
  const { user } = useAuth();

  const selectedSeatsRef = useRef<number[]>([]);
  selectedSeatsRef.current = selectedSeats;

  const currentUserId = user?.id || webSocketService.getCurrentUserId();

  const fetchSeats = useCallback(async () => {
    if (!tourId) return;
    try {
      const data = await bookingApi.getSeats(tourId);
      if (data) {
        const seats = data.seats || (data as any).matrix || [];
        setSeatMatrix(buildSyncedSeatMatrix(data, seats));
      }
    } catch (err: any) {
      toastError(err?.message || 'Oturacaq planı yüklənərkən xəta baş verdi');
    } finally {
      setLoading(false);
    }
  }, [tourId, toastError]);

  useEffect(() => {
    fetchSeats();
  }, [fetchSeats]);

  // Connect & Join Tour Socket Room for Real-Time Manifest Sync
  useEffect(() => {
    if (!tourId) return;

    webSocketService.connect(currentUserId);
    webSocketService.joinTour(tourId);
    setIsSocketConnected(webSocketService.isConnected());

    // Listen to real-time seat locks from other clients or vendor dashboard
    const unsubLock = webSocketService.onSeatsLocked((data: SeatLockedEvent) => {
      const payload = data as SeatLockedSocketPayload;
      if (payload.tourId !== tourId) return;

      const lockedNumbers = Array.isArray(payload.seatNumbers) ? payload.seatNumbers : [];
      const isLockedByMe = Boolean(payload.lockedBy && payload.lockedBy === currentUserId);
      const isVendorHold = Boolean(payload.isVendorHold || payload.lockedBy === 'VENDOR');

      setSeatMatrix((prev) => {
        if (!prev) return prev;
        const currentSeats = prev.seats || (prev as any).matrix || [];
        const updated = currentSeats.map((s: BusSeat) => {
          if (lockedNumbers.includes(s.seatNumber)) {
            return {
              ...s,
              status: 'LOCKED' as const,
              isMine: isLockedByMe,
              lockedBy: payload.lockedBy,
              lockExpiresAt: payload.expiresAt,
              isVendorHold,
              holdReason: payload.holdReason,
            };
          }
          return s;
        });

        return buildSyncedSeatMatrix(prev, updated, payload);
      });

      // Conflict detection: If locked by someone else and current user had it selected
      if (!isLockedByMe) {
        const mySelected = selectedSeatsRef.current;
        const conflicts = mySelected.filter((s) => lockedNumbers.includes(s));
        if (conflicts.length > 0) {
          warning(
            `Seçdiyiniz #${conflicts.join(', #')} nömrəli yer başqa istifadəçi və ya agentlik tərəfindən rezerv edildi.`,
            'Yer məşğul edildi'
          );
          setSelectedSeats((prev) => prev.filter((s) => !conflicts.includes(s)));
        }
      }
    });

    // Listen to real-time seat releases
    const unsubRelease = webSocketService.onSeatsReleased((data: SeatReleasedEvent) => {
      const payload = data as SeatReleasedSocketPayload;
      if (payload.tourId !== tourId) return;

      const releasedNumbers = Array.isArray(payload.seatNumbers) ? payload.seatNumbers : [];

      setSeatMatrix((prev) => {
        if (!prev) return prev;
        const currentSeats = prev.seats || (prev as any).matrix || [];
        const updated = currentSeats.map((s: BusSeat) => {
          if (releasedNumbers.includes(s.seatNumber)) {
            return {
              ...s,
              status: 'AVAILABLE' as const,
              isMine: false,
              lockedBy: undefined,
              lockExpiresAt: undefined,
              isVendorHold: false,
              holdReason: undefined,
            };
          }
          return s;
        });

        return buildSyncedSeatMatrix(prev, updated, payload);
      });
    });

    return () => {
      unsubLock();
      unsubRelease();
      webSocketService.leaveTour(tourId);
    };
  }, [tourId, currentUserId, warning]);

  // 10-minute Lock timer countdown
  useEffect(() => {
    if (selectedSeats.length === 0) {
      setLockTimeRemaining(600);
      return;
    }

    const timer = setInterval(() => {
      setLockTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          warning('Oturacaqların 10 dəqiqəlik rezervasiya müddəti bitdi. Zəhmət olmasa yenidən seçin.', 'Müddət bitdi');
          setSelectedSeats([]);
          fetchSeats();
          return 600;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [selectedSeats.length, fetchSeats, warning]);

  const toggleSeat = async (seatNumber: number) => {
    if (selectedSeats.includes(seatNumber)) {
      // Deselect
      const updated = selectedSeats.filter((s) => s !== seatNumber);
      setSelectedSeats(updated);
      try {
        await bookingApi.releaseSeat(tourId, [seatNumber]);
      } catch {
        // ignore
      }
    } else {
      // Maximum 8 seats per booking
      if (selectedSeats.length >= 8) {
        warning('Bir sifarişdə ən çox 8 yer seçə bilərsiniz');
        return;
      }

      const updated = [...selectedSeats, seatNumber];
      setSelectedSeats(updated);
      setLockTimeRemaining(600); // 10 minutes

      try {
        await bookingApi.lockSeat(tourId, [seatNumber]);
      } catch (err: any) {
        // Rollback optimistic selection if another user or vendor grabbed it
        setSelectedSeats(selectedSeats.filter((s) => s !== seatNumber));
        toastError(err?.message || 'Bu yer artıq başqa müştəri tərəfindən seçilib');
        fetchSeats();
      }
    }
  };

  const extendLock = async () => {
    if (selectedSeats.length === 0) return;
    try {
      await bookingApi.extendSeatLock(tourId, selectedSeats, 600);
      setLockTimeRemaining(600);
      success('Rezervasiya müddəti 10 dəqiqə uzadıldı');
    } catch (err: any) {
      toastError(err?.message || 'Müddət uzadıla bilmədi');
    }
  };

  return {
    seatMatrix,
    selectedSeats,
    toggleSeat,
    extendLock,
    loading,
    lockTimeRemaining,
    isSocketConnected,
    refetchSeats: fetchSeats,
  };
};
