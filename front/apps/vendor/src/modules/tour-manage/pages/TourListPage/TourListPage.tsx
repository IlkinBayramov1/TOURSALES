import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  Plus, 
  Edit3, 
  Trash2, 
  Users, 
  Calendar, 
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  MapPin, 
  Bus, 
  Download, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Compass, 
  TrendingUp, 
  Eye, 
  Copy, 
  CheckCheck,
  Flame,
  Layers,
  Table2,
  Sparkles,
  Clock,
  Plane,
  Globe,
  Building2,
  ArrowRightLeft
} from 'lucide-react';
import {
  Badge,
  Button,
  Spinner,
  extractImageList,
  TourRouteMap,
  TourMultiDateCalendar,
  formatLocalYmd,
  parseLocalYmd,
  addDaysYmd,
  formatShortAzYmd,
} from '@toursales/ui';
import {
  Tour,
  VendorHoldSeatItem,
  formatTourRouteText,
  getTourRouteRegionLabels,
  buildTourMapPoints,
  resolveVehicleSpec,
  formatVehicleDisplayName,
  formatFlightDuration,
  getFlightDirectionLabel,
} from '@toursales/types';
import { DataTable, Column } from '@/shared/components';
import { tourManageApi } from '../../api/tourManageApi';
import { SeatMatrixModal, SeatUpdatedPayload } from '../../components/SeatMatrixModal/SeatMatrixModal';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import { vendorSocketService } from '@/shared/services/vendorSocketService';
import './TourListPage.css';

const AZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
  'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr',
];

const AZ_WEEKDAYS_SHORT = ['B.e', 'Ç.a', 'Ç', 'C.a', 'C', 'Ş', 'B'];

const extractTourYmd = (value?: string | Date | null): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}-\d{2}T00:00:00(\.\d+)?Z$/i.test(trimmed)) {
      return trimmed.slice(0, 10);
    }
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : formatLocalYmd(d);
  }
  return Number.isNaN(value.getTime()) ? null : formatLocalYmd(value);
};

const deriveTourDurationDays = (t: Tour): number => {
  const startYmd = extractTourYmd(t.startDate);
  const endYmd = extractTourYmd(t.endDate);
  if (startYmd && endYmd) {
    const sDate = parseLocalYmd(startYmd);
    const eDate = parseLocalYmd(endYmd);
    if (sDate && eDate) {
      const diff = Math.round((eDate.getTime() - sDate.getTime()) / 86400000);
      return Math.max(1, diff + 1);
    }
  }
  if (typeof t.durationDays === 'number' && t.durationDays >= 1) {
    return Math.trunc(t.durationDays);
  }
  return 1;
};

// Az-AZ formatında tarixi zərif göstərən köməkçi (ICU 2026 M04 10 xətasını aradan qaldırır)
const formatAzDate = (dateStr?: string | Date | null) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
    ];
    const day = d.getDate();
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  } catch {
    return String(dateStr);
  }
};

export const TourListPage: React.FC = () => {
  const { activeAgencyRole } = useVendorAuth();
  const canMutateTours = activeAgencyRole === 'OWNER' || activeAgencyRole === 'MANAGER';
  const [tours, setTours] = useState<Tour[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'DOMESTIC' | 'FOREIGN'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DEACTIVE' | 'NEAR_FULL'>('ALL');
  const [viewMode, setViewMode] = useState<'TABLE' | 'CALENDAR'>('TABLE');
  const [calendarCursor, setCalendarCursor] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [exporting, setExporting] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  // Bulk Selection State
  const [selectedTourIds, setSelectedTourIds] = useState<string[]>([]);
  const [bulkUpdating, setBulkUpdating] = useState<boolean>(false);
  
  // Seat Matrix Modal State
  const [seatModalTour, setSeatModalTour] = useState<Tour | null>(null);
  const [isSeatModalOpen, setIsSeatModalOpen] = useState<boolean>(false);

  // Quick Preview Modal State (Stage 3 preview)
  const [previewTour, setPreviewTour] = useState<Tour | null>(null);

  // Calendar & Multi-Date Clone Modal State
  const [cloneTourTarget, setCloneTourTarget] = useState<Tour | null>(null);
  const [cloneDates, setCloneDates] = useState<string[]>([]);
  const [cloneDurationDays, setCloneDurationDays] = useState<number>(1);
  const [cloneTitleMode, setCloneTitleMode] = useState<'SAME' | 'WITH_DATE'>('SAME');
  const [cloneTitle, setCloneTitle] = useState<string>('');
  const [isCloning, setIsCloning] = useState<boolean>(false);

  // Delete Confirm Modal State
  const [tourToDelete, setTourToDelete] = useState<Tour | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Notification Toast State
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const navigate = useNavigate();
  const todayYmd = useMemo(() => formatLocalYmd(new Date()), []);

  const toursRef = useRef<Tour[]>(tours);
  toursRef.current = tours;
  const seatModalOpenRef = useRef<boolean>(isSeatModalOpen);
  seatModalOpenRef.current = isSeatModalOpen;
  const seatModalTourIdRef = useRef<string | null>(seatModalTour?.id || null);
  seatModalTourIdRef.current = seatModalTour?.id || null;
  const joinedTourIdsRef = useRef<Set<string>>(new Set());
  const syncTimersRef = useRef<Map<string, number>>(new Map());

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  const fetchTours = async () => {
    try {
      setLoading(true);
      const res = await tourManageApi.getMyTours();
      setTours(res.data || []);
    } catch (err) {
      console.error('Turların yüklənməsində xəta:', err);
      showToast('Turların siyahısını yükləmək mümkün olmadı.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTours();
  }, []);

  // Status Toggle
  const handleToggleStatus = async (t: Tour, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      setTogglingId(t.id);
      const isCurrentlyActive = t.status === 'ACTIVE' || t.status === 'Active';
      const nextStatus = isCurrentlyActive ? 'Deactive' : 'Active';
      const res = await tourManageApi.toggleTourStatus(t.id, nextStatus);
      const updatedTour = res.data;

      setTours((prev) =>
        prev.map((item) =>
          item.id === t.id
            ? { ...item, status: (updatedTour?.status || (isCurrentlyActive ? 'DEACTIVE' : 'ACTIVE')) as any }
            : item
        )
      );
      showToast(
        `“${t.title}” turunun statusu ${isCurrentlyActive ? 'Deaktiv edildi' : 'Satışa çıxarıldı'}.`
      );
    } catch (err: any) {
      console.error('Status dəyişmə xətası:', err);
      showToast(err.response?.data?.message || 'Tur statusunu dəyişərkən xəta baş verdi.', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  // Bulk Status Update
  const handleBulkStatus = async (targetStatus: 'Active' | 'Deactive') => {
    if (selectedTourIds.length === 0) return;
    try {
      setBulkUpdating(true);
      const res = await tourManageApi.bulkToggleStatus(selectedTourIds, targetStatus);
      const count = res.data?.count ?? selectedTourIds.length;
      
      setTours((prev) =>
        prev.map((item) =>
          selectedTourIds.includes(item.id)
            ? { ...item, status: (targetStatus === 'Active' ? 'ACTIVE' : 'DEACTIVE') as any }
            : item
        )
      );

      showToast(
        `${count} tur uğurla ${targetStatus === 'Active' ? 'Satışa çıxarıldı' : 'Deaktiv edildi'}.`
      );
      setSelectedTourIds([]);
    } catch (err: any) {
      console.error('Toplu status dəyişmə xətası:', err);
      showToast(err.response?.data?.message || 'Toplu əməliyyat zamanı xəta baş verdi.', 'error');
    } finally {
      setBulkUpdating(false);
    }
  };

  // Toggle single item selection
  const handleToggleSelect = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedTourIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Delete Handlers
  const handleOpenDeleteModal = (t: Tour, e: React.MouseEvent) => {
    e.stopPropagation();
    setTourToDelete(t);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!tourToDelete) return;
    try {
      setDeleting(true);
      setDeleteError(null);
      await tourManageApi.deleteTour(tourToDelete.id);
      setTours((prev) => prev.filter((t) => t.id !== tourToDelete.id));
      setSelectedTourIds((prev) => prev.filter((id) => id !== tourToDelete.id));
      showToast(`“${tourToDelete.title}” turu uğurla silindi.`);
      setTourToDelete(null);
    } catch (err: any) {
      console.error('Silinmə xətası:', err);
      setDeleteError(err.response?.data?.message || 'Turu silərkən xəta baş verdi.');
    } finally {
      setDeleting(false);
    }
  };

  // Excel Export
  const handleExportExcel = async () => {
    try {
      setExporting(true);
      await tourManageApi.exportToursExcel();
      showToast('Turlar hesabatı Excel formatında uğurla endirildi.');
    } catch (err) {
      console.error('Excel ixrac xətası:', err);
      showToast('Excel faylını generasiya edərkən xəta baş verdi.', 'error');
    } finally {
      setExporting(false);
    }
  };

  // Seat Matrix Modal Handler
  const handleOpenSeatMatrix = (t: Tour, e: React.MouseEvent) => {
    e.stopPropagation();
    setSeatModalTour(t);
    setIsSeatModalOpen(true);
  };

  const applySeatUpdateToTour = useCallback((item: Tour, update: SeatUpdatedPayload): Tour => ({
    ...item,
    capacity: update.capacity,
    maxParticipants: update.maxParticipants,
    busCapacity: update.busCapacity,
    availableSeats: update.availableSeats,
    vendorHoldCount: update.vendorHoldCount,
    ...(update.vendorHoldSeats !== undefined ? { vendorHoldSeats: update.vendorHoldSeats } : {}),
    ...(update.vehicleLabel !== undefined ? { vehicleLabel: update.vehicleLabel } : {}),
    ...(update.bookedCount !== undefined ? { soldSeats: update.bookedCount } : {}),
  }), []);

  const handleSeatUpdated = useCallback((update: SeatUpdatedPayload) => {
    setTours((prev) =>
      prev.map((item) => (item.id === update.tourId ? applySeatUpdateToTour(item, update) : item))
    );
    setSeatModalTour((prev) =>
      prev && prev.id === update.tourId ? applySeatUpdateToTour(prev, update) : prev
    );
    setPreviewTour((prev) =>
      prev && prev.id === update.tourId ? applySeatUpdateToTour(prev, update) : prev
    );
  }, [applySeatUpdateToTour]);

  const domesticTourIdsKey = useMemo(
    () =>
      tours
        .filter((t) => (t.type || t.category) !== 'FOREIGN')
        .map((t) => t.id)
        .sort()
        .join(','),
    [tours]
  );

  // Join socket rooms for loaded domestic tours
  useEffect(() => {
    const nextIds = new Set(domesticTourIdsKey ? domesticTourIdsKey.split(',') : []);
    joinedTourIdsRef.current.forEach((id) => {
      if (!nextIds.has(id)) {
        vendorSocketService.leaveTour(id);
        joinedTourIdsRef.current.delete(id);
      }
    });
    nextIds.forEach((id) => {
      if (!joinedTourIdsRef.current.has(id)) {
        vendorSocketService.joinTour(id);
        joinedTourIdsRef.current.add(id);
      }
    });
  }, [domesticTourIdsKey]);

  useEffect(() => {
    const timers = syncTimersRef.current;
    const joined = joinedTourIdsRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      joined.forEach((id) => vendorSocketService.leaveTour(id));
      joined.clear();
    };
  }, []);

  // Subscribe to live seat locks & releases across domestic tours
  useEffect(() => {
    const syncTourFromSeatMatrix = async (tourId: string) => {
      try {
        const data = await tourManageApi.getSeatMatrix(tourId);
        const matrixItems = data.matrix || data.seats || [];
        const targetTour = toursRef.current.find((t) => t.id === tourId);
        const busCap = data.busCapacity || data.totalSeats || targetTour?.busCapacity || targetTour?.capacity || 48;
        const holdSeats: VendorHoldSeatItem[] = matrixItems
          .filter((s) => s.status === 'LOCKED' && s.isVendorHold)
          .map((s) => ({ seatNumber: s.seatNumber, reason: s.holdReason ?? null }))
          .sort((a, b) => a.seatNumber - b.seatNumber);
        const holdCount = data.vendorHoldCount ?? holdSeats.length;
        const sellable = data.sellableCapacity ?? data.maxParticipants ?? Math.max(0, busCap - holdCount);
        const bookedCount = data.bookedCount ?? matrixItems.filter((s) => s.status === 'BOOKED').length;
        const rawTransport = String(data.transportType || targetTour?.transportType || '').trim();
        const rawBus = String(data.busType || targetTour?.busType || '').trim();
        const hint =
          rawTransport && rawTransport.toLowerCase() !== 'bus'
            ? rawTransport
            : rawBus && rawBus.toLowerCase() !== 'bus'
            ? rawBus
            : undefined;
        const spec = resolveVehicleSpec(hint, busCap);
        const nextVehicleLabel = formatVehicleDisplayName(spec, sellable, true);

        handleSeatUpdated({
          tourId,
          busCapacity: busCap,
          maxParticipants: sellable,
          capacity: sellable,
          availableSeats: data.availableSeats ?? matrixItems.filter((s) => s.status === 'AVAILABLE').length,
          vendorHoldCount: holdCount,
          bookedCount,
          vehicleLabel: nextVehicleLabel,
          vendorHoldSeats: holdSeats,
        });
      } catch {
        // Non-blocking background refresh
      }
    };

    const scheduleMatrixSync = (tourId: string) => {
      if (seatModalOpenRef.current && seatModalTourIdRef.current === tourId) {
        return;
      }
      const existingTimer = syncTimersRef.current.get(tourId);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
      }
      const timerId = window.setTimeout(() => {
        syncTimersRef.current.delete(tourId);
        syncTourFromSeatMatrix(tourId);
      }, 160);
      syncTimersRef.current.set(tourId, timerId);
    };

    const applyOptimisticSocketHoldUpdate = (
      payload: any,
      action: 'LOCKED' | 'RELEASED'
    ) => {
      const targetTour = toursRef.current.find((t) => t.id === payload?.tourId);
      if (!targetTour || (targetTour.type || targetTour.category) === 'FOREIGN') return;

      const seatNumbers: number[] = Array.isArray(payload?.seatNumbers)
        ? payload.seatNumbers.map((n: any) => Number(n)).filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      if (seatNumbers.length === 0) return;

      const isVendorHoldEvent =
        action === 'LOCKED' && Boolean(payload?.isVendorHold || payload?.lockedBy === 'VENDOR');
      const currentHolds = Array.isArray(targetTour.vendorHoldSeats) ? targetTour.vendorHoldSeats : [];
      const seatSet = new Set(seatNumbers);
      const busCap = payload?.busCapacity ?? targetTour.busCapacity ?? targetTour.capacity ?? 48;

      if (isVendorHoldEvent) {
        const holdMap = new Map<number, VendorHoldSeatItem>(
          currentHolds.map((h) => [h.seatNumber, h])
        );
        for (const seatNum of seatNumbers) {
          holdMap.set(seatNum, {
            seatNumber: seatNum,
            reason: payload?.holdReason ?? payload?.reason ?? holdMap.get(seatNum)?.reason ?? 'Xidməti Yer',
          });
        }
        const nextHolds = Array.from(holdMap.values()).sort((a, b) => a.seatNumber - b.seatNumber);
        const nextSellable = Math.max(0, busCap - nextHolds.length);
        const rawTransport = String(targetTour.transportType || '').trim();
        const rawBus = String(targetTour.busType || '').trim();
        const hint =
          rawTransport && rawTransport.toLowerCase() !== 'bus'
            ? rawTransport
            : rawBus && rawBus.toLowerCase() !== 'bus'
            ? rawBus
            : undefined;
        const spec = resolveVehicleSpec(hint, busCap);
        const booked = targetTour.soldSeats ?? Math.max(0, (targetTour.capacity ?? busCap) - (targetTour.availableSeats ?? busCap));
        handleSeatUpdated({
          tourId: targetTour.id,
          busCapacity: busCap,
          maxParticipants: nextSellable,
          capacity: nextSellable,
          availableSeats: Math.max(0, nextSellable - booked),
          vendorHoldCount: nextHolds.length,
          bookedCount: booked,
          vehicleLabel: formatVehicleDisplayName(spec, nextSellable, true),
          vendorHoldSeats: nextHolds,
        });
      } else if (action === 'RELEASED' && currentHolds.some((h) => seatSet.has(h.seatNumber))) {
        const nextHolds = currentHolds.filter((h) => !seatSet.has(h.seatNumber));
        const nextSellable = Math.max(0, busCap - nextHolds.length);
        const rawTransport = String(targetTour.transportType || '').trim();
        const rawBus = String(targetTour.busType || '').trim();
        const hint =
          rawTransport && rawTransport.toLowerCase() !== 'bus'
            ? rawTransport
            : rawBus && rawBus.toLowerCase() !== 'bus'
            ? rawBus
            : undefined;
        const spec = resolveVehicleSpec(hint, busCap);
        const booked = targetTour.soldSeats ?? Math.max(0, (targetTour.capacity ?? busCap) - (targetTour.availableSeats ?? busCap));
        handleSeatUpdated({
          tourId: targetTour.id,
          busCapacity: busCap,
          maxParticipants: nextSellable,
          capacity: nextSellable,
          availableSeats: Math.max(0, nextSellable - booked),
          vendorHoldCount: nextHolds.length,
          bookedCount: booked,
          vehicleLabel: formatVehicleDisplayName(spec, nextSellable, true),
          vendorHoldSeats: nextHolds,
        });
      }

      scheduleMatrixSync(targetTour.id);
    };

    const unsubLocked = vendorSocketService.onSeatsLocked((payload) => {
      applyOptimisticSocketHoldUpdate(payload, 'LOCKED');
    });
    const unsubReleased = vendorSocketService.onSeatsReleased((payload) => {
      applyOptimisticSocketHoldUpdate(payload, 'RELEASED');
    });

    return () => {
      unsubLocked();
      unsubReleased();
    };
  }, [handleSeatUpdated]);

  const cloneExistingDates = useMemo(() => {
    if (!cloneTourTarget) return [];
    const targetSeriesId = cloneTourTarget.seriesId;
    const normalizeTitle = (title?: string) =>
      (title || '').replace(/\s*\([^)]*\)\s*$/g, '').trim().toLowerCase();
    const targetBaseTitle = normalizeTitle(cloneTourTarget.title);

    const dates = new Set<string>();
    for (const item of tours) {
      const sameSeries = Boolean(targetSeriesId && item.seriesId && item.seriesId === targetSeriesId);
      const sameTitle =
        Boolean(targetBaseTitle) && normalizeTitle(item.title) === targetBaseTitle;
      if (item.id === cloneTourTarget.id || sameSeries || sameTitle) {
        const ymd = extractTourYmd(item.startDate);
        if (ymd) dates.add(ymd);
      }
    }
    if (Array.isArray(cloneTourTarget.seriesDepartures)) {
      for (const dep of cloneTourTarget.seriesDepartures) {
        const ymd = extractTourYmd(dep.startDate);
        if (ymd) dates.add(ymd);
      }
    }
    return Array.from(dates).sort();
  }, [cloneTourTarget, tours]);

  // Open Multi-Date Calendar Clone Modal
  const handleOpenCloneModal = (t: Tour, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const duration = deriveTourDurationDays(t);
    const startYmd = extractTourYmd(t.startDate);
    const nextWeekCandidate = startYmd ? addDaysYmd(startYmd, 7) : addDaysYmd(todayYmd, 7);
    const defaultDate = nextWeekCandidate >= todayYmd ? nextWeekCandidate : addDaysYmd(todayYmd, 1);

    setCloneTourTarget(t);
    setCloneDurationDays(duration);
    setCloneTitle(t.title);
    setCloneTitleMode('SAME');
    setCloneDates([defaultDate]);
  };

  const handleConfirmClone = async () => {
    if (!cloneTourTarget || cloneDates.length === 0) return;
    try {
      setIsCloning(true);
      const normalizedDuration = Math.max(1, Number(cloneDurationDays) || 1);
      const trimmedTitle = cloneTitle.trim() || cloneTourTarget.title;
      const datesPayload = [...cloneDates]
        .sort((a, b) => a.localeCompare(b))
        .map((ymd) => {
          const endYmd = normalizedDuration > 1 ? addDaysYmd(ymd, normalizedDuration - 1) : ymd;
          return {
            startDate: ymd,
            endDate: endYmd,
            title:
              cloneTitleMode === 'WITH_DATE'
                ? `${trimmedTitle} (${formatShortAzYmd(ymd)})`
                : trimmedTitle,
          };
        });

      const res = await tourManageApi.cloneTourBatch(cloneTourTarget.id, {
        dates: datesPayload,
        durationDays: normalizedDuration,
        titleMode: cloneTitleMode,
      });

      const createdTours = Array.isArray(res.data) ? res.data : [];
      if (createdTours.length > 0) {
        setTours((prev) => {
          const createdIds = new Set(createdTours.map((c) => c.id));
          return [...createdTours, ...prev.filter((item) => !createdIds.has(item.id))];
        });
        showToast(
          createdTours.length === 1
            ? `“${createdTours[0].title}” turu uğurla yaradıldı.`
            : `${createdTours.length} tarix üçün tur uğurla yaradıldı.`
        );
      } else {
        await fetchTours();
        showToast(`${datesPayload.length} tarix üçün tur uğurla yaradıldı.`);
      }
      setCloneTourTarget(null);
    } catch (err: any) {
      console.error('Klonlama xətası:', err);
      showToast(err?.response?.data?.msg || err?.response?.data?.message || 'Turu klonlayarkən xəta baş verdi.', 'error');
    } finally {
      setIsCloning(false);
    }
  };

  // Quick Preview Handler
  const handleOpenPreview = (t: Tour, e: React.MouseEvent) => {
    e.stopPropagation();
    setPreviewTour(t);
  };

  const getTourVehicleCapacitySummary = (t: Tour) => {
    const busCap = t.busCapacity ?? t.capacity ?? t.maxParticipants ?? 48;
    const holdCount =
      t.vendorHoldCount ??
      (Array.isArray(t.vendorHoldSeats) ? t.vendorHoldSeats.length : 0);
    const computedSellable = Math.max(0, busCap - holdCount);
    const sellable =
      holdCount > 0
        ? computedSellable
        : (t.capacity ?? t.maxParticipants ?? computedSellable);
    const rawTransport = String(t.transportType || '').trim();
    const rawBus = String(t.busType || '').trim();
    const hint =
      rawTransport && rawTransport.toLowerCase() !== 'bus'
        ? rawTransport
        : rawBus && rawBus.toLowerCase() !== 'bus'
        ? rawBus
        : undefined;
    const spec = resolveVehicleSpec(hint, t.busCapacity ?? busCap);
    const vehicleLabel = formatVehicleDisplayName(spec, sellable, true);
    return {
      busCap,
      holdCount,
      sellable,
      vehicleLabel,
      capacityText:
        holdCount > 0
          ? `${sellable} satış · ${busCap} fiziki (${holdCount} blok)`
          : `${sellable} satış · ${busCap} fiziki`,
    };
  };

  const getTourOccupancy = (t: Tour) => {
    const capacity = t.capacity ?? t.maxParticipants ?? 48;
    const available = t.availableSeats ?? capacity;
    const booked = t.soldSeats !== undefined ? t.soldSeats : Math.max(0, capacity - available);
    const rawFill = capacity > 0 ? (booked / capacity) * 100 : 0;
    const fillPercent = Math.min(100, Math.round(rawFill));
    return { capacity, available, booked, rawFill, fillPercent };
  };

  const getTourPriceSummary = (t: Tour) => {
    const sortedPackages =
      t.pricingMode === 'PACKAGES' && Array.isArray(t.packages) && t.packages.length > 0
        ? [...t.packages].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
        : [];
    const currencyLabel = !t.currency || t.currency === 'AZN' ? '₼' : t.currency;

    if (sortedPackages.length > 0) {
      const pkgPrices = sortedPackages
        .map((p) => Number(p.price))
        .filter((n) => Number.isFinite(n) && n > 0);
      const minPrice =
        t.minPrice !== undefined && t.minPrice !== null
          ? Number(t.minPrice)
          : pkgPrices.length > 0
          ? Math.min(...pkgPrices)
          : Number(t.basePrice || (t as any).price || 0);
      const maxPrice =
        t.maxPrice !== undefined && t.maxPrice !== null
          ? Number(t.maxPrice)
          : pkgPrices.length > 0
          ? Math.max(...pkgPrices)
          : minPrice;
      const rangeText =
        minPrice === maxPrice
          ? `${minPrice} ${currencyLabel}`
          : `${minPrice} - ${maxPrice} ${currencyLabel}`;

      return {
        isPackageMode: true,
        packages: sortedPackages,
        packageCount: sortedPackages.length,
        rangeText,
        currencyLabel,
      };
    }

    return {
      isPackageMode: false,
      packages: [],
      packageCount: 0,
      rangeText: `${t.basePrice || (t as any).price || 0} ${t.currency || 'AZN'}`,
      currencyLabel,
    };
  };

  // Dynamic KPI Calculations
  const totalTours = tours.length;
  const domesticCount = tours.filter((t) => (t.type || t.category) !== 'FOREIGN').length;
  const foreignCount = tours.filter((t) => (t.type || t.category) === 'FOREIGN').length;
  const activeToursCount = tours.filter((t) => t.status === 'ACTIVE' || t.status === 'Active').length;
  const deactiveToursCount = totalTours - activeToursCount;

  const totalSoldSeats = tours.reduce((sum, t) => sum + getTourOccupancy(t).booked, 0);

  const avgOccupancy = totalTours > 0
    ? Math.round(
        tours.reduce((sum, t) => sum + getTourOccupancy(t).rawFill, 0) / totalTours
      )
    : 0;

  const nearFullCount = tours.filter((t) => getTourOccupancy(t).rawFill >= 80).length;

  // Filtered Tours according to both category and status filters
  const filteredTours = tours.filter((t) => {
    // 1. Category filter
    const tourType = t.type || t.category || 'DOMESTIC';
    if (categoryFilter !== 'ALL' && tourType !== categoryFilter) return false;

    // 2. Status filter
    const isActive = t.status === 'ACTIVE' || t.status === 'Active';
    if (statusFilter === 'ACTIVE' && !isActive) return false;
    if (statusFilter === 'DEACTIVE' && isActive) return false;
    if (statusFilter === 'NEAR_FULL') {
      if (getTourOccupancy(t).rawFill < 80) return false;
    }

    return true;
  });

  const isAllFilteredSelected =
    filteredTours.length > 0 &&
    filteredTours.every((t) => selectedTourIds.includes(t.id));

  const calendarToursByDate = useMemo(() => {
    const map = new Map<string, Tour[]>();
    for (const t of filteredTours) {
      const ymd = extractTourYmd(t.startDate);
      if (!ymd) continue;
      const list = map.get(ymd) || [];
      list.push(t);
      map.set(ymd, list);
    }
    map.forEach((list) => {
      list.sort((a, b) => {
        const aActive = a.status === 'ACTIVE' || a.status === 'Active' ? 0 : 1;
        const bActive = b.status === 'ACTIVE' || b.status === 'Active' ? 0 : 1;
        if (aActive !== bActive) return aActive - bActive;
        return a.title.localeCompare(b.title);
      });
    });
    return map;
  }, [filteredTours]);

  const calendarGridCells = useMemo(() => {
    const firstDay = new Date(calendarCursor.year, calendarCursor.month, 1, 12, 0, 0, 0);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(calendarCursor.year, calendarCursor.month + 1, 0, 12, 0, 0, 0).getDate();

    const cells: Array<{
      key: string;
      ymd: string | null;
      dayNum: number | null;
      isPast: boolean;
      isToday: boolean;
      isWeekend: boolean;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({
        key: `cal-empty-start-${i}`,
        ymd: null,
        dayNum: null,
        isPast: false,
        isToday: false,
        isWeekend: false,
      });
    }

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = new Date(calendarCursor.year, calendarCursor.month, dayNum, 12, 0, 0, 0);
      const ymd = formatLocalYmd(d);
      const dow = d.getDay();
      cells.push({
        key: ymd,
        ymd,
        dayNum,
        isPast: ymd < todayYmd,
        isToday: ymd === todayYmd,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    return cells;
  }, [calendarCursor, todayYmd]);

  const handleCalendarPrevMonth = () => {
    setCalendarCursor((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleCalendarNextMonth = () => {
    setCalendarCursor((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const handleCalendarToday = () => {
    const now = new Date();
    setCalendarCursor({ year: now.getFullYear(), month: now.getMonth() });
  };

  const handleToggleSelectAll = () => {
    if (isAllFilteredSelected) {
      const filteredIds = new Set(filteredTours.map((t) => t.id));
      setSelectedTourIds((prev) => prev.filter((id) => !filteredIds.has(id)));
    } else {
      const newSelected = new Set([...selectedTourIds, ...filteredTours.map((t) => t.id)]);
      setSelectedTourIds(Array.from(newSelected));
    }
  };

  const columns: Column<Tour>[] = [
    {
      key: 'select',
      width: '44px',
      header: (
        <input
          type="checkbox"
          className="vendor-table-checkbox"
          checked={isAllFilteredSelected}
          onChange={handleToggleSelectAll}
          title="Bütün səhifəni seç / seçimi qaldır"
        />
      ),
      render: (t: Tour) => (
        <input
          type="checkbox"
          className="vendor-table-checkbox"
          checked={selectedTourIds.includes(t.id)}
          onChange={(e) => handleToggleSelect(t.id, e as any)}
          onClick={(e) => e.stopPropagation()}
        />
      ),
    },
    {
      key: 'title',
      header: 'Turun Adı & İstiqamət',
      render: (t: Tour) => {
        const isForeign = (t.type || t.category) === 'FOREIGN';
        const imgUrl = extractImageList(t.images, [
          'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=200'
        ])[0];
        const normalizedTourForRoute = {
          ...t,
          type: (isForeign ? 'FOREIGN' : 'DOMESTIC') as 'FOREIGN' | 'DOMESTIC',
        };
        const routeDisplay =
          formatTourRouteText(normalizedTourForRoute, 3) ||
          (isForeign ? (t.destinationCountry || t.region) : t.region);
        const fullRouteTooltip = formatTourRouteText(normalizedTourForRoute) || routeDisplay;

        return (
          <div className="vendor-tour-title-cell">
            <img
              src={imgUrl}
              alt={t.title}
              className="vendor-tour-thumb"
              onError={(e) => {
                (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=200';
              }}
            />
            <div className="vendor-tour-info-col">
              <div className="vendor-tour-tag-row">
                {isForeign ? (
                  <Badge variant="info" pill>Xarici Tur</Badge>
                ) : (
                  <Badge variant="success" pill>Daxili Tur</Badge>
                )}
                {t.isKarabakh && <Badge variant="warning" pill>Qarabağ</Badge>}
                {isForeign && t.flightIncluded && <Badge variant="neutral" pill>Uçuş daxildir</Badge>}
              </div>
              <span className="vendor-tour-name font-bold">{t.title}</span>
              <div className="vendor-tour-region-row">
                <MapPin size={12} />
                <span title={fullRouteTooltip}>{routeDisplay}</span>
                {isForeign && (Array.isArray(t.hotelOptions) && t.hotelOptions.length > 0 ? (
                  <span className="vendor-tour-hotel-tag">
                    {t.hotelOptions[0].hotelName} ({t.hotelOptions[0].hotelCategory})
                    {t.hotelOptions.length > 1 ? ` +${t.hotelOptions.length - 1} otel` : ''}
                  </span>
                ) : t.hotelName ? (
                  <span className="vendor-tour-hotel-tag">
                    {t.hotelName} {t.hotelCategory ? `(${t.hotelCategory})` : ''}
                  </span>
                ) : null)}
              </div>
            </div>
          </div>
        );
      },
    },
    {
      key: 'startDate',
      header: 'Çıxış & Dönüş',
      render: (t: Tour) => (
        <div className="vendor-date-cell">
          <div className="date-row start">
            <Calendar size={13} color="#0284c7" />
            <span className="date-main-text">{formatAzDate(t.startDate)}</span>
          </div>
          {t.endDate && (
            <div className="date-row end">
              <span className="date-sub-arrow">↳ Dönüş:</span>
              <span>{formatAzDate(t.endDate)}</span>
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'basePrice',
      header: 'Qiymət',
      render: (t: Tour) => {
        const priceInfo = getTourPriceSummary(t);
        if (priceInfo.isPackageMode) {
          return (
            <div className="vendor-price-cell">
              <strong className="price-main">{priceInfo.rangeText}</strong>
              <span className="price-packages-tag" title="Paketli qiymətləndirmə">
                <Layers size={11} />
                <span>{priceInfo.packageCount} paket</span>
              </span>
            </div>
          );
        }

        return (
          <div className="vendor-price-cell">
            <strong className="price-main">{t.basePrice || (t as any).price || 0} {t.currency || 'AZN'}</strong>
            {(t as any).dynamicPrice && (t as any).dynamicPrice !== t.basePrice && (
              <span className="price-dynamic-tag" title="Erkən rezervasiya və ya tələbat qiyməti">
                Dinamik: {(t as any).dynamicPrice} {t.currency || 'AZN'}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'availableSeats',
      header: 'Yerlər & Doluluq',
      render: (t: Tour) => {
        const { capacity, booked, fillPercent } = getTourOccupancy(t);
        const isDomestic = (t.type || t.category) !== 'FOREIGN';
        const vehicleInfo = getTourVehicleCapacitySummary(t);

        return (
          <div 
            className={`vendor-occupancy-cell ${isDomestic ? 'clickable' : ''}`}
            onClick={isDomestic ? (e) => handleOpenSeatMatrix(t, e) : undefined}
            title={isDomestic ? 'Avtobus oturacaq planına baxmaq üçün klikləyin' : undefined}
          >
            <div className="vendor-occupancy-text">
              <span>{booked} / {capacity} yer</span>
              <strong>%{fillPercent}</strong>
            </div>
            <div className="vendor-occupancy-track">
              <div
                className={`vendor-occupancy-fill ${fillPercent >= 90 ? 'danger' : fillPercent >= 60 ? 'warning' : 'normal'}`}
                style={{ width: `${fillPercent}%` }}
              />
            </div>
            {(isDomestic || vehicleInfo.holdCount > 0) && (
              <div className="vendor-occupancy-meta-row">
                {isDomestic && (
                  <span className="seat-plan-quick-link" title={vehicleInfo.vehicleLabel}>
                    <Bus size={11} />
                    <span>{vehicleInfo.vehicleLabel}</span>
                  </span>
                )}
                {isDomestic && (
                  <span
                    className={
                      vehicleInfo.holdCount > 0
                        ? 'vendor-hold-count-pill'
                        : 'vendor-capacity-sub-pill'
                    }
                    title={
                      vehicleInfo.holdCount > 0
                        ? `${vehicleInfo.holdCount} yer bloklanıb`
                        : 'Bütün yerlər satışa açıqdır'
                    }
                  >
                    {vehicleInfo.capacityText}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Satış Statusu',
      render: (t: Tour) => {
        const isActive = t.status === 'ACTIVE' || t.status === 'Active';
        const isToggling = togglingId === t.id;

        return (
          <div className="vendor-status-toggle-cell">
            <button
              type="button"
              className={`status-toggle-pill ${isActive ? 'active' : 'deactive'}`}
              onClick={(e) => handleToggleStatus(t, e)}
              disabled={isToggling}
              title={`Statusu dəyişmək üçün klikləyin (${isActive ? 'Deaktiv et' : 'Satışa çıxar'})`}
            >
              {isToggling ? (
                <Spinner size="sm" />
              ) : (
                <>
                  <span className="status-toggle-knob" />
                  <span className="status-toggle-text">{isActive ? 'Satışda' : 'Deaktiv'}</span>
                </>
              )}
            </button>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Əməliyyatlar',
      render: (t: Tour) => {
        const isDomestic = (t.type || t.category) !== 'FOREIGN';
        return (
          <div className="vendor-row-actions">
            {/* Quick Preview Button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={(e) => handleOpenPreview(t, e)}
              title="Sürətli Baxış (Preview)"
            >
              <Eye size={15} color="#0284c7" />
            </Button>

            {/* Clone / Duplicate Button */}
            {canMutateTours && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => handleOpenCloneModal(t, e)}
                title="Turu Nüsxələ (Klonla)"
              >
                <Copy size={15} color="#8b5cf6" />
              </Button>
            )}

            {/* Passenger Roster */}
            <Link to={`/bookings?tourId=${t.id}`} title="Sərnişin Siyahısı (Roster)">
              <Button variant="ghost" size="sm">
                <Users size={15} color="#059669" />
              </Button>
            </Link>

            {/* Seat Map */}
            {isDomestic && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => handleOpenSeatMatrix(t, e)}
                title="Oturacaq Xəritəsi (Seat Map)"
              >
                <Bus size={15} color="#3b82f6" />
              </Button>
            )}

            {/* Edit */}
            {canMutateTours && (
              <Link to={`/tours/edit/${t.id}`} title="Redaktə Et">
                <Button variant="ghost" size="sm">
                  <Edit3 size={15} color="#d97706" />
                </Button>
              </Link>
            )}

            {/* Delete */}
            {canMutateTours && (
              <Button
                variant="ghost"
                size="sm"
                onClick={(e) => handleOpenDeleteModal(t, e)}
                className="vendor-delete-btn"
                title="Sil"
              >
                <Trash2 size={15} color="#dc2626" />
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  return (
    <div className="vendor-tour-list-page">
      {/* Toast Notification */}
      {toast && (
        <div className={`vendor-toast-banner ${toast.type}`}>
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{toast.message}</span>
          <button className="toast-close" onClick={() => setToast(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* Page Header */}
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Turların İdarəsi</h1>
          <p className="vendor-page-subtitle">
            Agentliyinizin bütün turları, oturacaq planları, yer doluluğu və operativ satış nəzarəti
          </p>
        </div>
        <div className="vendor-header-btn-group">
          <Button
            variant="outline"
            onClick={handleExportExcel}
            isLoading={exporting}
            className="vendor-excel-btn"
          >
            <Download size={16} />
            <span>Excel İxrac</span>
          </Button>
          {canMutateTours && (
            <Button variant="primary" onClick={() => navigate('/tours/create')}>
              <Plus size={16} />
              <span>Yeni Tur Yarat</span>
            </Button>
          )}
        </div>
      </div>

      {/* Dynamic KPI Cards Section */}
      <div className="vendor-tour-kpi-grid">
        <div className="vendor-tour-kpi-card" onClick={() => setStatusFilter('ALL')} style={{ cursor: 'pointer' }}>
          <div className="kpi-icon-wrap blue">
            <Compass size={22} />
          </div>
          <div className="kpi-details">
            <span className="kpi-label">Cəmi Turlar</span>
            <div className="kpi-val-row">
              <strong className="kpi-value">{totalTours}</strong>
              <span className="kpi-sub-badge">
                {domesticCount} daxili, {foreignCount} xarici
              </span>
            </div>
          </div>
        </div>

        <div className="vendor-tour-kpi-card" onClick={() => setStatusFilter('ACTIVE')} style={{ cursor: 'pointer' }}>
          <div className="kpi-icon-wrap green">
            <CheckCircle2 size={22} />
          </div>
          <div className="kpi-details">
            <span className="kpi-label">Aktiv Satışda Olanlar</span>
            <div className="kpi-val-row">
              <strong className="kpi-value">{activeToursCount}</strong>
              <span className="kpi-sub-badge live">Canlı Satış</span>
            </div>
          </div>
        </div>

        <div className="vendor-tour-kpi-card">
          <div className="kpi-icon-wrap orange">
            <TrendingUp size={22} />
          </div>
          <div className="kpi-details">
            <span className="kpi-label">Orta Yer Doluluğu</span>
            <div className="kpi-val-row">
              <strong className="kpi-value">%{avgOccupancy}</strong>
              <span className="kpi-sub-badge">Agentlik ortalaması</span>
            </div>
          </div>
        </div>

        <div className="vendor-tour-kpi-card">
          <div className="kpi-icon-wrap purple">
            <Users size={22} />
          </div>
          <div className="kpi-details">
            <span className="kpi-label">Cəmi Satılmış Yer</span>
            <div className="kpi-val-row">
              <strong className="kpi-value">{totalSoldSeats}</strong>
              <span className="kpi-sub-badge">Bron edilmiş sərnişin</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Category Tabs */}
      <div className="vendor-filter-tabs">
        <button
          type="button"
          className={`vendor-filter-tab ${categoryFilter === 'ALL' ? 'active' : ''}`}
          onClick={() => setCategoryFilter('ALL')}
        >
          Bütün Turlar ({tours.length})
        </button>
        <button
          type="button"
          className={`vendor-filter-tab ${categoryFilter === 'DOMESTIC' ? 'active' : ''}`}
          onClick={() => setCategoryFilter('DOMESTIC')}
        >
          Daxili Turlar ({domesticCount})
        </button>
        <button
          type="button"
          className={`vendor-filter-tab ${categoryFilter === 'FOREIGN' ? 'active' : ''}`}
          onClick={() => setCategoryFilter('FOREIGN')}
        >
          Xarici Turlar ({foreignCount})
        </button>
      </div>

      {/* Sub-Status Filter Bar & View Mode Toggle */}
      <div className="vendor-sub-status-bar">
        <div className="status-pill-group">
          <button
            type="button"
            className={`status-filter-btn ${statusFilter === 'ALL' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ALL')}
          >
            Hamısı ({totalTours})
          </button>
          <button
            type="button"
            className={`status-filter-btn active-btn ${statusFilter === 'ACTIVE' ? 'active' : ''}`}
            onClick={() => setStatusFilter('ACTIVE')}
          >
            Satışda ({activeToursCount})
          </button>
          <button
            type="button"
            className={`status-filter-btn deactive-btn ${statusFilter === 'DEACTIVE' ? 'active' : ''}`}
            onClick={() => setStatusFilter('DEACTIVE')}
          >
            Deaktiv ({deactiveToursCount})
          </button>
          <button
            type="button"
            className={`status-filter-btn flame-btn ${statusFilter === 'NEAR_FULL' ? 'active' : ''}`}
            onClick={() => setStatusFilter('NEAR_FULL')}
          >
            Dolmaq Üzrə ({nearFullCount})
          </button>
        </div>

        <div className="vendor-view-mode-toggle" role="tablist" aria-label="Görünüş rejimi">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'TABLE'}
            className={`vendor-view-mode-btn ${viewMode === 'TABLE' ? 'active' : ''}`}
            onClick={() => setViewMode('TABLE')}
          >
            <Table2 size={15} />
            <span>Cədvəl</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'CALENDAR'}
            className={`vendor-view-mode-btn ${viewMode === 'CALENDAR' ? 'active' : ''}`}
            onClick={() => setViewMode('CALENDAR')}
          >
            <CalendarDays size={15} />
            <span>Təqvim</span>
          </button>
        </div>
      </div>

      {/* Table or Monthly Calendar View */}
      <div className="vendor-page-content">
        {viewMode === 'TABLE' ? (
          <DataTable<Tour>
            columns={columns}
            data={filteredTours}
            isLoading={loading}
            searchPlaceholder="Tur adına və ya istiqamətə görə axtarın..."
            searchField={(t: Tour) => {
              const rawRegions = Array.isArray(t.regions) ? t.regions.join(' ') : '';
              const azLabels = getTourRouteRegionLabels(t).join(' ');
              const routeStopTokens = Array.isArray(t.routeStops)
                ? t.routeStops
                    .map((s) => `${s.code || ''} ${s.name || ''} ${s.label || ''}`)
                    .join(' ')
                : '';
              return `${t.title} ${t.region || ''} ${rawRegions} ${azLabels} ${routeStopTokens} ${t.destinationCountry || ''}`;
            }}
            headerActions={
              canMutateTours ? (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => navigate('/tours/create')}
                >
                  <Plus size={16} />
                  <span>Yeni Tur Yarat</span>
                </Button>
              ) : undefined
            }
            pageSize={10}
            emptyMessage="Seçilmiş kateqoriyada və süzgəcdə heç bir tur tapılmadı."
          />
        ) : (
          <div className="vendor-tours-calendar-card">
            <div className="vendor-cal-toolbar">
              <div className="vendor-cal-nav-group">
                <button
                  type="button"
                  className="vendor-cal-nav-btn"
                  onClick={handleCalendarPrevMonth}
                  aria-label="Əvvəlki ay"
                >
                  <ChevronLeft size={18} />
                </button>
                <h2 className="vendor-cal-month-heading">
                  {AZ_MONTHS[calendarCursor.month]} {calendarCursor.year}
                </h2>
                <button
                  type="button"
                  className="vendor-cal-nav-btn"
                  onClick={handleCalendarNextMonth}
                  aria-label="Növbəti ay"
                >
                  <ChevronRight size={18} />
                </button>
                <button
                  type="button"
                  className="vendor-cal-today-btn"
                  onClick={handleCalendarToday}
                >
                  Bu gün
                </button>
              </div>

              <div className="vendor-cal-legend-bar">
                <span className="vendor-cal-legend-item">
                  <span className="vendor-cal-dot active" /> Aktiv tur
                </span>
                <span className="vendor-cal-legend-item">
                  <span className="vendor-cal-dot deactive" /> Deaktiv
                </span>
                {canMutateTours && (
                  <span className="vendor-cal-legend-tip">
                    Boş gələcək günə klikləyərək həmin tarixə yeni tur yaradın
                  </span>
                )}
              </div>
            </div>

            {loading ? (
              <div className="vendor-cal-loading">
                <Spinner size="lg" />
                <span>Turlar təqvimə yerləşdirilir...</span>
              </div>
            ) : (
              <>
                <div className="vendor-cal-weekdays-grid">
                  {AZ_WEEKDAYS_SHORT.map((wd, idx) => (
                    <div key={wd} className={`vendor-cal-weekday ${idx >= 5 ? 'weekend' : ''}`}>
                      {wd}
                    </div>
                  ))}
                </div>

                <div className="vendor-cal-days-grid">
                  {calendarGridCells.map((cell) => {
                    if (!cell.ymd || cell.dayNum === null) {
                      return <div key={cell.key} className="vendor-cal-cell empty-padding" />;
                    }

                    const dayTours = calendarToursByDate.get(cell.ymd) || [];
                    const isEmptyFutureCell =
                      dayTours.length === 0 && !cell.isPast && canMutateTours;

                    return (
                      <div
                        key={cell.key}
                        className={[
                          'vendor-cal-cell',
                          cell.isPast ? 'past' : '',
                          cell.isToday ? 'today' : '',
                          cell.isWeekend ? 'weekend' : '',
                          isEmptyFutureCell ? 'creatable-empty' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        onClick={
                          isEmptyFutureCell
                            ? () => navigate(`/tours/create?startDate=${cell.ymd}`)
                            : undefined
                        }
                        title={
                          isEmptyFutureCell
                            ? `${formatShortAzYmd(cell.ymd)} tarixində yeni tur yarat`
                            : undefined
                        }
                      >
                        <div className="vendor-cal-cell-head">
                          <span className="vendor-cal-day-num">{cell.dayNum}</span>
                          {cell.isToday && <span className="vendor-cal-today-pill">Bu gün</span>}
                          {!cell.isPast && dayTours.length > 0 && canMutateTours && (
                            <button
                              type="button"
                              className="vendor-cal-cell-add-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/tours/create?startDate=${cell.ymd}`);
                              }}
                              title={`${formatShortAzYmd(cell.ymd)} tarixində yeni tur yarat`}
                              aria-label={`${cell.ymd} tarixində yeni tur yarat`}
                            >
                              <Plus size={12} />
                            </button>
                          )}
                        </div>

                        <div className="vendor-cal-cell-events">
                          {dayTours.map((t) => {
                            const isActive = t.status === 'ACTIVE' || t.status === 'Active';
                            const occ = getTourOccupancy(t);
                            const isNearFull = occ.rawFill >= 80;
                            return (
                              <div
                                key={t.id}
                                className={`vendor-cal-tour-pill ${isActive ? 'active' : 'deactive'} ${
                                  isNearFull ? 'near-full' : ''
                                }`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewTour(t);
                                }}
                                title={`${t.title} — ${occ.booked}/${occ.capacity} yer (${
                                  isActive ? 'Satışda' : 'Deaktiv'
                                })`}
                              >
                                <div className="vendor-cal-tour-pill-main">
                                  <span className="vendor-cal-tour-title">{t.title}</span>
                                  <span className="vendor-cal-tour-occ">
                                    {occ.booked}/{occ.capacity}
                                  </span>
                                </div>
                                {canMutateTours && (
                                  <button
                                    type="button"
                                    className="vendor-cal-tour-clone-btn"
                                    onClick={(e) => handleOpenCloneModal(t, e)}
                                    title="Daha çox tarix aç (Təqvim)"
                                    aria-label={`${t.title} üçün yeni tarixlər aç`}
                                  >
                                    <Copy size={11} />
                                  </button>
                                )}
                              </div>
                            );
                          })}

                          {isEmptyFutureCell && (
                            <div className="vendor-cal-empty-create-hint">
                              <Plus size={12} />
                              <span>Yeni tur</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Docked Floating Bulk Action Toolbar */}
      {selectedTourIds.length > 0 && (
        <div className="vendor-bulk-toolbar-dock">
          <div className="bulk-toolbar-inner">
            <div className="bulk-info">
              <span className="bulk-badge">{selectedTourIds.length}</span>
              <span className="bulk-label">tur seçildi</span>
            </div>

            <div className="bulk-actions-btns">
              <button
                className="bulk-btn activate"
                onClick={() => handleBulkStatus('Active')}
                disabled={bulkUpdating}
              >
                {bulkUpdating ? <Spinner size="sm" /> : <CheckCircle2 size={15} />}
                <span>Satışa Çıxar</span>
              </button>

              <button
                className="bulk-btn deactivate"
                onClick={() => handleBulkStatus('Deactive')}
                disabled={bulkUpdating}
              >
                {bulkUpdating ? <Spinner size="sm" /> : <X size={15} />}
                <span>Deaktiv Et</span>
              </button>

              <button
                className="bulk-btn clear"
                onClick={() => setSelectedTourIds([])}
              >
                <span>Seçimi Ləğv Et</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Seat Matrix Modal */}
      <SeatMatrixModal
        isOpen={isSeatModalOpen}
        onClose={() => setIsSeatModalOpen(false)}
        tour={seatModalTour}
        onSeatUpdated={handleSeatUpdated}
      />

      {/* Quick Preview Modal (Stage 3) */}
      {previewTour && (
        <div className="vendor-preview-modal-overlay" onClick={() => setPreviewTour(null)}>
          <div className="vendor-preview-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="preview-modal-header">
              <div className="preview-title-wrap">
                <Badge variant={previewTour.type === 'FOREIGN' ? 'info' : 'success'} pill>
                  {previewTour.type === 'FOREIGN' ? 'Xarici Tur' : 'Daxili Tur'}
                </Badge>
                <h3>{previewTour.title}</h3>
              </div>
              <button className="preview-close-btn" onClick={() => setPreviewTour(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="preview-modal-body">
              <div className="preview-hero-img-wrap">
                <img
                  src={extractImageList(previewTour.images, [
                    'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600'
                  ])[0]}
                  alt={previewTour.title}
                  className="preview-hero-img"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=600';
                  }}
                />
                <div className="preview-hero-overlay">
                  {(() => {
                    const priceInfo = getTourPriceSummary(previewTour);
                    return (
                      <span className="preview-price-tag">
                        {priceInfo.isPackageMode
                          ? `${priceInfo.rangeText} • ${priceInfo.packageCount} paket`
                          : `${previewTour.basePrice || (previewTour as any).price} ${previewTour.currency || 'AZN'}`}
                      </span>
                    );
                  })()}
                </div>
              </div>

              <div className="preview-details-grid">
                <div className="preview-detail-item preview-detail-full">
                  <Compass size={16} color="#4f46e5" />
                  <div>
                    <strong>Marşrut:</strong>
                    <p>
                      {(previewTour.type || previewTour.category) === 'FOREIGN'
                        ? (formatTourRouteText({ ...previewTour, type: 'FOREIGN' }) ||
                            previewTour.destinationCountry ||
                            previewTour.region ||
                            '—')
                        : (formatTourRouteText(previewTour) || previewTour.region || '—')}
                    </p>
                  </div>
                </div>

                <div className="preview-detail-item">
                  <Calendar size={16} color="#0284c7" />
                  <div>
                    <strong>Tarix:</strong>
                    <p>{formatAzDate(previewTour.startDate)} — {formatAzDate(previewTour.endDate)}</p>
                  </div>
                </div>

                {(previewTour.type || previewTour.category) === 'FOREIGN' ? (
                  (() => {
                    const countries = getTourRouteRegionLabels({
                      ...previewTour,
                      type: 'FOREIGN',
                    });
                    if (countries.length > 1) {
                      return (
                        <div className="preview-detail-item">
                          <Globe size={16} color="#635bff" />
                          <div>
                            <strong>Əhatə Olunan Ölkələr ({countries.length}):</strong>
                            <p>{countries.join(' • ')}</p>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="preview-detail-item">
                        <Plane size={16} color="#635bff" />
                        <div>
                          <strong>Uçuş Statusu:</strong>
                          <p>
                            {previewTour.flightIncluded ?? previewTour.hasFlight
                              ? 'Aviabilet daxildir'
                              : 'Aviabilet daxil deyil'}
                          </p>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="preview-detail-item">
                    <MapPin size={16} color="#ef4444" />
                    <div>
                      <strong>Toplanış Məntəqəsi:</strong>
                      <p>{previewTour.meetingPoint || previewTour.meetingPointAddress || 'Məlumat qeyd edilməyib'}</p>
                    </div>
                  </div>
                )}

                <div className="preview-detail-item">
                  <Bus size={16} color="#8b5cf6" />
                  <div>
                    <strong>Nəqliyyat & Tutum:</strong>
                    <p>
                      {(previewTour.type || previewTour.category) === 'FOREIGN'
                        ? `${previewTour.capacity || 25} nəfərlik qrup`
                        : (() => {
                            const vehicleInfo = getTourVehicleCapacitySummary(previewTour);
                            return `${vehicleInfo.vehicleLabel} • ${vehicleInfo.capacityText}`;
                          })()}
                    </p>
                  </div>
                </div>

                <div className="preview-detail-item">
                  <CheckCheck size={16} color="#10b981" />
                  <div>
                    <strong>Satış Statusu:</strong>
                    <p>{previewTour.status === 'ACTIVE' || previewTour.status === 'Active' ? 'Satışda' : 'Deaktiv'}</p>
                  </div>
                </div>

                {(previewTour.type || previewTour.category) === 'FOREIGN' && (
                  <>
                    <div className="preview-detail-item">
                      <Building2 size={16} color="#0ea5e9" />
                      <div>
                        <strong>Otellər:</strong>
                        <p>
                          {Array.isArray(previewTour.hotelOptions) &&
                          previewTour.hotelOptions.length > 0
                            ? `${previewTour.hotelOptions.length} otel seçimi`
                            : previewTour.hotelName
                            ? `${previewTour.hotelName}${previewTour.hotelCategory ? ` (${previewTour.hotelCategory})` : ''}`
                            : 'Qeyd edilməyib'}
                        </p>
                      </div>
                    </div>

                    <div className="preview-detail-item">
                      <ArrowRightLeft size={16} color="#635bff" />
                      <div>
                        <strong>Şəhərlərarası Transferlər:</strong>
                        <p>
                          {Array.isArray(previewTour.intercityTransfers) &&
                          previewTour.intercityTransfers.length > 0
                            ? `${previewTour.intercityTransfers.length} transfer`
                            : '0 transfer (tək şəhər)'}
                        </p>
                      </div>
                    </div>
                  </>
                )}

                {(previewTour.type || previewTour.category) === 'FOREIGN' && previewTour.flightDetails && (
                  <div className="preview-detail-item preview-detail-full preview-flight-summary">
                    <Plane size={16} color="#4f46e5" />
                    <div className="preview-flight-summary-body">
                      <strong>Uçuş Detalları:</strong>
                      <div className="preview-flight-lines">
                        <div className="preview-flight-line">
                          <span className="preview-flight-tag">Gediş</span>
                          <span>
                            {previewTour.flightDetails.outbound.airline}
                            {previewTour.flightDetails.outbound.flightNumber
                              ? ` (${previewTour.flightDetails.outbound.flightNumber})`
                              : ''}
                            {' • '}
                            {formatAzDate(previewTour.flightDetails.outbound.departureDate)}{' '}
                            {previewTour.flightDetails.outbound.departureTime} →{' '}
                            {previewTour.flightDetails.outbound.arrivalTime}
                            {previewTour.flightDetails.outbound.arrivalDate &&
                            previewTour.flightDetails.outbound.arrivalDate !==
                              previewTour.flightDetails.outbound.departureDate
                              ? ` (${formatAzDate(previewTour.flightDetails.outbound.arrivalDate)})`
                              : ''}
                            {' • '}
                            {formatFlightDuration(previewTour.flightDetails.outbound.durationMinutes)}
                          </span>
                        </div>
                        <div className="preview-flight-line">
                          <span className="preview-flight-tag">Dönüş</span>
                          <span>
                            {previewTour.flightDetails.return.airline}
                            {previewTour.flightDetails.return.flightNumber
                              ? ` (${previewTour.flightDetails.return.flightNumber})`
                              : ''}
                            {' • '}
                            {formatAzDate(previewTour.flightDetails.return.departureDate)}{' '}
                            {previewTour.flightDetails.return.departureTime} →{' '}
                            {previewTour.flightDetails.return.arrivalTime}
                            {previewTour.flightDetails.return.arrivalDate &&
                            previewTour.flightDetails.return.arrivalDate !==
                              previewTour.flightDetails.return.departureDate
                              ? ` (${formatAzDate(previewTour.flightDetails.return.arrivalDate)})`
                              : ''}
                            {' • '}
                            {formatFlightDuration(previewTour.flightDetails.return.durationMinutes)}
                          </span>
                        </div>
                        {Array.isArray(previewTour.flightDetails.additionalFlights) &&
                          previewTour.flightDetails.additionalFlights.length > 0 && (
                            <div className="preview-flight-line is-extra">
                              <span className="preview-flight-tag extra">
                                +{previewTour.flightDetails.additionalFlights.length} əlavə reys
                              </span>
                              <span>
                                {previewTour.flightDetails.additionalFlights
                                  .map(
                                    (f) =>
                                      `${f.label || getFlightDirectionLabel(f.direction)}: ${f.airline} (${f.departureTime} → ${f.arrivalTime})`
                                  )
                                  .join(' • ')}
                              </span>
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                )}
                {(previewTour.type || previewTour.category) === 'FOREIGN' &&
                  Array.isArray(previewTour.hotelOptions) &&
                  previewTour.hotelOptions.length > 0 && (
                    <div className="preview-detail-item preview-detail-full preview-foreign-hotels-summary">
                      <Building2 size={16} color="#0ea5e9" />
                      <div className="preview-flight-summary-body">
                        <strong>Otel Seçimləri ({previewTour.hotelOptions.length}):</strong>
                        <div className="preview-foreign-list">
                          {previewTour.hotelOptions.map((h, idx) => (
                            <div key={h.id || idx} className="preview-foreign-row">
                              <div className="preview-foreign-row-main">
                                <strong>{h.hotelName}</strong>
                                <span className="preview-flight-tag">{h.hotelCategory}</span>
                                {h.mealPlan && (
                                  <span className="preview-foreign-muted">{h.mealPlan}</span>
                                )}
                                {h.notes && (
                                  <span className="preview-foreign-notes">• {h.notes}</span>
                                )}
                              </div>
                              <strong className="preview-foreign-price">
                                {h.price} {previewTour.currency || 'AZN'}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                {(previewTour.type || previewTour.category) === 'FOREIGN' &&
                  Array.isArray(previewTour.intercityTransfers) &&
                  previewTour.intercityTransfers.length > 0 && (
                    <div className="preview-detail-item preview-detail-full preview-foreign-transfers-summary">
                      <ArrowRightLeft size={16} color="#635bff" />
                      <div className="preview-flight-summary-body">
                        <strong>
                          Şəhərlərarası Transferlər ({previewTour.intercityTransfers.length}):
                        </strong>
                        <div className="preview-foreign-list">
                          {previewTour.intercityTransfers.map((tr, idx) => (
                            <div key={tr.id || idx} className="preview-foreign-row">
                              <div className="preview-foreign-row-main">
                                <span className="preview-flight-tag extra">
                                  {tr.transferDate ? formatAzDate(tr.transferDate) : '—'}{' '}
                                  {tr.transferTime || ''}
                                </span>
                                <strong>
                                  {tr.fromLocation} → {tr.toLocation}
                                </strong>
                                <span className="preview-foreign-muted">
                                  ({tr.transportType})
                                </span>
                                {tr.notes && (
                                  <span className="preview-foreign-notes">• {tr.notes}</span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
              </div>

              {(() => {
                const isDomesticPreview = (previewTour.type || previewTour.category) !== 'FOREIGN';
                if (!isDomesticPreview) return null;
                const previewMapPoints = buildTourMapPoints({
                  meetingPoint: previewTour.meetingPoint || previewTour.meetingPointAddress,
                  meetingLat: previewTour.meetingLat ?? previewTour.meetingPointLat,
                  meetingLng: previewTour.meetingLng ?? previewTour.meetingPointLng,
                  regions:
                    previewTour.regions && previewTour.regions.length > 0
                      ? previewTour.regions
                      : previewTour.region
                      ? [previewTour.region]
                      : undefined,
                  routeStops: previewTour.routeStops,
                });
                if (previewMapPoints.length === 0) return null;
                return (
                  <TourRouteMap
                    points={previewMapPoints}
                    fallbackAddress={previewTour.meetingPoint || previewTour.meetingPointAddress}
                    title="Tur Marşrutu Xəritəsi"
                    height={210}
                  />
                );
              })()}

              {previewTour.description && (
                <div className="preview-desc-section">
                  <strong>Tur Haqqında:</strong>
                  <p>{previewTour.description}</p>
                </div>
              )}

              {(() => {
                const priceInfo = getTourPriceSummary(previewTour);
                if (priceInfo.isPackageMode) {
                  return (
                    <div className="preview-packages-section">
                      <div className="preview-packages-header">
                        <strong>Paketlər ({priceInfo.packageCount})</strong>
                        <span className="preview-packages-range">{priceInfo.rangeText}</span>
                      </div>
                      <div className="preview-packages-grid">
                        {priceInfo.packages.map((pkg, idx) => (
                          <div key={pkg.id || idx} className="preview-package-card">
                            <div className="preview-package-card-top">
                              <strong>{pkg.name}</strong>
                              <span className="preview-package-price">
                                {pkg.price} {priceInfo.currencyLabel}
                              </span>
                            </div>
                            {pkg.dynamicPrice !== undefined &&
                              pkg.dynamicPrice !== null &&
                              pkg.dynamicPrice !== pkg.price && (
                                <div className="preview-package-dynamic">
                                  Dinamik: {pkg.dynamicPrice} {priceInfo.currencyLabel}
                                </div>
                              )}
                            {Array.isArray(pkg.inclusions) && pkg.inclusions.length > 0 && (
                              <ul className="preview-package-inclusions">
                                {pkg.inclusions.map((inc, i) => (
                                  <li key={i}>{inc}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                }

                if (previewTour.inclusions && previewTour.inclusions.length > 0) {
                  return (
                    <div className="preview-inclusions-section">
                      <strong>Qiymətə Daxildir:</strong>
                      <ul>
                        {previewTour.inclusions.map((inc, i) => (
                          <li key={i}>{inc}</li>
                        ))}
                      </ul>
                    </div>
                  );
                }

                return null;
              })()}
            </div>

            <div className="preview-modal-footer">
              <Button variant="secondary" onClick={() => setPreviewTour(null)}>
                Bağla
              </Button>
              {(previewTour.type || previewTour.category) !== 'FOREIGN' && (
                <Button
                  variant="outline"
                  onClick={(e) => {
                    const target = previewTour;
                    setPreviewTour(null);
                    handleOpenSeatMatrix(target, e);
                  }}
                >
                  <Bus size={15} />
                  <span>Oturacaq Planı</span>
                </Button>
              )}
              {canMutateTours && (
                <Button
                  variant="outline"
                  onClick={(e) => {
                    const target = previewTour;
                    setPreviewTour(null);
                    handleOpenCloneModal(target, e);
                  }}
                >
                  <CalendarDays size={15} />
                  <span>Yeni Tarixlər Aç</span>
                </Button>
              )}
              {canMutateTours && (
                <Button
                  variant="primary"
                  onClick={() => {
                    const id = previewTour.id;
                    setPreviewTour(null);
                    navigate(`/tours/edit/${id}`);
                  }}
                >
                  <Edit3 size={15} />
                  <span>Turu Redaktə Et</span>
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Təqvim & Çoxlu Tarix Açma Modalı */}
      {cloneTourTarget && (
        <div className="vendor-clone-modal-overlay" onClick={() => setCloneTourTarget(null)}>
          <div className="vendor-clone-modal-card vendor-clone-calendar-modal" onClick={(e) => e.stopPropagation()}>
            <div className="clone-modal-header">
              <div className="clone-icon-wrap">
                <CalendarDays size={22} />
              </div>
              <div className="clone-modal-head-text">
                <h3>Təqvim & Çoxlu Tarix Açma Modalı</h3>
                <p className="clone-modal-sub">
                  “<strong>{cloneTourTarget.title}</strong>” turunun marşrutu, qiyməti və oturacaq konfiqurasiyası seçilmiş tarixlərə kopyalanacaq.
                </p>
              </div>
              <button
                type="button"
                className="preview-close-btn"
                onClick={() => setCloneTourTarget(null)}
                aria-label="Bağla"
              >
                <X size={20} />
              </button>
            </div>

            <div className="clone-modal-body">
              <TourMultiDateCalendar
                selectedDates={cloneDates}
                onChange={setCloneDates}
                existingDates={cloneExistingDates}
                minDate={todayYmd}
                durationDays={cloneDurationDays}
                showPresets
                showSelectedSummary
                existingBadgeLabel="Bu seriyada artıq açıqdır"
              />

              <div className="clone-config-grid">
                <div className="clone-input-group">
                  <label className="clone-input-label" htmlFor="clone-duration-days">
                    <Clock size={13} />
                    <span>Turun müddəti (gün)</span>
                  </label>
                  <input
                    id="clone-duration-days"
                    type="number"
                    min={1}
                    max={30}
                    className="clone-text-input"
                    value={cloneDurationDays}
                    onChange={(e) =>
                      setCloneDurationDays(Math.max(1, Math.min(30, parseInt(e.target.value, 10) || 1)))
                    }
                  />
                </div>

                <div className="clone-input-group">
                  <label className="clone-input-label">Başlıq rejimi:</label>
                  <div className="clone-title-mode-pills">
                    <button
                      type="button"
                      className={`clone-mode-pill ${cloneTitleMode === 'SAME' ? 'active' : ''}`}
                      onClick={() => setCloneTitleMode('SAME')}
                    >
                      Eyni başlıqla
                    </button>
                    <button
                      type="button"
                      className={`clone-mode-pill ${cloneTitleMode === 'WITH_DATE' ? 'active' : ''}`}
                      onClick={() => setCloneTitleMode('WITH_DATE')}
                    >
                      Başlığa tarix əlavə et
                    </button>
                  </div>
                </div>
              </div>

              <div className="clone-input-group">
                <label className="clone-input-label" htmlFor="clone-title-input">
                  Turun Başlığı:
                </label>
                <input
                  id="clone-title-input"
                  type="text"
                  className="clone-text-input"
                  value={cloneTitle}
                  onChange={(e) => setCloneTitle(e.target.value)}
                  placeholder="Turun adı..."
                />
                {cloneTitleMode === 'WITH_DATE' && cloneDates.length > 0 && (
                  <span className="clone-title-preview">
                    <Sparkles size={12} />
                    <span>
                      Nümunə: “{cloneTitle.trim() || cloneTourTarget.title} ({formatShortAzYmd(cloneDates[0])})”
                    </span>
                  </span>
                )}
              </div>

              <p className="clone-notice-note">
                Qeyd: Seçilmiş bütün tarixlər avtomatik olaraq 'Active' statusunda yaradılacaq və mövcud bloklanmış xidməti oturacaqlar qorunacaq.
              </p>
            </div>

            <div className="clone-modal-footer">
              <Button
                variant="secondary"
                onClick={() => setCloneTourTarget(null)}
                disabled={isCloning}
              >
                İmtina Et
              </Button>
              <Button
                variant="primary"
                onClick={handleConfirmClone}
                isLoading={isCloning}
                disabled={cloneDates.length === 0 || !cloneTitle.trim()}
              >
                <Copy size={15} />
                <span>
                  {cloneDates.length > 1
                    ? `${cloneDates.length} Tarix Üçün Yarat`
                    : 'Nüsxələ və Yarat'}
                </span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Confirmation Modal */}
      {tourToDelete && (
        <div className="vendor-delete-modal-overlay" onClick={() => setTourToDelete(null)}>
          <div className="vendor-delete-modal" onClick={(e) => e.stopPropagation()}>
            <div className="delete-modal-header">
              <div className="delete-warning-icon">
                <AlertTriangle size={24} />
              </div>
              <div>
                <h3>Turu Silmək İstəyirsiniz?</h3>
                <p className="delete-modal-sub">
                  “<strong>{tourToDelete.title}</strong>” turunu silmək üzrəsiniz.
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="delete-modal-error">
                <AlertTriangle size={16} />
                <span>{deleteError}</span>
              </div>
            )}

            <p className="delete-modal-notice">
              Diqqət: Əgər bu tur üzrə təsdiqlənmiş sərnişin rezervasiyaları varsa, təhlükəsizlik məqsədilə tur silinməyəcək. Belə halda turun statusunu sadəcə “Deaktiv” edə bilərsiniz.
            </p>

            <div className="delete-modal-actions">
              <Button
                variant="secondary"
                onClick={() => setTourToDelete(null)}
                disabled={deleting}
              >
                İmtina Et
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmDelete}
                isLoading={deleting}
              >
                Bəli, Turu Sil
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TourListPage;
