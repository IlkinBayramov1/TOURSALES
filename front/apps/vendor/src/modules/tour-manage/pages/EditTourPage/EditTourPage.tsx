import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Spinner } from '@toursales/ui';

import { TourFormWizard } from '../../components/TourFormWizard/TourFormWizard';
import { tourManageApi, CreateTourPayload } from '../../api/tourManageApi';
import { ForeignHotelOption, Tour, VendorHoldSeatItem, resolveVehicleSpec } from '@toursales/types';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import { vendorSocketService } from '@/shared/services/vendorSocketService';
import './EditTourPage.css';

const parseTourHoldSeats = (raw: unknown): VendorHoldSeatItem[] => {
  if (!raw) return [];
  let parsed: unknown = raw;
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
  const map = new Map<number, VendorHoldSeatItem>();
  for (const item of parsed) {
    const rawSeat = typeof item === 'object' && item !== null ? (item as any).seatNumber : item;
    const seatNumber = parseInt(String(rawSeat), 10);
    if (!Number.isInteger(seatNumber) || seatNumber <= 0) continue;
    const reason =
      typeof item === 'object' && item !== null && (item as any).reason
        ? String((item as any).reason).trim()
        : 'İstifadə olunmayacaq / Tutum limiti';
    map.set(seatNumber, {
      seatNumber,
      reason,
      ...(typeof item === 'object' && item !== null && (item as any).userId
        ? { userId: String((item as any).userId) }
        : {}),
      ...(typeof item === 'object' && item !== null && (item as any).lockedAt
        ? { lockedAt: String((item as any).lockedAt) }
        : {}),
    });
  }
  return Array.from(map.values()).sort((a, b) => a.seatNumber - b.seatNumber);
};

export const EditTourPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [tour, setTour] = useState<Tour | null>(null);
  const [bookedSeatNumbers, setBookedSeatNumbers] = useState<number[]>([]);
  const [vendorHoldSeats, setVendorHoldSeats] = useState<VendorHoldSeatItem[]>([]);
  const [resolvedBusType, setResolvedBusType] = useState<string>('STANDARD_48');
  const [resolvedBusCapacity, setResolvedBusCapacity] = useState<number>(48);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const toast = useVendorToast();

  const initialHoldsRef = useRef<VendorHoldSeatItem[]>([]);
  const syncTimerRef = useRef<number | null>(null);

  const syncSeatMatrixState = useCallback(
    async (tourId: string, loadedTour?: Tour | null) => {
      const targetTour = loadedTour ?? tour;
      if (!targetTour || targetTour.type === 'FOREIGN') return;
      try {
        const seatMatrix = await tourManageApi.getSeatMatrix(tourId);
        const matrixItems = seatMatrix?.matrix || seatMatrix?.seats || [];
        const booked = matrixItems
          .filter((s) => s.status === 'BOOKED')
          .map((s) => s.seatNumber);
        setBookedSeatNumbers(booked);

        const initialBusCap = targetTour.busCapacity ?? targetTour.capacity ?? 48;
        const matrixBusCap = seatMatrix?.busCapacity ?? initialBusCap;
        setResolvedBusCapacity(matrixBusCap);

        const rawTransport = String(targetTour.transportType || '').trim();
        const rawBusType = String(targetTour.busType || '').trim();
        const vehicleHint =
          rawTransport && rawTransport.toLowerCase() !== 'bus'
            ? rawTransport
            : rawBusType && rawBusType.toLowerCase() !== 'bus'
            ? rawBusType
            : undefined;
        const matrixTransport = String(seatMatrix?.transportType || '').trim();
        const matrixBusType = String(seatMatrix?.busType || '').trim();
        const matrixHint =
          vehicleHint ||
          (matrixTransport && matrixTransport.toLowerCase() !== 'bus'
            ? matrixTransport
            : matrixBusType && matrixBusType.toLowerCase() !== 'bus'
            ? matrixBusType
            : undefined);
        const resolvedSpec = resolveVehicleSpec(matrixHint, matrixBusCap);
        setResolvedBusType(resolvedSpec.code);

        const initialHoldMap = new Map(initialHoldsRef.current.map((h) => [h.seatNumber, h]));
        const matrixHolds: VendorHoldSeatItem[] = matrixItems
          .filter((s) => s.status === 'LOCKED' && s.isVendorHold)
          .map((s) => {
            const existing = initialHoldMap.get(s.seatNumber);
            return {
              seatNumber: s.seatNumber,
              reason: s.holdReason || existing?.reason || 'İstifadə olunmayacaq / Tutum limiti',
              ...(existing?.userId ? { userId: existing.userId } : {}),
              ...(existing?.lockedAt ? { lockedAt: existing.lockedAt } : {}),
            };
          })
          .sort((a, b) => a.seatNumber - b.seatNumber);

        if (matrixItems.length > 0) {
          initialHoldsRef.current = matrixHolds;
          setVendorHoldSeats(matrixHolds);
        }

        const sellable =
          seatMatrix?.sellableCapacity ??
          seatMatrix?.maxParticipants ??
          Math.max(0, matrixBusCap - matrixHolds.length);

        setTour((prev) =>
          prev
            ? {
                ...prev,
                busCapacity: matrixBusCap,
                capacity: sellable,
                maxParticipants: sellable,
                availableSeats: seatMatrix?.availableSeats ?? prev.availableSeats,
                vendorHoldCount: seatMatrix?.vendorHoldCount ?? matrixHolds.length,
                vendorHoldSeats: matrixHolds,
              }
            : prev
        );
      } catch {
        // Seat matrix fetch is non-blocking; fallback to tour.vendorHoldSeats
      }
    },
    [tour]
  );

  useEffect(() => {
    const fetchTour = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const res = await tourManageApi.getTourById(id);
        const loadedTour = res.data;
        setTour(loadedTour);

        const initialHolds = parseTourHoldSeats(loadedTour?.vendorHoldSeats);
        initialHoldsRef.current = initialHolds;
        const initialBusCap = loadedTour?.busCapacity ?? loadedTour?.capacity ?? 48;
        const rawTransport = String(loadedTour?.transportType || '').trim();
        const rawBusType = String(loadedTour?.busType || '').trim();
        const vehicleHint =
          rawTransport && rawTransport.toLowerCase() !== 'bus'
            ? rawTransport
            : rawBusType && rawBusType.toLowerCase() !== 'bus'
            ? rawBusType
            : undefined;
        const resolvedSpec = resolveVehicleSpec(vehicleHint, initialBusCap);

        setResolvedBusCapacity(initialBusCap);
        setResolvedBusType(resolvedSpec.code);
        setVendorHoldSeats(loadedTour?.type === 'FOREIGN' ? [] : initialHolds);
        setBookedSeatNumbers([]);

        if (loadedTour?.type !== 'FOREIGN') {
          await syncSeatMatrixState(id, loadedTour);
        }
      } catch (err: any) {
        toast.error(err?.response?.data?.msg || err?.message || 'Tur məlumatları tapılmadı.');
      } finally {
        setLoading(false);
      }
    };

    fetchTour();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, toast]);

  // Real-time socket subscription for seats:locked / seats:released while editing
  useEffect(() => {
    if (!id || loading || !tour || tour.type === 'FOREIGN') return;

    vendorSocketService.joinTour(id);

    const scheduleSync = () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        syncSeatMatrixState(id, tour);
      }, 150);
    };

    const unsubLocked = vendorSocketService.onSeatsLocked((payload: any) => {
      if (payload?.tourId !== id) return;
      const seatNums: number[] = Array.isArray(payload?.seatNumbers)
        ? payload.seatNumbers.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      if (
        seatNums.length > 0 &&
        (payload?.isVendorHold || payload?.lockedBy === 'VENDOR')
      ) {
        setVendorHoldSeats((prev) => {
          const map = new Map(prev.map((h) => [h.seatNumber, h]));
          for (const sNum of seatNums) {
            map.set(sNum, {
              seatNumber: sNum,
              reason: payload?.holdReason ?? payload?.reason ?? map.get(sNum)?.reason ?? 'Xidməti Yer',
            });
          }
          const next = Array.from(map.values()).sort((a, b) => a.seatNumber - b.seatNumber);
          initialHoldsRef.current = next;
          return next;
        });
      }
      scheduleSync();
    });

    const unsubReleased = vendorSocketService.onSeatsReleased((payload: any) => {
      if (payload?.tourId !== id) return;
      const seatNums: number[] = Array.isArray(payload?.seatNumbers)
        ? payload.seatNumbers.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      if (seatNums.length > 0) {
        const releaseSet = new Set(seatNums);
        setVendorHoldSeats((prev) => {
          if (!prev.some((h) => releaseSet.has(h.seatNumber))) return prev;
          const next = prev.filter((h) => !releaseSet.has(h.seatNumber));
          initialHoldsRef.current = next;
          return next;
        });
      }
      scheduleSync();
    });

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      vendorSocketService.leaveTour(id);
      unsubLocked();
      unsubReleased();
    };
  }, [id, loading, tour?.id, tour?.type, syncSeatMatrixState]);

  // Memoize initialData on tour.id so live socket seat syncs never reset user edits in TourFormWizard
  const wizardInitialData = useMemo<Partial<CreateTourPayload> | undefined>(() => {
    if (!tour) return undefined;

    const existingHotelOptions: ForeignHotelOption[] | undefined =
      tour.type === 'FOREIGN'
        ? Array.isArray(tour.hotelOptions) && tour.hotelOptions.length > 0
          ? tour.hotelOptions.map((h, idx) => ({
              id: h.id || `hotel-${idx + 1}`,
              hotelName: h.hotelName || '',
              hotelCategory: h.hotelCategory || '4*',
              price: Number(h.price) || 0,
              mealPlan: h.mealPlan || 'Səhər yeməyi (BB)',
              ...(h.notes ? { notes: h.notes } : {}),
              sortOrder: h.sortOrder ?? idx,
            }))
          : [
              {
                id: 'hotel-1',
                hotelName: tour.hotelName || tour.destinationCountry || 'Standart Otel',
                hotelCategory: tour.hotelCategory || '4*',
                price: Number(tour.basePrice ?? (tour as any)?.price ?? 0) || 0,
                mealPlan: tour.mealPlan || 'Səhər yeməyi (BB)',
                sortOrder: 0,
              },
            ]
        : undefined;

    const minHotelPrice =
      existingHotelOptions && existingHotelOptions.length > 0
        ? existingHotelOptions
            .map((h) => Number(h.price))
            .filter((p) => Number.isFinite(p) && p > 0)
            .reduce<number | null>((min, p) => (min === null || p < min ? p : min), null)
        : null;

    return {
      title: tour.title,
      description: tour.description,
      type: tour.type,
      region: tour.region,
      regions: tour.regions,
      destinationCountry: tour.destinationCountry,
      additionalCountries: tour.additionalCountries || [],
      basePrice: minHotelPrice ?? (tour.basePrice || (tour as any)?.price),
      pricingMode: tour.pricingMode,
      packages: tour.packages?.map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        price: pkg.price,
        inclusions: pkg.inclusions,
        sortOrder: pkg.sortOrder,
      })),
      startDate: tour.startDate,
      endDate: tour.endDate || (tour as any)?.endDate,
      meetingPoint: tour.meetingPoint || tour.meetingPointAddress,
      meetingLat: tour.meetingLat ?? tour.meetingPointLat ?? undefined,
      meetingLng: tour.meetingLng ?? tour.meetingPointLng ?? undefined,
      meetingPointLat: tour.meetingPointLat ?? tour.meetingLat ?? undefined,
      meetingPointLng: tour.meetingPointLng ?? tour.meetingLng ?? undefined,
      images: tour.images,
      capacity: tour.capacity,
      busCapacity: resolvedBusCapacity,
      busType: resolvedBusType,
      transportType: resolvedBusType,
      vendorHoldSeats,
      hotelName: tour.hotelName,
      hotelCategory: tour.hotelCategory,
      mealPlan: (tour as any)?.mealPlan,
      hotelOptions: existingHotelOptions,
      intercityTransfers:
        tour.type === 'FOREIGN' && Array.isArray(tour.intercityTransfers)
          ? tour.intercityTransfers
          : [],
      flightIncluded: tour.flightIncluded ?? tour.hasFlight,
      flightDetails: tour.flightDetails || null,
      passportVisaRequired: tour.passportVisaRequired ?? tour.hasVisaSupport,
      inclusions: tour.inclusions,
      exclusions: tour.exclusions,
      itinerary: tour.itinerary,
      isKarabakh: tour.isKarabakh,
      allowInstallments: tour.allowInstallments,
      maxInstallmentMonths: tour.maxInstallmentMonths,
      allowDeposit: tour.allowDeposit,
      depositPercentage: tour.depositPercentage,
      depositDueDaysBefore: tour.depositDueDaysBefore,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tour?.id]);

  const handleUpdate = async (payload: CreateTourPayload) => {
    if (!id) return;
    try {
      setSubmitting(true);
      await tourManageApi.updateTour(id, payload);
      toast.success('Tur məlumatları uğurla yeniləndi!');
      navigate('/tours');
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Tur yenilənərkən xəta baş verdi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="vendor-edit-tour-page">
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Turu Redaktə Et</h1>
          <p className="vendor-page-subtitle">{tour?.title ? `“${tour.title}” məlumatlarının redaktəsi` : 'Tur parametrlərinin yenilənməsi'}</p>
        </div>
      </div>

      <div className="vendor-page-content">
        <div className="vendor-form-back-bar">
          <Link to="/tours" className="vendor-back-link">
            <ArrowLeft size={16} />
            <span>Turların Siyahısına Qayıt</span>
          </Link>
        </div>

        {loading ? (
          <div className="vendor-edit-loading">
            <Spinner size="lg" />
            <p>Tur məlumatları yüklənir...</p>
          </div>
        ) : (
          <div className="vendor-wizard-container">
            <TourFormWizard
              isEditMode
              bookedSeatNumbers={bookedSeatNumbers}
              liveVendorHoldSeats={vendorHoldSeats}
              liveBusCapacity={resolvedBusCapacity}
              initialData={wizardInitialData}
              onSubmit={handleUpdate}
              isLoading={submitting}
            />
          </div>
        )}
      </div>
    </div>
  );
};
