import { useState, useEffect, useCallback } from 'react';
import { PassengerInfo, PriceCalculationResult, Tour } from '@toursales/types';
import { bookingApi } from '../api/bookingApi';
import { parseApiError } from '../../../shared/api/errorHandler';

export const useBookingFlow = (
  tour: Tour | null,
  externalSeats?: number[],
  initialPaxCount: number = 1,
  initialPromoCode: string = ''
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
  const [priceBreakdown, setPriceBreakdown] = useState<PriceCalculationResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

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

  // Recalculate price when seats count or promoCode change
  const calculatePrice = useCallback(async () => {
    const seatsCount = isForeign
      ? Math.max(1, foreignPaxCount)
      : selectedSeats.length;

    if (!tour || seatsCount === 0) {
      setPriceBreakdown(null);
      return;
    }
    const tourPrice = Number((tour as any).price ?? (tour as any).basePrice ?? 0);

    try {
      const data: any = await bookingApi.calculatePrice(tour.id, {
        seatsCount,
        promoCode: promoCode || undefined,
      });
      if (data) {
        const subtotal = Number(data.subtotal ?? (tourPrice * seatsCount));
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
          basePrice: Number(data.basePrice ?? data.basePriceAZN ?? tourPrice),
          seatsCount: Number(data.seatsCount ?? data.seats ?? seatsCount),
          subtotal,
          earlyBirdDiscount: Number(data.earlyBirdDiscount ?? 0),
          loyaltyDiscount: Number(data.loyaltyDiscount ?? 0),
          promoDiscount: promoDiscountVal,
          totalPrice,
          currency: data.currency ?? data.targetCurrency ?? tour.currency ?? 'AZN',
        });
      }
    } catch (err: any) {
      if (promoCode) {
        setPromoError(parseApiError(err));
      }
      // fallback calculation if API calculation error
      const subtotal = tourPrice * seatsCount;
      setPriceBreakdown({
        basePrice: tourPrice,
        seatsCount,
        subtotal,
        earlyBirdDiscount: 0,
        loyaltyDiscount: 0,
        promoDiscount: 0,
        totalPrice: subtotal,
        currency: tour.currency || 'AZN',
      });
    }
  }, [tour, isForeign, foreignPaxCount, selectedSeats.length, promoCode]);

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
    priceBreakdown,
    recalculatePrice: calculatePrice,
    isSubmitting,
    setIsSubmitting,
  };
};
