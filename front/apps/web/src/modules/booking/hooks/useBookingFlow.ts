'use client';

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { PassengerInfo, PriceCalculationResult, Tour } from '@toursales/types';
import { bookingApi } from '../api/bookingApi';
import { parseApiError } from '../../../shared/api/errorHandler';
import {
  getCheapestHotelOption,
  getCheapestPackage,
  getPackageEffectivePrice,
  getPackageInclusions,
  getSortedHotelOptions,
  getSortedPackages,
  hotelOptionToPackage,
  isForeignHotelSelectionTour,
  isPackageTour,
  resolveSelectedHotelOption,
  resolveSelectedPackage,
} from '@/modules/tour/utils/packageHelpers';

export const useBookingFlow = (
  tour: Tour | null,
  externalSeats?: number[],
  initialPaxCount: number = 1,
  initialPromoCode: string = '',
  initialPackageId: string = ''
) => {
  const isForeign = tour?.type === 'FOREIGN';
  const [step, setStep] = useState<number>(1); // Domestic: 1: Seats, 2: Passengers. Foreign: 1: Passengers
  const [internalSeats, setInternalSeats] = useState<number[]>([]);
  const selectedSeats = externalSeats !== undefined ? externalSeats : internalSeats;
  const setSelectedSeats = setInternalSeats;

  const [foreignPaxCount, setForeignPaxCount] = useState<number>(Math.max(1, initialPaxCount || 1));
  const [passengers, setPassengers] = useState<PassengerInfo[]>([]);
  const [promoCode, setPromoCode] = useState<string>(initialPromoCode);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState<string>(initialPackageId || '');
  const [priceBreakdown, setPriceBreakdown] = useState<PriceCalculationResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const prevInitialPkgIdRef = useRef<string>(initialPackageId || '');

  const isPackagesMode = isPackageTour(tour);
  const isForeignHotelsMode = isForeignHotelSelectionTour(tour);
  const packages = useMemo(() => getSortedPackages(tour), [tour]);
  const hotelOptions = useMemo(() => getSortedHotelOptions(tour), [tour]);

  useEffect(() => {
    const initialChanged = prevInitialPkgIdRef.current !== (initialPackageId || '');
    prevInitialPkgIdRef.current = initialPackageId || '';

    if (isPackagesMode && packages.length > 0) {
      setSelectedPackageId((prev) => {
        if (initialChanged && initialPackageId && packages.some((p) => p.id === initialPackageId)) {
          return initialPackageId;
        }
        if (prev && packages.some((p) => p.id === prev)) {
          return prev;
        }
        if (initialPackageId && packages.some((p) => p.id === initialPackageId)) {
          return initialPackageId;
        }
        return getCheapestPackage(packages)?.id || packages[0].id;
      });
      return;
    }

    if (isForeignHotelsMode && hotelOptions.length > 0) {
      setSelectedPackageId((prev) => {
        if (initialChanged && initialPackageId && hotelOptions.some((h) => h.id === initialPackageId)) {
          return initialPackageId;
        }
        if (prev && hotelOptions.some((h) => h.id === prev)) {
          return prev;
        }
        if (initialPackageId && hotelOptions.some((h) => h.id === initialPackageId)) {
          return initialPackageId;
        }
        return getCheapestHotelOption(hotelOptions)?.id || hotelOptions[0].id;
      });
      return;
    }

    setSelectedPackageId('');
  }, [isPackagesMode, isForeignHotelsMode, packages, hotelOptions, initialPackageId]);

  const selectedPackage = useMemo(
    () => (isPackagesMode ? resolveSelectedPackage(tour, selectedPackageId) : null),
    [isPackagesMode, tour, selectedPackageId]
  );

  const selectedHotel = useMemo(
    () => (isForeignHotelsMode ? resolveSelectedHotelOption(tour, selectedPackageId) : null),
    [isForeignHotelsMode, tour, selectedPackageId]
  );

  useEffect(() => {
    if (initialPromoCode) {
      setPromoCode(initialPromoCode);
    }
  }, [initialPromoCode]);

  // Sync initialPaxCount when changed
  useEffect(() => {
    if (isForeign && initialPaxCount > 0) {
      setForeignPaxCount((prev) => (prev !== initialPaxCount ? initialPaxCount : prev));
    }
  }, [isForeign, initialPaxCount]);

  // Auto initialize passenger form when seats change (DOMESTIC) or paxCount changes (FOREIGN)
  useEffect(() => {
    if (isForeign) {
      setPassengers((prev) => {
        const count = Math.max(1, foreignPaxCount);
        const list: PassengerInfo[] = [];
        for (let i = 1; i <= count; i++) {
          const existing = prev.find((p) => p.seatNumber === i);
          list.push(
            existing || {
              seatNumber: i,
              fullName: '',
              phone: '',
              idNumber: '',
              finCode: '',
              passportNumber: '',
              passportUrl: '',
              birthDate: '',
              gender: undefined,
              emergencyPhone: '',
              notes: '',
            }
          );
        }
        return list;
      });
    } else {
      setPassengers((prev) => {
        return selectedSeats.map((seatNum) => {
          const existing = prev.find((p) => p.seatNumber === seatNum);
          return (
            existing || {
              seatNumber: seatNum,
              fullName: '',
              phone: '',
              idNumber: '',
              finCode: '',
              passportNumber: '',
              passportUrl: '',
              birthDate: '',
              gender: undefined,
              emergencyPhone: '',
              notes: '',
            }
          );
        });
      });
    }
  }, [isForeign, foreignPaxCount, selectedSeats]);

  // Recalculate price when seats count, selected package, or promoCode change
  const calculatePrice = useCallback(async () => {
    const seatsCount = isForeign
      ? Math.max(1, foreignPaxCount)
      : selectedSeats.length;

    if (!tour || seatsCount === 0) {
      setPriceBreakdown(null);
      return;
    }

    const effectiveOption =
      selectedPackage ?? (selectedHotel ? hotelOptionToPackage(selectedHotel) : null);
    const fallbackUnitPrice = effectiveOption
      ? getPackageEffectivePrice(effectiveOption)
      : Number((tour as any).price ?? (tour as any).basePrice ?? 0);
    const selectedPkgInclusions = effectiveOption
      ? getPackageInclusions(effectiveOption)
      : undefined;

    try {
      const data: any = await bookingApi.calculatePrice(tour.id, {
        seatsCount,
        promoCode: promoCode || undefined,
        packageId: effectiveOption?.id || undefined,
      });
      if (data) {
        const subtotal = Number(data.subtotal ?? (fallbackUnitPrice * seatsCount));
        const totalPrice = Number(data.totalPrice ?? data.totalAmountAZN ?? data.totalAmountConverted ?? subtotal);
        const promoDiscountVal = Number(data.promoDiscount ?? data.promoDiscountAZN ?? 0);
        if (promoCode) {
          if (data.promoError) {
            setPromoError(data.promoError);
          } else if (promoDiscountVal <= 0) {
            setPromoError('Promo kod etibarsızdır və ya bu tura şamil edilmir');
          } else {
            setPromoError(null);
          }
        } else {
          setPromoError(null);
        }
        setPriceBreakdown({
          basePrice: Number(data.basePrice ?? data.basePriceAZN ?? fallbackUnitPrice),
          seatsCount: Number(data.seatsCount ?? data.seats ?? seatsCount),
          subtotal,
          earlyBirdDiscount: Number(data.earlyBirdDiscount ?? 0),
          loyaltyDiscount: Number(data.loyaltyDiscount ?? 0),
          promoDiscount: promoDiscountVal,
          totalPrice,
          currency: data.currency ?? data.targetCurrency ?? tour.currency ?? 'AZN',
          packageId: data.packageId ?? effectiveOption?.id ?? null,
          packageName: data.packageName ?? effectiveOption?.name ?? null,
          packagePrice:
            data.packagePrice !== undefined
              ? Number(data.packagePrice)
              : effectiveOption
              ? fallbackUnitPrice
              : undefined,
          packageInclusions: Array.isArray(data.packageInclusions)
            ? data.packageInclusions
            : selectedPkgInclusions,
        });
      }
    } catch (err: any) {
      if (promoCode) {
        setPromoError(parseApiError(err));
      }
      // fallback calculation if API calculation error
      const subtotal = fallbackUnitPrice * seatsCount;
      setPriceBreakdown({
        basePrice: fallbackUnitPrice,
        seatsCount,
        subtotal,
        earlyBirdDiscount: 0,
        loyaltyDiscount: 0,
        promoDiscount: 0,
        totalPrice: subtotal,
        currency: tour.currency || 'AZN',
        packageId: effectiveOption?.id ?? null,
        packageName: effectiveOption?.name ?? null,
        packagePrice: effectiveOption ? fallbackUnitPrice : undefined,
        packageInclusions: selectedPkgInclusions,
      });
    }
  }, [tour, isForeign, foreignPaxCount, selectedSeats.length, promoCode, selectedPackage, selectedHotel]);

  useEffect(() => {
    calculatePrice();
  }, [calculatePrice]);

  const updatePassenger = (seatNumber: number, field: keyof PassengerInfo, value: any) => {
    setPassengers((prev) =>
      prev.map((p) => (p.seatNumber === seatNumber ? { ...p, [field]: value } : p))
    );
  };

  const addPassenger = () => {
    if (isForeign) {
      setForeignPaxCount((prev) => prev + 1);
    }
  };

  const removePassenger = (targetSeatNumber: number) => {
    if (isForeign && foreignPaxCount > 1) {
      setForeignPaxCount((prev) => Math.max(1, prev - 1));
      setPassengers((prev) =>
        prev
          .filter((p) => p.seatNumber !== targetSeatNumber)
          .map((p, idx) => ({ ...p, seatNumber: idx + 1 }))
      );
    }
  };

  const copyPassengerDetailsToAll = (sourceSeatNumber: number) => {
    setPassengers((prev) => {
      const source = prev.find((p) => p.seatNumber === sourceSeatNumber);
      if (!source) return prev;
      return prev.map((p) => {
        if (p.seatNumber === sourceSeatNumber) return p;
        return {
          ...p,
          phone: p.phone || source.phone,
          emergencyPhone: p.emergencyPhone || source.emergencyPhone,
        };
      });
    });
  };

  return {
    step,
    setStep,
    selectedSeats,
    setSelectedSeats,
    passengers,
    setPassengers,
    updatePassenger,
    copyPassengerDetailsToAll,
    addPassenger,
    removePassenger,
    foreignPaxCount,
    setForeignPaxCount,
    promoCode,
    setPromoCode,
    promoError,
    clearPromo: () => {
      setPromoCode('');
      setPromoError(null);
    },
    selectedPackageId,
    setSelectedPackageId,
    selectedPackage,
    selectedHotel,
    hotelOptions,
    priceBreakdown,
    recalculatePrice: calculatePrice,
    isSubmitting,
    setIsSubmitting,
  };
};
