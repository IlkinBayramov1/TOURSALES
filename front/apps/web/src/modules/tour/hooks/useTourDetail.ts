'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Tour,
  VendorHoldSeatItem,
  formatVehicleDisplayName,
  resolveVehicleSpec,
} from '@toursales/types';
import { tourApi } from '../api/tourApi';
import {
  webSocketService,
  SeatLockedEvent,
  SeatReleasedEvent,
} from '../../../shared/services/webSocketService';

type TourSeatSocketPayload = {
  tourId: string;
  seatNumbers?: number[];
  lockedBy?: string;
  expiresAt?: string;
  isVendorHold?: boolean;
  holdReason?: string;
  availableSeats?: number;
  sellableCapacity?: number;
  capacity?: number;
  maxParticipants?: number;
  vendorHoldCount?: number;
  busCapacity?: number;
  busType?: string;
  transportType?: string;
  vehicleLabel?: string;
};

const resolveEffectiveVehicleLabel = (
  tour: Tour,
  sellableCapacity: number,
  vendorHoldCount: number,
  busCap: number,
  overrideLabel?: string,
  overrideTransport?: string,
  overrideBusType?: string
): string => {
  const effectiveTransport = overrideTransport ?? tour.transportType;
  const effectiveBusType = overrideBusType ?? tour.busType;
  const isGenericTransport =
    !effectiveTransport ||
    ['bus', 'flight'].includes(effectiveTransport.trim().toLowerCase());
  const rawTransport = !isGenericTransport
    ? effectiveTransport
    : busCap > 0
    ? undefined
    : effectiveBusType;
  const vehicleSpec = resolveVehicleSpec(rawTransport, busCap || sellableCapacity);
  const computedLabel = formatVehicleDisplayName(vehicleSpec, sellableCapacity);
  const candidate = overrideLabel ?? tour.vehicleLabel;

  const isStaleFullLabel =
    vendorHoldCount > 0 &&
    sellableCapacity < busCap &&
    typeof candidate === 'string' &&
    candidate.includes(`${busCap} Yer`);

  if (typeof candidate === 'string' && candidate.trim() && !isStaleFullLabel) {
    return candidate;
  }
  return computedLabel;
};

const normalizeFetchedTour = (data: Tour): Tour => {
  if (!data || data.type === 'FOREIGN') return data;
  const vendorHoldCount =
    data.vendorHoldCount ??
    (Array.isArray(data.vendorHoldSeats) ? data.vendorHoldSeats.length : 0);
  const rawCap = data.capacity ?? data.maxParticipants;
  const busCap =
    data.busCapacity && data.busCapacity > 0
      ? data.busCapacity
      : rawCap !== undefined
      ? rawCap + vendorHoldCount
      : 48;
  const sellableCapacity =
    data.busCapacity && data.busCapacity > 0
      ? Math.max(0, data.busCapacity - vendorHoldCount)
      : (rawCap ?? Math.max(0, busCap - vendorHoldCount));
  const vehicleLabel = resolveEffectiveVehicleLabel(
    data,
    sellableCapacity,
    vendorHoldCount,
    busCap
  );

  return {
    ...data,
    busCapacity: busCap,
    capacity: sellableCapacity,
    maxParticipants: sellableCapacity,
    vendorHoldCount,
    vehicleLabel,
  };
};

export const useTourDetail = (tourId?: string, initialTour?: Tour | null) => {
  const [tour, setTour] = useState<Tour | null>(() =>
    initialTour ? normalizeFetchedTour(initialTour) : null
  );
  const [loading, setLoading] = useState<boolean>(() => !initialTour);
  const [error, setError] = useState<string | null>(null);
  const tempLockedSeatsRef = useRef<Set<number>>(new Set());
  const hasInitialTourRef = useRef<boolean>(Boolean(initialTour));

  const fetchTour = useCallback(async () => {
    if (!tourId) return;
    if (!hasInitialTourRef.current) {
      setLoading(true);
    }
    setError(null);
    tempLockedSeatsRef.current.clear();
    try {
      const data = await tourApi.getTourById(tourId);
      setTour(data ? normalizeFetchedTour(data) : data);
      hasInitialTourRef.current = Boolean(data);
    } catch (err: any) {
      if (!hasInitialTourRef.current) {
        setError(err?.message || 'Tur məlumatları yüklənərkən xəta baş verdi');
      }
    } finally {
      setLoading(false);
    }
  }, [tourId]);

  useEffect(() => {
    fetchTour();
  }, [fetchTour]);

  useEffect(() => {
    if (!tourId) return;

    webSocketService.connect(webSocketService.getCurrentUserId());
    webSocketService.joinTour(tourId);

    const unsubLock = webSocketService.onSeatsLocked((raw: SeatLockedEvent) => {
      const data = raw as TourSeatSocketPayload;
      if (data.tourId !== tourId) return;

      const seatNumbers = Array.isArray(data.seatNumbers) ? data.seatNumbers : [];
      const isVendorHold = Boolean(data.isVendorHold || data.lockedBy === 'VENDOR');

      setTour((prev) => {
        if (!prev) return prev;

        if (prev.type === 'FOREIGN') {
          const nextCapacity =
            data.sellableCapacity ?? data.capacity ?? data.maxParticipants ?? prev.capacity;
          return {
            ...prev,
            availableSeats:
              typeof data.availableSeats === 'number' ? data.availableSeats : prev.availableSeats,
            capacity: nextCapacity,
            maxParticipants:
              data.maxParticipants ?? data.sellableCapacity ?? prev.maxParticipants,
            vendorHoldCount:
              typeof data.vendorHoldCount === 'number'
                ? data.vendorHoldCount
                : prev.vendorHoldCount,
            vehicleLabel: data.vehicleLabel || prev.vehicleLabel,
          };
        }

        const existingHolds: VendorHoldSeatItem[] = Array.isArray(prev.vendorHoldSeats)
          ? prev.vendorHoldSeats
          : [];
        const prevHoldCount = prev.vendorHoldCount ?? existingHolds.length;
        const prevRawCapacity = prev.capacity ?? prev.maxParticipants;
        const busCap =
          data.busCapacity ??
          (prev.busCapacity && prev.busCapacity > 0
            ? prev.busCapacity
            : prevRawCapacity !== undefined
            ? prevRawCapacity + prevHoldCount
            : 48);

        let nextHolds = existingHolds;
        let nextVendorHoldCount = prevHoldCount;
        let availableDelta = 0;

        if (isVendorHold) {
          const existingNums = new Set(existingHolds.map((h) => h.seatNumber));
          const addedHolds: VendorHoldSeatItem[] = seatNumbers
            .filter((n) => !existingNums.has(n))
            .map((n) => ({
              seatNumber: n,
              reason: data.holdReason || 'Xidməti Yer',
              userId: data.lockedBy || 'VENDOR',
              lockedAt: new Date().toISOString(),
            }));
          nextHolds = [...existingHolds, ...addedHolds];
          nextVendorHoldCount =
            typeof data.vendorHoldCount === 'number'
              ? data.vendorHoldCount
              : Array.isArray(prev.vendorHoldSeats)
              ? nextHolds.length
              : prevHoldCount + addedHolds.length;
          for (const n of seatNumbers) {
            tempLockedSeatsRef.current.delete(n);
          }
          availableDelta = -addedHolds.length;
        } else {
          const holdSet = new Set(existingHolds.map((h) => h.seatNumber));
          let newlyTempLocked = 0;
          for (const n of seatNumbers) {
            if (!holdSet.has(n) && !tempLockedSeatsRef.current.has(n)) {
              tempLockedSeatsRef.current.add(n);
              newlyTempLocked++;
            }
          }
          nextVendorHoldCount =
            typeof data.vendorHoldCount === 'number' ? data.vendorHoldCount : prevHoldCount;
          availableDelta = -newlyTempLocked;
        }

        const nextSellableCapacity =
          typeof data.sellableCapacity === 'number'
            ? data.sellableCapacity
            : typeof data.capacity === 'number'
            ? data.capacity
            : typeof data.maxParticipants === 'number'
            ? data.maxParticipants
            : Math.max(0, busCap - nextVendorHoldCount);

        const maxAvailable = Math.max(0, nextSellableCapacity - (prev.soldSeats ?? 0));
        const nextAvailableSeats =
          typeof data.availableSeats === 'number'
            ? data.availableSeats
            : Math.min(
                maxAvailable,
                Math.max(0, (prev.availableSeats ?? maxAvailable) + availableDelta)
              );

        const nextVehicleLabel = resolveEffectiveVehicleLabel(
          prev,
          nextSellableCapacity,
          nextVendorHoldCount,
          busCap,
          data.vehicleLabel,
          data.transportType,
          data.busType
        );

        return {
          ...prev,
          busCapacity: busCap,
          capacity: nextSellableCapacity,
          maxParticipants: nextSellableCapacity,
          vendorHoldCount: nextVendorHoldCount,
          vendorHoldSeats: nextHolds,
          availableSeats: nextAvailableSeats,
          vehicleLabel: nextVehicleLabel,
        };
      });
    });

    const unsubRelease = webSocketService.onSeatsReleased((raw: SeatReleasedEvent) => {
      const data = raw as TourSeatSocketPayload;
      if (data.tourId !== tourId) return;

      const seatNumbers = Array.isArray(data.seatNumbers) ? data.seatNumbers : [];
      const releaseSet = new Set(seatNumbers);

      setTour((prev) => {
        if (!prev) return prev;

        if (prev.type === 'FOREIGN') {
          const nextCapacity =
            data.sellableCapacity ?? data.capacity ?? data.maxParticipants ?? prev.capacity;
          return {
            ...prev,
            availableSeats:
              typeof data.availableSeats === 'number' ? data.availableSeats : prev.availableSeats,
            capacity: nextCapacity,
            maxParticipants:
              data.maxParticipants ?? data.sellableCapacity ?? prev.maxParticipants,
            vendorHoldCount:
              typeof data.vendorHoldCount === 'number'
                ? data.vendorHoldCount
                : prev.vendorHoldCount,
            vehicleLabel: data.vehicleLabel || prev.vehicleLabel,
          };
        }

        const existingHolds: VendorHoldSeatItem[] = Array.isArray(prev.vendorHoldSeats)
          ? prev.vendorHoldSeats
          : [];
        const prevHoldCount = prev.vendorHoldCount ?? existingHolds.length;
        const prevRawCapacity = prev.capacity ?? prev.maxParticipants;
        const busCap =
          data.busCapacity ??
          (prev.busCapacity && prev.busCapacity > 0
            ? prev.busCapacity
            : prevRawCapacity !== undefined
            ? prevRawCapacity + prevHoldCount
            : 48);

        const releasedHoldCount = existingHolds.filter((h) =>
          releaseSet.has(h.seatNumber)
        ).length;
        const nextHolds = existingHolds.filter((h) => !releaseSet.has(h.seatNumber));

        let releasedTempCount = 0;
        for (const n of seatNumbers) {
          if (tempLockedSeatsRef.current.has(n)) {
            tempLockedSeatsRef.current.delete(n);
            releasedTempCount++;
          }
        }

        const nextVendorHoldCount =
          typeof data.vendorHoldCount === 'number'
            ? data.vendorHoldCount
            : Array.isArray(prev.vendorHoldSeats)
            ? nextHolds.length
            : Math.max(0, prevHoldCount - releasedHoldCount);

        const nextSellableCapacity =
          typeof data.sellableCapacity === 'number'
            ? data.sellableCapacity
            : typeof data.capacity === 'number'
            ? data.capacity
            : typeof data.maxParticipants === 'number'
            ? data.maxParticipants
            : Math.max(0, busCap - nextVendorHoldCount);

        const maxAvailable = Math.max(0, nextSellableCapacity - (prev.soldSeats ?? 0));
        const nextAvailableSeats =
          typeof data.availableSeats === 'number'
            ? data.availableSeats
            : Math.min(
                maxAvailable,
                Math.max(
                  0,
                  (prev.availableSeats ?? maxAvailable) + releasedHoldCount + releasedTempCount
                )
              );

        const nextVehicleLabel = resolveEffectiveVehicleLabel(
          prev,
          nextSellableCapacity,
          nextVendorHoldCount,
          busCap,
          data.vehicleLabel,
          data.transportType,
          data.busType
        );

        return {
          ...prev,
          busCapacity: busCap,
          capacity: nextSellableCapacity,
          maxParticipants: nextSellableCapacity,
          vendorHoldCount: nextVendorHoldCount,
          vendorHoldSeats: nextHolds,
          availableSeats: nextAvailableSeats,
          vehicleLabel: nextVehicleLabel,
        };
      });
    });

    return () => {
      unsubLock();
      unsubRelease();
      webSocketService.leaveTour(tourId);
    };
  }, [tourId]);

  return { tour, loading, error, refetch: fetchTour };
};
