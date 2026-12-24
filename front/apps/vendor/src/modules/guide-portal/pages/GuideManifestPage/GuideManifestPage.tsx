import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  Bus,
  Phone,
  PhoneCall,
  MessageCircle,
  Camera,
  QrCode,
  Search,
  CheckCircle2,
  Clock,
  LayoutGrid,
  ListFilter,
  RefreshCw,
  UserCheck,
  AlertTriangle,
  FileSpreadsheet,
  CheckCheck,
  Lock,
  Printer,
  Settings,
  StickyNote,
  Compass,
  X,
  RotateCcw,
} from 'lucide-react';
import { ConfirmModal, buildGoogleMapsDirectionsUrl } from '@toursales/ui';
import { guideApi } from '../../guideApi';
import { vendorFinanceApi } from '../../../finance/vendorFinanceApi';
import {
  AssignGuidePayload,
  GuideManifestResponse,
  GuidePassenger,
  GuideSeatItem,
  GuideStaffItem,
  GuideTourItem,
  buildTourMapPoints,
  resolveVehicleSpec,
  groupSeatsIntoLayoutRows,
  formatVehicleDisplayName,
} from '@toursales/types';
import { CameraQrScannerModal } from '../../components/CameraQrScannerModal/CameraQrScannerModal';
import { OfflineSyncBanner } from '../../components/OfflineSyncBanner/OfflineSyncBanner';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import { useVendorToast } from '@/shared/context/VendorToastContext';
import { vendorSocketService } from '@/shared/services/vendorSocketService';
import './GuideManifestPage.css';

const formatAzDate = (dateStr?: string) => {
  if (!dateStr) return 'Təyin edilməyib';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr',
    ];
    const day = d.getDate();
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day} ${month} ${year}, saat ${hours}:${mins}`;
  } catch {
    return dateStr;
  }
};

const formatAzShortDate = (dateStr?: string) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const months = [
    'Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn',
    'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek',
  ];
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} • ${hours}:${mins}`;
};

const displayOperationalValue = (val?: string | null): string => {
  if (!val) return 'Təyin edilməyib';
  const trimmed = val.trim();
  return trimmed || 'Təyin edilməyib';
};

const getBakuDateKey = (value?: string | Date | null): string | null => {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Baku',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback below if Intl timeZone is unavailable
  }
  const utcPlus4 = new Date(d.getTime() + 4 * 60 * 60 * 1000);
  return utcPlus4.toISOString().slice(0, 10);
};

const computeIsNotTodayTour = (tour?: GuideManifestResponse['tour'] | null): boolean => {
  if (!tour) return false;
  const tourAny = tour as GuideManifestResponse['tour'] & { isNotTodayTour?: boolean };
  if (typeof tourAny.isNotTodayTour === 'boolean') {
    return tourAny.isNotTodayTour;
  }
  const todayKey = getBakuDateKey(new Date());
  const startKey = getBakuDateKey(tour.startDate);
  if (!todayKey || !startKey) return false;
  const rawEndKey = getBakuDateKey(tour.endDate);
  const endKey = rawEndKey && rawEndKey >= startKey ? rawEndKey : startKey;
  const isTodayTour = todayKey >= startKey && todayKey <= endKey;
  return !isTodayTour;
};

const isDebtorPassenger = (p: GuidePassenger): boolean =>
  Boolean(p.hasRemainingDebt) || (p.remainingBalance ?? 0) > 0;

const selectNearestTourId = (tours: GuideTourItem[]): string => {
  if (!tours || tours.length === 0) return '';
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const todayTs = startOfToday.getTime();

  const upcoming = [...tours]
    .filter((t) => new Date(t.startDate).getTime() >= todayTs)
    .sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

  if (upcoming.length > 0) {
    return upcoming[0].id;
  }

  const recent = [...tours].sort(
    (a, b) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime()
  );
  return recent[0]?.id || '';
};

export const GuideManifestPage: React.FC = () => {
  const { tourId: paramTourId } = useParams<{ tourId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryTourId = searchParams.get('tourId') || '';
  const urlTourId = paramTourId || queryTourId;

  const { activeAgencyRole } = useVendorAuth();
  const canAssignGuide = activeAgencyRole === 'OWNER' || activeAgencyRole === 'MANAGER';
  const toast = useVendorToast();

  const [tours, setTours] = useState<GuideTourItem[]>([]);
  const [toursLoaded, setToursLoaded] = useState(false);
  const [selectedTourId, setSelectedTourId] = useState<string>(urlTourId);
  const [staff, setStaff] = useState<GuideStaffItem[]>([]);

  const [manifest, setManifest] = useState<GuideManifestResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'SEATS' | 'LIST'>('LIST');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'PENDING' | 'CHECKED' | 'DEBT' | 'EMPTY'>('ALL');

  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState(false);
  const [isBulkCheckingIn, setIsBulkCheckingIn] = useState(false);
  const [canExportManifest, setCanExportManifest] = useState(true);
  const [busyBoardingKeys, setBusyBoardingKeys] = useState<Record<string, boolean>>({});
  const silentSyncTimerRef = useRef<number | null>(null);

  // AssignGuideModal state (OWNER & MANAGER only)
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignGuideId, setAssignGuideId] = useState('');
  const [assignDriverName, setAssignDriverName] = useState('');
  const [assignDriverPhone, setAssignDriverPhone] = useState('');
  const [assignBusPlate, setAssignBusPlate] = useState('');
  const [assignMeetingPoint, setAssignMeetingPoint] = useState('');
  const [assignDepartureNotes, setAssignDepartureNotes] = useState('');
  const [assignSaving, setAssignSaving] = useState(false);

  // Load tours list & resolve nearest upcoming tour when no URL tourId is provided
  useEffect(() => {
    let cancelled = false;

    const initTours = async () => {
      try {
        setLoading(true);
        setError(null);

        const [toursData, staffData] = await Promise.all([
          guideApi.getGuideTours(),
          canAssignGuide ? guideApi.getCompanyGuides().catch(() => []) : Promise.resolve([]),
        ]);

        if (cancelled) return;

        setTours(toursData);
        setStaff(staffData);
        setToursLoaded(true);

        if (urlTourId) {
          setSelectedTourId(urlTourId);
        } else {
          const nearestId = selectNearestTourId(toursData);
          setSelectedTourId(nearestId);
          if (!nearestId) {
            setManifest(null);
            setLoading(false);
          }
        }
      } catch (err: any) {
        if (cancelled) return;
        setToursLoaded(true);
        if (urlTourId) {
          setSelectedTourId(urlTourId);
        } else {
          setError(err?.response?.data?.msg || err?.response?.data?.message || err.message || 'Turlar yüklənərkən xəta baş verdi');
          setLoading(false);
        }
      }
    };

    initTours();

    return () => {
      cancelled = true;
    };
  }, [urlTourId, canAssignGuide]);

  useEffect(() => {
    vendorFinanceApi
      .getCurrentSubscription()
      .then((sub) => {
        if (sub?.entitlements) {
          setCanExportManifest(sub.entitlements.canExportManifest);
        }
      })
      .catch(() => {});
  }, []);

  const fetchManifest = useCallback(async (targetTourId?: string) => {
    const idToLoad = targetTourId || selectedTourId;
    if (!idToLoad) return;
    try {
      setLoading(true);
      setError(null);
      const data = await guideApi.getGuideManifest(idToLoad);
      setManifest(data);
    } catch (err: any) {
      setManifest(null);
      setError(err?.response?.data?.msg || err?.response?.data?.message || err.message || 'Manifest yüklənərkən xəta baş verdi');
    } finally {
      setLoading(false);
    }
  }, [selectedTourId]);

  useEffect(() => {
    if (selectedTourId) {
      fetchManifest(selectedTourId);
    }
  }, [selectedTourId, fetchManifest]);

  const silentRefreshManifest = useCallback(async (targetTourId: string) => {
    if (!targetTourId) return;
    try {
      const data = await guideApi.getGuideManifest(targetTourId);
      setManifest(data);
      setTours((prev) =>
        prev.map((t) =>
          t.id === targetTourId
            ? {
                ...t,
                busCapacity: data.tour.busCapacity,
                sellableCapacity: data.stats.sellableCapacity ?? data.stats.totalCapacity,
                vendorHoldCount: data.stats.vendorHoldCount,
                emptySeatsCount: data.stats.emptySeatsCount,
                totalBookedSeats: data.stats.totalBookedSeats,
                checkedInCount: data.stats.checkedInCount,
                pendingCount: data.stats.pendingCount,
                progressPercent: data.stats.progressPercentage,
                boardingProgressPercent: data.stats.boardingProgressPercent,
              }
            : t
        )
      );
    } catch {
      // Non-blocking background sync
    }
  }, []);

  useEffect(() => {
    if (!selectedTourId) return;

    vendorSocketService.joinTour(selectedTourId);

    const scheduleRefresh = () => {
      if (silentSyncTimerRef.current) {
        window.clearTimeout(silentSyncTimerRef.current);
      }
      silentSyncTimerRef.current = window.setTimeout(() => {
        silentSyncTimerRef.current = null;
        silentRefreshManifest(selectedTourId);
      }, 180);
    };

    const unsubLocked = vendorSocketService.onSeatsLocked((payload: any) => {
      if (payload?.tourId === selectedTourId) {
        scheduleRefresh();
      }
    });

    const unsubReleased = vendorSocketService.onSeatsReleased((payload: any) => {
      if (payload?.tourId === selectedTourId) {
        scheduleRefresh();
      }
    });

    return () => {
      if (silentSyncTimerRef.current) {
        window.clearTimeout(silentSyncTimerRef.current);
        silentSyncTimerRef.current = null;
      }
      vendorSocketService.leaveTour(selectedTourId);
      unsubLocked();
      unsubReleased();
    };
  }, [selectedTourId, silentRefreshManifest]);

  const refreshAll = async () => {
    await Promise.all([
      fetchManifest(selectedTourId),
      guideApi.getGuideTours().then(setTours).catch(() => {}),
    ]);
  };

  const handleTourSwitch = (nextTourId: string) => {
    if (!nextTourId || nextTourId === selectedTourId) return;
    setFilterStatus('ALL');
    setSearchQuery('');
    setSelectedTourId(nextTourId);
    if (paramTourId) {
      navigate(`/guide/manifest/${nextTourId}`);
    } else {
      setSearchParams({ tourId: nextTourId }, { replace: true });
    }
  };

  // Explicit board / undo-board single passenger check-in (never blindly inverts)
  const handleToggle = async (bookingId: string, seatNumber?: number, currentCheckedIn?: boolean) => {
    if (!selectedTourId) return;
    const actionKey = `${bookingId}-${seatNumber ?? 'all'}`;
    if (busyBoardingKeys[actionKey]) return;

    const targetIsCheckedIn = Boolean(currentCheckedIn);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (targetIsCheckedIn) {
        toast.warning('Oflayn rejimdə miniyi geri almaq mümkün deyil. İnternet bağlantısı bərpa olunduqda yenidən cəhd edin.');
        return;
      }

      try {
        const key = `offline_scans_${selectedTourId}`;
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        existing.push({
          tourId: selectedTourId,
          bookingId,
          seatNumber,
          ...(seatNumber !== undefined ? { seatNumbers: [seatNumber] } : {}),
          desiredState: true,
          queuedAt: new Date().toISOString(),
        });
        localStorage.setItem(key, JSON.stringify(existing));
        window.dispatchEvent(new Event('offline-scans-updated'));

        setManifest((prev) => {
          if (!prev) return prev;
          const updatedPassengers = prev.passengers.map((p) => {
            if (p.bookingId === bookingId && (seatNumber === undefined || p.seatNumber === seatNumber)) {
              return { ...p, isCheckedIn: true };
            }
            return p;
          });
          const updatedSeatMap = prev.seatMap.map((s) => {
            if (s.passenger && s.passenger.bookingId === bookingId && (seatNumber === undefined || s.seatNumber === seatNumber)) {
              return {
                ...s,
                status: 'CHECKED_IN' as const,
                passenger: { ...s.passenger, isCheckedIn: true },
              };
            }
            return s;
          });
          const checkedInCount = updatedPassengers.filter((p) => p.isCheckedIn).length;
          const total = updatedPassengers.length;
          const sellable = prev.stats.sellableCapacity ?? prev.stats.totalCapacity ?? total;
          return {
            ...prev,
            passengers: updatedPassengers,
            seatMap: updatedSeatMap,
            stats: {
              ...prev.stats,
              checkedInCount,
              pendingCount: Math.max(0, total - checkedInCount),
              progressPercentage: total > 0 ? Math.round((checkedInCount / total) * 100) : 0,
              boardingProgressPercent: sellable > 0 ? Math.round((checkedInCount / sellable) * 100) : 0,
            },
          };
        });
        toast.info('Oflayn növbəyə əlavə edildi. İnternet bərpa olunduqda sinxronlaşdırılacaq.');
      } catch {
        toast.error('Oflayn yaddaşa yazıla bilmədi.');
      }
      return;
    }

    try {
      setBusyBoardingKeys((prev) => ({ ...prev, [actionKey]: true }));

      const res = targetIsCheckedIn
        ? await guideApi.undoBoardPassenger(bookingId, { tourId: selectedTourId, seatNumber })
        : await guideApi.boardPassenger(bookingId, { tourId: selectedTourId, seatNumber });

      if (res?.alreadyCheckedIn) {
        toast.info(res.message || 'Sərnişin artıq mindirilib.');
      } else if (res?.alreadyPending) {
        toast.info(res.message || 'Sərnişin artıq gözləmə statusundadır.');
      }

      const nextCheckedIn = Boolean(res.isCheckedIn);
      const nextCheckedInAt = nextCheckedIn ? (res.checkedInAt ?? null) : null;
      const nextCheckedInBy = nextCheckedIn ? (res.checkedInBy ?? null) : null;

      let nextCheckedCount = 0;
      let nextTotalCount = 0;

      setManifest((prev) => {
        if (!prev) return prev;
        const updatedPassengers = prev.passengers.map((p) => {
          if (p.bookingId === bookingId && (seatNumber === undefined || p.seatNumber === seatNumber)) {
            const matchedServerPass = Array.isArray(res.passengers)
              ? res.passengers.find((sp) => Number(sp.seatNumber) === Number(p.seatNumber))
              : undefined;
            const rowCheckedIn =
              typeof matchedServerPass?.isCheckedIn === 'boolean'
                ? matchedServerPass.isCheckedIn
                : nextCheckedIn;
            return {
              ...p,
              isCheckedIn: rowCheckedIn,
              checkedInAt: rowCheckedIn ? (matchedServerPass?.checkedInAt ?? nextCheckedInAt) : null,
              checkedInBy: rowCheckedIn ? (matchedServerPass?.checkedInBy ?? nextCheckedInBy) : null,
            };
          }
          return p;
        });

        const updatedSeatMap = prev.seatMap.map((s) => {
          if (s.passenger && s.passenger.bookingId === bookingId && (seatNumber === undefined || s.seatNumber === seatNumber)) {
            const matchedPassenger = updatedPassengers.find(
              (up) => up.bookingId === bookingId && up.seatNumber === s.seatNumber
            );
            const seatCheckedIn = matchedPassenger ? matchedPassenger.isCheckedIn : nextCheckedIn;
            return {
              ...s,
              status: (seatCheckedIn ? 'CHECKED_IN' : 'RESERVED') as GuideSeatItem['status'],
              passenger: matchedPassenger || {
                ...s.passenger,
                isCheckedIn: seatCheckedIn,
                checkedInAt: seatCheckedIn ? nextCheckedInAt : null,
              },
            };
          }
          return s;
        });

        nextCheckedCount = updatedPassengers.filter((p) => p.isCheckedIn).length;
        nextTotalCount = updatedPassengers.length;
        const sellable = prev.stats.sellableCapacity ?? prev.stats.totalCapacity ?? nextTotalCount;

        return {
          ...prev,
          passengers: updatedPassengers,
          seatMap: updatedSeatMap,
          stats: {
            ...prev.stats,
            checkedInCount: nextCheckedCount,
            pendingCount: Math.max(0, nextTotalCount - nextCheckedCount),
            progressPercentage: nextTotalCount > 0 ? Math.round((nextCheckedCount / nextTotalCount) * 100) : 0,
            boardingProgressPercent: sellable > 0 ? Math.round((nextCheckedCount / sellable) * 100) : 0,
          },
        };
      });

      if (nextTotalCount > 0 || manifest) {
        const currentTotal = nextTotalCount || manifest?.passengers.length || 0;
        const currentChecked = nextTotalCount > 0
          ? nextCheckedCount
          : (manifest?.passengers || []).filter((p) => {
              if (p.bookingId === bookingId && (seatNumber === undefined || p.seatNumber === seatNumber)) {
                return nextCheckedIn;
              }
              return p.isCheckedIn;
            }).length;

        setTours((prev) =>
          prev.map((t) => {
            if (t.id !== selectedTourId) return t;
            const sellable = t.sellableCapacity ?? t.busCapacity ?? 0;
            return {
              ...t,
              checkedInCount: currentChecked,
              pendingCount: Math.max(0, currentTotal - currentChecked),
              progressPercent: currentTotal > 0 ? Math.round((currentChecked / currentTotal) * 100) : 0,
              boardingProgressPercent: sellable > 0 ? Math.round((currentChecked / sellable) * 100) : 0,
            };
          })
        );
      }
    } catch (err: any) {
      toast.error(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          err?.message ||
          'Minik statusu dəyişdirilərkən xəta baş verdi.'
      );
    } finally {
      setBusyBoardingKeys((prev) => {
        const copy = { ...prev };
        delete copy[actionKey];
        return copy;
      });
    }
  };

  // Bulk check-in handler
  const handleBulkCheckIn = () => {
    if (!manifest || !selectedTourId) return;
    const pending = manifest.passengers.filter((p) => !p.isCheckedIn).length;
    if (pending === 0) {
      toast.info('Bütün sərnişinlər artıq mindirilib.');
      return;
    }
    setIsBulkConfirmOpen(true);
  };

  const confirmBulkCheckIn = async () => {
    if (!manifest || !selectedTourId) return;
    setIsBulkConfirmOpen(false);
    try {
      setIsBulkCheckingIn(true);
      await guideApi.bulkCheckIn(selectedTourId);

      const updatedPassengers = manifest.passengers.map((p) => ({ ...p, isCheckedIn: true }));
      const updatedSeatMap = manifest.seatMap.map((s) => ({
        ...s,
        status: (s.passenger ? 'CHECKED_IN' : s.status) as any,
        passenger: s.passenger ? { ...s.passenger, isCheckedIn: true } : s.passenger,
      }));

      const total = updatedPassengers.length;
      const manifestSellable = manifest.stats.sellableCapacity ?? manifest.stats.totalCapacity ?? total;
      const boardingPct = manifestSellable > 0 ? Math.round((total / manifestSellable) * 100) : 0;
      setManifest({
        ...manifest,
        passengers: updatedPassengers,
        seatMap: updatedSeatMap,
        stats: {
          ...manifest.stats,
          checkedInCount: total,
          pendingCount: 0,
          progressPercentage: total > 0 ? 100 : 0,
          boardingProgressPercent: boardingPct,
        },
      });
      setTours((prev) =>
        prev.map((t) => {
          if (t.id !== selectedTourId) return t;
          const sellable = t.sellableCapacity ?? t.busCapacity ?? 0;
          return {
            ...t,
            checkedInCount: total,
            pendingCount: 0,
            progressPercent: total > 0 ? 100 : 0,
            boardingProgressPercent: sellable > 0 ? Math.round((total / sellable) * 100) : 0,
          };
        })
      );
      toast.success('Bütün sərnişinlər uğurla mindirildi!');
    } catch (err: any) {
      toast.error('Kütləvi minik zamanı xəta: ' + (err?.response?.data?.msg || err?.response?.data?.message || err.message || ''));
    } finally {
      setIsBulkCheckingIn(false);
    }
  };

  // Excel export handler
  const handleExportExcel = async () => {
    if (!selectedTourId || !manifest) return;
    try {
      setIsExportingExcel(true);
      const filename = `${manifest.tour.title.replace(/[^a-zA-Z0-9_\-]/g, '_')}_manifest`;
      await guideApi.exportGuideManifestExcel(selectedTourId, filename);
    } catch (err: any) {
      const backendMsg = err?.response?.data?.msg || err?.response?.data?.message || err?.message;
      if (err?.response?.status === 403 && backendMsg) {
        toast.error(backendMsg);
      } else {
        toast.error('Excel sənədi endirilərkən xəta: ' + (backendMsg || ''));
      }
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handlePrintRunSheet = () => {
    window.print();
  };

  const handleOpenAssignModal = () => {
    if (!manifest || !canAssignGuide) return;
    const t = manifest.tour;
    setAssignGuideId(t.guide?.id || '');
    setAssignDriverName(t.driverName || '');
    setAssignDriverPhone(t.driverPhone || '');
    setAssignBusPlate(t.busPlateNumber || '');
    setAssignMeetingPoint(t.meetingPointAddress || '');
    setAssignDepartureNotes(t.departureNotes || '');
    setIsAssignModalOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manifest || !canAssignGuide) return;

    try {
      setAssignSaving(true);
      const payload: AssignGuidePayload = {
        guideId: assignGuideId || null,
        driverName: assignDriverName.trim(),
        driverPhone: assignDriverPhone.trim(),
        busPlateNumber: assignBusPlate.trim(),
        meetingPointAddress: assignMeetingPoint.trim(),
        departureNotes: assignDepartureNotes.trim(),
      };
      await guideApi.assignGuideToTour(manifest.tour.id, payload);
      toast.success('Bələdçi və nəqliyyat məlumatları yeniləndi.');
      setIsAssignModalOpen(false);
      await refreshAll();
    } catch (err: any) {
      toast.error('Təyinat zamanı xəta: ' + (err?.response?.data?.msg || err?.response?.data?.message || err.message || ''));
    } finally {
      setAssignSaving(false);
    }
  };

  // Passenger-level exact counts & filtering (must compute before early returns if needed, or memoized safely)
  const passengerCounts = useMemo(() => {
    const list = manifest?.passengers || [];
    const all = list.length;
    const checked = list.filter((p) => p.isCheckedIn).length;
    const pending = list.filter((p) => !p.isCheckedIn).length;
    const debtors = list.filter(isDebtorPassenger).length;
    const percent = all > 0 ? Math.round((checked / all) * 100) : 0;
    return { all, checked, pending, debtors, percent };
  }, [manifest?.passengers]);

  if (loading && !manifest) {
    return (
      <div className="minik-state-loading">
        <RefreshCw size={32} className="spin" color="#0284c7" />
        <p>Minik manifesti hazırlanır...</p>
      </div>
    );
  }

  if (toursLoaded && tours.length === 0 && !urlTourId) {
    return (
      <div className="manifest-container">
        <div className="minik-empty-tours-card">
          <Compass size={44} color="#94a3b8" />
          <h2>Aktiv Tur Tapılmadı</h2>
          <p>
            {activeAgencyRole === 'GUIDE'
              ? 'Hazırda sizə təhkim edilmiş aktiv tur yoxdur.'
              : 'Minik əməliyyatları üçün aktiv tur tapılmadı.'}
          </p>
          <button type="button" className="manifest-action-btn refresh-btn" onClick={() => window.location.reload()}>
            <RefreshCw size={14} />
            <span>Yenilə</span>
          </button>
        </div>
      </div>
    );
  }

  if (error || !manifest) {
    return (
      <div className="manifest-container">
        {tours.length > 0 && (
          <div className="minik-top-switcher-card">
            <label htmlFor="minik-tour-select" className="minik-tour-select-label">
              Tur Seçimi:
            </label>
            <select
              id="minik-tour-select"
              className="minik-tour-select"
              value={selectedTourId}
              onChange={(e) => handleTourSwitch(e.target.value)}
            >
              {tours.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {formatAzShortDate(t.startDate)} ({t.checkedInCount}/{t.sellableCapacity ?? t.busCapacity ?? 0})
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="minik-error-card">
          <h3>Xəta Baş Verdi</h3>
          <p>{error || 'Manifest tapılmadı'}</p>
        </div>
      </div>
    );
  }

  const { tour, stats, seatMap, passengers } = manifest;
  const isFinancialMasked = activeAgencyRole === 'GUIDE' || Boolean(stats?.isFinancialMasked);
  const isNotTodayTour = computeIsNotTodayTour(tour);

  const totalTourSeats = stats.sellableCapacity ?? stats.totalCapacity ?? tour.busCapacity ?? 0;
  const emptySeatsList = seatMap.filter((s) => s.status === 'EMPTY');
  const emptySeatsCount = Math.max(0, stats.emptySeatsCount ?? (totalTourSeats - passengerCounts.all));
  const vendorHoldCount =
    stats.vendorHoldCount ?? seatMap.filter((s) => s.status === 'VENDOR_HOLD').length;
  const capacityPercent =
    totalTourSeats > 0 ? Math.round((passengerCounts.checked / totalTourSeats) * 100) : 0;

  const meetingPointText = displayOperationalValue(tour.meetingPointAddress);
  const hasMeetingPoint = Boolean(tour.meetingPointAddress && tour.meetingPointAddress.trim());
  const activeTourSummary = tours.find((item) => item.id === tour.id);
  const tourWithExtra = tour as GuideManifestResponse['tour'] & {
    meetingLat?: number | null;
    meetingLng?: number | null;
    regions?: string[];
    routeStops?: GuideTourItem['routeStops'];
  };
  const manifestMapPoints = buildTourMapPoints({
    meetingPoint: tour.meetingPointAddress,
    meetingLat: tourWithExtra.meetingLat ?? tour.meetingPointLat,
    meetingLng: tourWithExtra.meetingLng ?? tour.meetingPointLng,
    regions: tourWithExtra.regions ?? activeTourSummary?.regions,
    routeStops: tourWithExtra.routeStops ?? activeTourSummary?.routeStops,
  });
  const canOpenMap = hasMeetingPoint || manifestMapPoints.length > 0;
  const manifestMapsUrl = canOpenMap
    ? buildGoogleMapsDirectionsUrl(manifestMapPoints, tour.meetingPointAddress)
    : '';
  const busPlateText = displayOperationalValue(tour.busPlateNumber);
  const driverNameText = displayOperationalValue(tour.driverName);
  const guideNameText = displayOperationalValue(tour.guide?.name);
  const guidePhoneRaw = tour.guide?.phoneNumber || (tour.guide as any)?.phone;
  const guidePhone = guidePhoneRaw && String(guidePhoneRaw).trim() ? String(guidePhoneRaw).trim() : '';
  const driverPhone = tour.driverPhone && tour.driverPhone.trim() ? tour.driverPhone.trim() : '';

  // Filter passengers for list view
  const filteredPassengers = passengers.filter((p) => {
    const q = searchQuery.toLowerCase().trim();
    const passengerNotes = (p.notes || p.specialNotes || '').toLowerCase();
    const matchesSearch =
      !q ||
      p.fullName.toLowerCase().includes(q) ||
      p.seatNumber.toString().includes(q) ||
      p.phone.includes(q) ||
      (p.finCode && p.finCode.toLowerCase().includes(q)) ||
      (p.packageName && p.packageName.toLowerCase().includes(q)) ||
      (p.emergencyPhone && p.emergencyPhone.toLowerCase().includes(q)) ||
      passengerNotes.includes(q);

    if (!matchesSearch) return false;
    if (filterStatus === 'CHECKED') return p.isCheckedIn;
    if (filterStatus === 'PENDING') return !p.isCheckedIn;
    if (filterStatus === 'DEBT') return isDebtorPassenger(p);
    if (filterStatus === 'EMPTY') return false;
    return true;
  });

  const filteredEmptySeats = emptySeatsList.filter((s) => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    const seatStr = String(s.seatNumber);
    return (
      seatStr.includes(q) ||
      `#${seatStr}`.includes(q) ||
      `№${seatStr}`.includes(q) ||
      `yer ${seatStr}`.includes(q) ||
      'boş yer'.includes(q) ||
      'satışa açıq'.includes(q)
    );
  });

  const showBookedPassengers = filterStatus !== 'EMPTY';
  const showEmptySeatsSection =
    filterStatus === 'EMPTY' || (filterStatus === 'ALL' && filteredEmptySeats.length > 0);

  const getWhatsAppLink = (p: GuidePassenger) => {
    const cleanPhone = p.phone.replace(/[^0-9]/g, '');
    const fullPhone = cleanPhone.startsWith('994') ? cleanPhone : '994' + cleanPhone.replace(/^0/, '');
    const meetingPart = hasMeetingPoint ? ` (${meetingPointText})` : '';
    let msg = `Salam hörmətli ${p.fullName}. Sizi "${tour.title}" turunun toplanış nöqtəsində${meetingPart} gözləyirik. `;
    if (isDebtorPassenger(p) && (p.remainingBalance ?? 0) > 0) {
      msg += `Xatırladırıq ki, qalan ödənişiniz ${p.remainingBalance} AZN təşkil edir. `;
    }
    msg += `Zəhmət olmasa yaxınlaşın.`;
    if (tour.guide?.name?.trim()) {
      msg += ` Bələdçiniz: ${tour.guide.name.trim()}`;
    }
    return `https://wa.me/${fullPhone}?text=${encodeURIComponent(msg)}`;
  };

  // Resolve vehicle specification and dynamic seat layout (1+2 / 2+1 / 2+2)
  const totalCapacity = stats.totalCapacity || tour.busCapacity || seatMap.length || 20;
  const sellableCapacity =
    stats.sellableCapacity ?? Math.max(0, totalCapacity - (stats.vendorHoldCount ?? 0));
  const rawGuideTransport = String(tour.transportType || '').trim();
  const rawGuideBusType = String(tour.busType || '').trim();
  const guideVehicleHint =
    rawGuideTransport && rawGuideTransport.toLowerCase() !== 'bus'
      ? rawGuideTransport
      : rawGuideBusType && rawGuideBusType.toLowerCase() !== 'bus'
      ? rawGuideBusType
      : undefined;
  const resolvedVehicleSpec = resolveVehicleSpec(guideVehicleHint, totalCapacity);
  const resolvedSeatLayout = tour.seatLayout || resolvedVehicleSpec.seatLayout;
  const resolvedVehicleLabel = formatVehicleDisplayName(resolvedVehicleSpec, sellableCapacity);
  const busRows = groupSeatsIntoLayoutRows(seatMap, resolvedSeatLayout);

  const renderGuideSeat = (seat: GuideSeatItem) => {
    const isChecked = seat.status === 'CHECKED_IN';
    const isReserved = seat.status === 'RESERVED';
    const isHold = (seat.status as string) === 'VENDOR_HOLD';
    const passenger = seat.passenger;
    const hasDebt = passenger ? isDebtorPassenger(passenger) : false;
    const isSeatBusy = passenger
      ? Boolean(busyBoardingKeys[`${passenger.bookingId}-${seat.seatNumber}`])
      : false;
    const holdReasonText = (seat.holdReason || '').trim() || 'Xidməti';

    return (
      <button
        key={seat.seatNumber}
        type="button"
        disabled={!passenger || isSeatBusy}
        className={`bus-seat-unit ${
          isChecked ? 'checked-in' : isReserved ? 'reserved' : isHold ? 'vendor-hold' : 'empty'
        } ${hasDebt ? 'debtor-seat' : ''}`}
        onClick={() => {
          if (passenger) {
            handleToggle(passenger.bookingId, seat.seatNumber, passenger.isCheckedIn);
          }
        }}
        title={
          passenger
            ? `${passenger.fullName} (#${seat.seatNumber})${
                passenger.packageName ? `\nPaket: ${passenger.packageName}` : ''
              }\nStatus: ${
                isChecked ? 'Minib' : 'Gözləyir'
              }${hasDebt ? `\nBorc: ${passenger.remainingBalance ?? 0} AZN` : '\nTam ödənilib'}`
            : isHold
            ? `Yer #${seat.seatNumber} — Xidməti / Bloklu (${holdReasonText})`
            : `Yer #${seat.seatNumber} (Boş)`
        }
      >
        <div className="seat-badge-top">#{seat.seatNumber}</div>
        {hasDebt && <div className="seat-debt-dot" title="Borcu var">!</div>}
        {isHold && (
          <div className="seat-hold-lock-dot" title={holdReasonText}>
            <Lock size={9} />
          </div>
        )}
        {passenger ? (
          <div className="seat-passenger-abbr">{passenger.fullName.split(' ')[0]}</div>
        ) : isHold ? (
          <div className="seat-hold-reason" title={holdReasonText}>
            {holdReasonText}
          </div>
        ) : (
          <div className="seat-empty-text">Boş</div>
        )}
      </button>
    );
  };

  return (
    <div className="manifest-container">
      {/* Top Bar: Tour Switcher, Boarding Counter & Action Bar */}
      <div className="manifest-nav-bar no-print">
        <div className="minik-switcher-group">
          <div className="minik-page-kicker">Minik Portalı</div>
          {tours.length > 0 ? (
            <select
              id="minik-tour-select"
              className="minik-tour-select"
              value={selectedTourId}
              onChange={(e) => handleTourSwitch(e.target.value)}
              aria-label="Tur seçin"
            >
              {tours.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {formatAzShortDate(t.startDate)} ({t.checkedInCount}/{t.sellableCapacity ?? t.busCapacity ?? 0})
                </option>
              ))}
            </select>
          ) : (
            <div className="minik-current-tour-pill">{tour.title}</div>
          )}
        </div>

        <div className="manifest-nav-actions">
          <button
            type="button"
            className="manifest-action-btn qr-btn"
            onClick={() => setIsScannerOpen(true)}
            title="QR kod oxut və miniyi təsdiqlə"
          >
            <QrCode size={15} />
            <span>QR Skan</span>
          </button>

          <button
            type="button"
            className="manifest-action-btn bulk-btn"
            onClick={handleBulkCheckIn}
            disabled={isBulkCheckingIn || passengerCounts.pending === 0}
            title="Bütün gözləyən sərnişinləri bir kliklə mindir"
          >
            {isBulkCheckingIn ? <RefreshCw size={14} className="spin" /> : <CheckCheck size={15} />}
            <span>Hamısını mindir</span>
          </button>

          <button
            type="button"
            className="manifest-action-btn print-btn"
            onClick={handlePrintRunSheet}
            title="A4 səfər manifestini çap et"
          >
            <Printer size={15} />
            <span>Çap</span>
          </button>

          <button
            type="button"
            className="manifest-action-btn excel-btn"
            onClick={handleExportExcel}
            disabled={isExportingExcel}
            title={
              canExportManifest
                ? 'Sərnişin siyahısını Excel formatında endir'
                : 'Excel ixracı Pro+ abunəlik planları üçün aktivdir'
            }
          >
            {isExportingExcel ? (
              <RefreshCw size={14} className="spin" />
            ) : canExportManifest ? (
              <FileSpreadsheet size={15} />
            ) : (
              <Lock size={14} />
            )}
            <span>Excel</span>
            {!canExportManifest && <span className="minik-pro-tag">Pro+</span>}
          </button>

          <button
            type="button"
            className="manifest-action-btn refresh-btn"
            onClick={refreshAll}
            title="Manifesti yenilə"
          >
            <RefreshCw size={14} />
          </button>
        </div>
      </div>

      <OfflineSyncBanner tourId={tour.id} onSyncCompleted={refreshAll} />

      {/* Tour Header Card */}
      <div className="manifest-header-card no-print">
        <div className="manifest-header-top">
          <div>
            <h1 className="manifest-tour-title">{tour.title}</h1>
            <div className="minik-boarding-hero-counter">
              <span className="minik-boarding-hero-label">Minik qeydiyyatı:</span>
              <strong className="minik-boarding-hero-value">
                {passengerCounts.checked} / {totalTourSeats} ({capacityPercent}%)
              </strong>
              <div className="minik-boarding-hero-bar">
                <div
                  className="minik-boarding-hero-fill"
                  style={{ width: `${capacityPercent}%` }}
                />
              </div>
              <span className="minik-boarding-hero-subpill">
                {passengerCounts.all} bronlu • {emptySeatsCount} boş yer
                {vendorHoldCount > 0 ? ` • ${vendorHoldCount} xidməti yer` : ''}
              </span>
            </div>
          </div>

          <div className="manifest-header-right-chips">
            <div className={`manifest-guide-chip ${tour.guide?.name ? '' : 'unset'}`}>
              <UserCheck size={14} color={tour.guide?.name ? '#059669' : '#64748b'} />
              <span>
                Bələdçi: <strong>{guideNameText}</strong>
              </span>
              {guidePhone && (
                <a href={`tel:${guidePhone}`} className="guide-phone-link" title="Bələdçiyə zəng et">
                  <Phone size={12} />
                </a>
              )}
            </div>

            {canAssignGuide && (
              <button
                type="button"
                className="minik-assign-btn"
                onClick={handleOpenAssignModal}
                title="Bələdçi, sürücü və avtobus təyin et"
              >
                <Settings size={14} />
                <span>Heyət & Nəqliyyat</span>
              </button>
            )}
          </div>
        </div>

        <div className="manifest-tour-meta-row">
          <div className="manifest-meta-item">
            <Calendar size={16} color="#0284c7" />
            <span>{formatAzDate(tour.startDate)}</span>
          </div>

          <div className="manifest-meta-item">
            <MapPin size={16} color="#ef4444" />
            <span>
              Toplanış: <strong>{meetingPointText}</strong>
            </span>
            {canOpenMap && (
              <a
                href={manifestMapsUrl}
                target="_blank"
                rel="noreferrer"
                className="manifest-map-link"
              >
                (Xəritədə bax)
              </a>
            )}
          </div>

          <div className="manifest-meta-item">
            <Bus size={16} color="#8b5cf6" />
            <span>
              Avtobus: <strong>{busPlateText}</strong> • Sürücü: <strong>{driverNameText}</strong>
            </span>
            {driverPhone && (
              <a href={`tel:${driverPhone}`} className="guide-phone-link" title="Sürücüyə zəng et">
                <Phone size={12} />
              </a>
            )}
          </div>
        </div>

        {tour.departureNotes && (
          <div className="manifest-departure-notes">
            <strong>Bələdçi üçün Qeyd:</strong> {tour.departureNotes}
          </div>
        )}

        {/* KPI Stats Grid (4 cards for GUIDE, 5 cards for OWNER/MANAGER) */}
        <div className={`manifest-stats-grid-5 ${isFinancialMasked ? 'is-masked-4' : ''}`}>
          <div className="manifest-stat-card checked">
            <div className="manifest-stat-num">{passengerCounts.checked}</div>
            <div className="manifest-stat-label">Minib</div>
          </div>
          <div className="manifest-stat-card pending">
            <div className="manifest-stat-num">{passengerCounts.pending}</div>
            <div className="manifest-stat-label">Gözləyir</div>
          </div>
          <div
            className="manifest-stat-card total is-clickable"
            role="button"
            tabIndex={0}
            onClick={() => {
              setActiveTab('LIST');
              setFilterStatus('EMPTY');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveTab('LIST');
                setFilterStatus('EMPTY');
              }
            }}
            title="Boş yerləri siyahıda göstər"
          >
            <div className="manifest-stat-num">
              {passengerCounts.checked} / {totalTourSeats}
            </div>
            <div className="manifest-stat-label">
              Minik qeydiyyatı ({capacityPercent}%) • {emptySeatsCount} boş yer
            </div>
          </div>
          <div
            className={`manifest-stat-card debt ${passengerCounts.debtors > 0 ? 'has-debt' : ''}`}
            onClick={() => {
              if (passengerCounts.debtors > 0) {
                setActiveTab('LIST');
                setFilterStatus('DEBT');
              }
            }}
            title="Borcu olan sərnişinləri süzgəcdən keçir"
          >
            <div className="manifest-stat-num">{stats.totalDebtAmount ?? 0} ₼</div>
            <div className="manifest-stat-label">
              Qalıq Borc ({passengerCounts.debtors} sərnişin)
            </div>
          </div>
          {!isFinancialMasked && (
            <div className="manifest-stat-card revenue">
              <div className="manifest-stat-num">{stats.totalRevenue ?? 0} ₼</div>
              <div className="manifest-stat-label">Toplam Dəyər</div>
            </div>
          )}
        </div>
      </div>

      {isNotTodayTour && (
        <div className="minik-date-warning-banner no-print" role="status">
          <AlertTriangle size={18} className="minik-date-warning-icon" />
          <div className="minik-date-warning-content">
            <strong>
              Diqqət: Bu turun səfər tarixi bu gün deyil — minik yoxlaması mümkündür, lakin tarixə diqqət edin.
            </strong>
            {tour.startDate && (
              <span className="minik-date-warning-sub">
                Planlaşdırılmış səfər tarixi: {formatAzDate(tour.startDate)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Tab Switcher */}
      <div className="manifest-tab-bar no-print">
        <button
          type="button"
          className={`manifest-tab-btn ${activeTab === 'LIST' ? 'active' : ''}`}
          onClick={() => setActiveTab('LIST')}
        >
          <ListFilter size={18} />
          <span>Sərnişin Siyahısı ({passengerCounts.all} / {totalTourSeats})</span>
        </button>
        <button
          type="button"
          className={`manifest-tab-btn ${activeTab === 'SEATS' ? 'active' : ''}`}
          onClick={() => setActiveTab('SEATS')}
        >
          <LayoutGrid size={18} />
          <span>
            Avtobus Sxemi ({resolvedVehicleLabel} · {resolvedSeatLayout.code} sxem)
          </span>
        </button>
      </div>

      {activeTab === 'SEATS' ? (
        <div className="bus-layout-card no-print">
          {/* Cockpit & Legend Area */}
          <div className="bus-cockpit-header">
            <div className="bus-driver-bay">
              <div className="bus-cockpit-icon">
                <Bus size={20} strokeWidth={1.75} />
              </div>
              <div>
                <div className="bus-driver-title">
                  {resolvedVehicleLabel} · {resolvedSeatLayout.code} sxem
                </div>
                <div className="bus-driver-sub">
                  Sürücü: {driverNameText} • Avtobus: {busPlateText}
                </div>
              </div>
            </div>

            <div className="bus-door-bay">
              <span className="bus-door-label">Ön Giriş Qapısı</span>
            </div>
          </div>

          {/* Seat Status Legend */}
          <div className="bus-legend-row">
            <span className="legend-item">
              <span className="legend-dot checked" /> Minib ({passengerCounts.checked})
            </span>
            <span className="legend-item">
              <span className="legend-dot pending" /> Gözləyir ({passengerCounts.pending})
            </span>
            <span className="legend-item">
              <span className="legend-dot debt" /> Borcu var ({passengerCounts.debtors})
            </span>
            <span className="legend-item">
              <span className="legend-dot empty" /> Boş Yer ({emptySeatsCount})
            </span>
            {vendorHoldCount > 0 && (
              <span className="legend-item">
                <span className="legend-dot hold" /> Xidməti / Bloklu ({vendorHoldCount})
              </span>
            )}
          </div>

          {/* Dynamic Bus Grid (1+2 / 2+1 / 2+2) with Central Aisle */}
          <div className="bus-body-container">
            <div className="bus-aisle-guide-bar">
              <span>← Sol Cərgə</span>
              <span className="bus-aisle-guide-badge">Dəhliz ({resolvedSeatLayout.code})</span>
              <span>Sağ Cərgə →</span>
            </div>

            <div className="bus-rows-wrapper">
              {busRows.map((row) => (
                <div key={row.rowNumber} className="bus-aisle-row">
                  <div
                    className="bus-seat-pair"
                    style={{ '--seat-cols': resolvedSeatLayout.leftCols } as React.CSSProperties}
                  >
                    {row.leftSeats.map((seat) => renderGuideSeat(seat))}
                    {Array.from({
                      length: Math.max(0, resolvedSeatLayout.leftCols - row.leftSeats.length),
                    }).map((_, idx) => (
                      <div key={`empty-l-${row.rowNumber}-${idx}`} className="bus-seat-slot empty-slot" />
                    ))}
                  </div>

                  <div className="bus-center-aisle">
                    <span className="aisle-row-marker">{row.rowNumber}</span>
                  </div>

                  <div
                    className="bus-seat-pair"
                    style={{ '--seat-cols': resolvedSeatLayout.rightCols } as React.CSSProperties}
                  >
                    {row.rightSeats.map((seat) => renderGuideSeat(seat))}
                    {Array.from({
                      length: Math.max(0, resolvedSeatLayout.rightCols - row.rightSeats.length),
                    }).map((_, idx) => (
                      <div key={`empty-r-${row.rowNumber}-${idx}`} className="bus-seat-slot empty-slot" />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="bus-rear-banner">
              <span>Avtobusun Arxa Hissəsi / Baqaj Bölməsi</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="no-print">
          {/* Passenger Filter & Search Bar */}
          <div className="passenger-filter-bar">
            <div className="passenger-search-wrapper">
              <Search size={16} color="#94a3b8" className="search-icon-pos" />
              <input
                type="text"
                className="passenger-search-input"
                placeholder="Ad, soyad, oturacaq №, telefon, FİN, təcili əlaqə və ya qeyd..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div className="passenger-filter-buttons">
              <button
                type="button"
                onClick={() => setFilterStatus('ALL')}
                className={`filter-pill-btn ${filterStatus === 'ALL' ? 'active-all' : ''}`}
              >
                Hamısı ({passengerCounts.all})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('PENDING')}
                className={`filter-pill-btn ${filterStatus === 'PENDING' ? 'active-pending' : ''}`}
              >
                Gözləyir ({passengerCounts.pending})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('CHECKED')}
                className={`filter-pill-btn ${filterStatus === 'CHECKED' ? 'active-checked' : ''}`}
              >
                Minib ({passengerCounts.checked})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('DEBT')}
                className={`filter-pill-btn ${filterStatus === 'DEBT' ? 'active-debt' : ''}`}
              >
                Borcu var ({passengerCounts.debtors})
              </button>
              <button
                type="button"
                onClick={() => setFilterStatus('EMPTY')}
                className={`filter-pill-btn ${filterStatus === 'EMPTY' ? 'active-empty' : ''}`}
              >
                Boş yerlər ({emptySeatsCount})
              </button>
            </div>
          </div>

          {/* Passenger Cards List */}
          {showBookedPassengers &&
            (filteredPassengers.length === 0 ? (
              filterStatus === 'ALL' && filteredEmptySeats.length > 0 ? (
                <div className="empty-seats-info-notice">
                  {passengerCounts.all === 0
                    ? `Bu tur üzrə hələ qeydə alınmış sərnişin yoxdur — satışa açıq ${filteredEmptySeats.length} boş yer aşağıda göstərilir.`
                    : 'Axtarışa uyğun sərnişin tapılmadı — uyğun boş yerlər aşağıdadır.'}
                </div>
              ) : (
                <div className="passenger-empty-state">Uyğun sərnişin tapılmadı</div>
              )
            ) : (
              filteredPassengers.map((p) => {
              const hasDebt = isDebtorPassenger(p);
              const passengerNotes = (p.notes || p.specialNotes || '').trim();
              const isRowBusy = Boolean(busyBoardingKeys[`${p.bookingId}-${p.seatNumber}`]);

              return (
                <div
                  key={`${p.bookingId}-${p.seatNumber}`}
                  className={`passenger-card ${p.isCheckedIn ? 'checked-in' : 'pending'} ${
                    hasDebt ? 'has-debt-card' : ''
                  }`}
                >
                  <div className="passenger-info">
                    <div className={`passenger-seat-badge ${p.isCheckedIn ? 'checked' : ''}`}>
                      #{p.seatNumber}
                    </div>

                    <div className="passenger-details-col">
                      <div className="passenger-name-row">
                        <span className="passenger-name-text">{p.fullName}</span>

                        <span className={`minik-status-chip ${p.isCheckedIn ? 'boarded' : 'waiting'}`}>
                          {p.isCheckedIn ? 'Minib' : 'Gözləyir'}
                        </span>

                        {p.packageName && (
                          <span className="passenger-package-badge">
                            Paket: {p.packageName}
                          </span>
                        )}

                        {hasDebt ? (
                          <span className="passenger-debt-badge warning">
                            <AlertTriangle size={12} />
                            <span>
                              {(p.remainingBalance ?? 0) > 0
                                ? `Borc: ${p.remainingBalance} AZN`
                                : 'Borc var'}
                            </span>
                          </span>
                        ) : (
                          <span className="passenger-debt-badge paid">
                            <CheckCircle2 size={12} />
                            <span>{isFinancialMasked ? 'Borc yoxdur' : 'Tam ödənilib'}</span>
                          </span>
                        )}
                      </div>

                      <div className="passenger-meta-sub">
                        <span>{p.phone}</span>
                        {p.finCode && <span>• FİN: {p.finCode}</span>}
                        {!isFinancialMasked && p.totalAmount !== undefined && (
                          <span>
                            • Ödəniş: {p.paidAmount ?? 0} / {p.totalAmount} ₼
                          </span>
                        )}
                      </div>

                      {(p.emergencyPhone || passengerNotes) && (
                        <div className="passenger-extra-badges">
                          {p.emergencyPhone && (
                            <a
                              href={`tel:${p.emergencyPhone}`}
                              className="passenger-emergency-badge"
                              title="Təcili əlaqə nömrəsinə zəng et"
                            >
                              <PhoneCall size={12} />
                              <span>Təcili əlaqə: {p.emergencyPhone}</span>
                            </a>
                          )}
                          {passengerNotes && (
                            <div className="passenger-notes-badge">
                              <StickyNote size={12} />
                              <span>
                                <strong>Qeyd:</strong> {passengerNotes}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="passenger-actions">
                    <a
                      href={getWhatsAppLink(p)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-icon-round wa"
                      title={
                        hasDebt
                          ? 'WhatsApp-la borc və toplanış bildirişi göndər'
                          : 'WhatsApp-la toplanış yeri göndər'
                      }
                    >
                      <MessageCircle size={18} />
                    </a>

                    <a href={`tel:${p.phone}`} className="btn-icon-round tel" title="Zəng et">
                      <Phone size={18} />
                    </a>

                    <button
                      type="button"
                      className={`btn-toggle-checkin ${p.isCheckedIn ? 'undo' : 'board'}`}
                      disabled={isRowBusy}
                      onClick={() => handleToggle(p.bookingId, p.seatNumber, p.isCheckedIn)}
                    >
                      {isRowBusy ? (
                        <>
                          <RefreshCw size={15} className="spin" />
                          <span>Gözləyin...</span>
                        </>
                      ) : p.isCheckedIn ? (
                        <>
                          <RotateCcw size={15} />
                          <span>Geri al</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} />
                          <span>Mindir</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
            ))}

          {/* Empty Seats Section (shown in 'EMPTY' filter and below booked passengers in 'ALL') */}
          {showEmptySeatsSection &&
            (filteredEmptySeats.length === 0 ? (
              <div className="passenger-empty-state">Boş yer tapılmadı</div>
            ) : (
              <div className="empty-seats-section">
                <div className="empty-seats-section-header">
                  <div className="empty-seats-section-title">
                    <span>Boş Yerlər ({filteredEmptySeats.length})</span>
                    <span className="empty-seats-section-sub">Satışa açıq oturacaqlar</span>
                  </div>
                  <button
                    type="button"
                    className="empty-seats-map-shortcut"
                    onClick={() => setActiveTab('SEATS')}
                  >
                    <LayoutGrid size={14} />
                    <span>Avtobus sxemində bax</span>
                  </button>
                </div>

                <div className="empty-seats-grid">
                  {filteredEmptySeats.map((seat) => (
                    <div key={`empty-seat-${seat.seatNumber}`} className="empty-seat-card">
                      <div className="empty-seat-badge">№{seat.seatNumber}</div>
                      <div className="empty-seat-info">
                        <div className="empty-seat-title">Yer №{seat.seatNumber} — Boş yer</div>
                        <div className="empty-seat-sub">Satışa açıq</div>
                      </div>
                      <span className="empty-seat-status-pill">Boş</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}

      {/* Floating Action Button for Mobile Camera QR Scanner */}
      <button
        type="button"
        className="floating-qr-scan-btn no-print"
        onClick={() => setIsScannerOpen(true)}
      >
        <Camera size={22} />
        <span>QR Skan</span>
      </button>

      {/* Dedicated A4 Printable Manifest / Run Sheet */}
      <div className="minik-printable-run-sheet">
        <div className="mprs-header">
          <div>
            <h2>TOURSALES — RƏSMİ MİNİK VƏ SƏRNİŞİN MANİFESTİ</h2>
            <p>Sürücü, Bələdçi və Minik Nəzarəti üçün A4 Yol Vərəqəsi</p>
          </div>
          <div className="mprs-print-meta">
            <span>Çap tarixi: {new Date().toLocaleString('az-AZ')}</span>
          </div>
        </div>

        <div className="mprs-meta-grid">
          <div className="mprs-meta-item">
            <strong>Tur:</strong> {tour.title}
          </div>
          <div className="mprs-meta-item">
            <strong>Tarix:</strong> {formatAzDate(tour.startDate)}
          </div>
          <div className="mprs-meta-item">
            <strong>Toplanış yeri:</strong> {meetingPointText}
          </div>
          <div className="mprs-meta-item">
            <strong>Avtobus:</strong> {busPlateText}
          </div>
          <div className="mprs-meta-item">
            <strong>Sürücü:</strong> {driverNameText}{' '}
            {tour.driverPhone ? `(${tour.driverPhone})` : ''}
          </div>
          <div className="mprs-meta-item">
            <strong>Bələdçi:</strong> {guideNameText}{' '}
            {guidePhone ? `(${guidePhone})` : ''}
          </div>
          <div className="mprs-meta-item">
            <strong>Minik qeydiyyatı:</strong> {passengerCounts.checked} / {totalTourSeats} ({capacityPercent}%) • {emptySeatsCount} boş yer
          </div>
          <div className="mprs-meta-item">
            <strong>Qalıq borc:</strong> {stats.totalDebtAmount ?? 0} AZN ({passengerCounts.debtors} sərnişin)
          </div>
          {!isFinancialMasked && (
            <div className="mprs-meta-item">
              <strong>Toplam Dəyər:</strong> {stats.totalRevenue ?? 0} AZN
            </div>
          )}
        </div>

        {tour.departureNotes && (
          <div className="mprs-departure-notes">
            <strong>Çıxış Qeydi:</strong> {tour.departureNotes}
          </div>
        )}

        <table className="mprs-table">
          <thead>
            <tr>
              <th style={{ width: '28px' }}>№</th>
              <th style={{ width: '40px' }}>Yer</th>
              <th style={{ width: '16%' }}>Ad Soyad</th>
              <th style={{ width: '13%' }}>Telefon</th>
              <th style={{ width: '10%' }}>FİN</th>
              <th style={{ width: '13%' }}>Təcili əlaqə</th>
              <th style={{ width: '17%' }}>Qeyd</th>
              <th style={{ width: '12%' }}>Borc statusu</th>
              <th style={{ width: '14%' }}>Minik / İmza</th>
            </tr>
          </thead>
          <tbody>
            {passengers.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center">
                  Hələ qeydə alınmış sərnişin yoxdur — {emptySeatsCount} yer satışa açıqdır.
                </td>
              </tr>
            ) : (
              passengers.map((p, idx) => {
                const hasDebt = isDebtorPassenger(p);
                const passengerNotes = (p.notes || p.specialNotes || '').trim();
                return (
                  <tr key={`${p.bookingId}-${p.seatNumber}`}>
                    <td className="text-center">{idx + 1}</td>
                    <td className="text-center font-bold">#{p.seatNumber}</td>
                    <td>
                      <strong>{p.fullName}</strong>
                      {p.packageName && (
                        <div className="mprs-package-tag">Paket: {p.packageName}</div>
                      )}
                    </td>
                    <td>{p.phone || '—'}</td>
                    <td className="font-mono">{p.finCode || '—'}</td>
                    <td>{p.emergencyPhone || '—'}</td>
                    <td>{passengerNotes || '—'}</td>
                    <td>
                      {hasDebt ? (
                        <strong className="mprs-debt-text">
                          {(p.remainingBalance ?? 0) > 0 ? `Borc: ${p.remainingBalance} AZN` : 'Borc var'}
                        </strong>
                      ) : (
                        <span>{isFinancialMasked ? 'Borc yoxdur' : 'Tam ödənilib'}</span>
                      )}
                    </td>
                    <td className="mprs-sign-cell">
                      <span>{p.isCheckedIn ? 'Minib' : 'Gözləyir'}</span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        <div className="mprs-signatures">
          <div className="mprs-sig-block">
            <span>Sürücünün imzası: ___________________________</span>
          </div>
          <div className="mprs-sig-block">
            <span>Bələdçinin imzası: ___________________________</span>
          </div>
        </div>
      </div>

      {/* Camera QR Scanner Modal (Group Selection enabled) */}
      <CameraQrScannerModal
        tourId={tour.id}
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={() => {
          refreshAll();
        }}
      />

      {/* Bulk Check-in Confirm Modal */}
      <ConfirmModal
        isOpen={isBulkConfirmOpen}
        title="Kütləvi Minik Təsdiqi"
        message={`Gözləyən ${passengerCounts.pending} sərnişinin hamısını mindirilmiş kimi qeyd etmək istəyirsiniz?`}
        confirmText="Hamısını mindir"
        cancelText="İmtina et"
        variant="primary"
        isLoading={isBulkCheckingIn}
        onConfirm={confirmBulkCheckIn}
        onCancel={() => setIsBulkConfirmOpen(false)}
      />

      {/* Assign Guide & Bus Modal (OWNER & MANAGER only) */}
      {canAssignGuide && isAssignModalOpen && (
        <div className="minik-modal-backdrop no-print" onClick={() => setIsAssignModalOpen(false)}>
          <div className="minik-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="minik-modal-header">
              <div>
                <span className="minik-modal-kicker">Tur Əməliyyat Tənzimləməsi</span>
                <h2>{tour.title}</h2>
              </div>
              <button
                type="button"
                className="minik-modal-close"
                onClick={() => setIsAssignModalOpen(false)}
                aria-label="Bağla"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveAssignment} className="minik-modal-form">
              <div className="minik-form-group">
                <label htmlFor="assign-guide-select">Bələdçi Təyini</label>
                <select
                  id="assign-guide-select"
                  value={assignGuideId}
                  onChange={(e) => setAssignGuideId(e.target.value)}
                >
                  <option value="">— Təyin edilməyib —</option>
                  {staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.agencyRole || s.role}) {s.phoneNumber ? `— ${s.phoneNumber}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="minik-form-row-2">
                <div className="minik-form-group">
                  <label htmlFor="assign-driver-name">Sürücünün Adı</label>
                  <input
                    id="assign-driver-name"
                    type="text"
                    placeholder="Məs: Əhməd Kərimov"
                    value={assignDriverName}
                    onChange={(e) => setAssignDriverName(e.target.value)}
                  />
                </div>
                <div className="minik-form-group">
                  <label htmlFor="assign-driver-phone">Sürücünün Telefonu</label>
                  <input
                    id="assign-driver-phone"
                    type="text"
                    placeholder="+994 50 123 45 67"
                    value={assignDriverPhone}
                    onChange={(e) => setAssignDriverPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="minik-form-row-2">
                <div className="minik-form-group">
                  <label htmlFor="assign-bus-plate">Avtobus Qeydiyyat Nömrəsi</label>
                  <input
                    id="assign-bus-plate"
                    type="text"
                    placeholder="Məs: 99-AA-123"
                    value={assignBusPlate}
                    onChange={(e) => setAssignBusPlate(e.target.value)}
                  />
                </div>
                <div className="minik-form-group">
                  <label htmlFor="assign-meeting-point">Toplanış Nöqtəsi</label>
                  <input
                    id="assign-meeting-point"
                    type="text"
                    placeholder="Məs: Metro çıxışı, toplanış nöqtəsi"
                    value={assignMeetingPoint}
                    onChange={(e) => setAssignMeetingPoint(e.target.value)}
                  />
                </div>
              </div>

              <div className="minik-form-group">
                <label htmlFor="assign-departure-notes">Çıxış Qeydləri</label>
                <textarea
                  id="assign-departure-notes"
                  rows={2}
                  placeholder="Bələdçi və sərnişinlər üçün əlavə təlimatlar..."
                  value={assignDepartureNotes}
                  onChange={(e) => setAssignDepartureNotes(e.target.value)}
                />
              </div>

              <div className="minik-modal-actions">
                <button
                  type="button"
                  className="minik-btn-secondary"
                  onClick={() => setIsAssignModalOpen(false)}
                >
                  Bağla
                </button>
                <button type="submit" className="minik-btn-primary" disabled={assignSaving}>
                  {assignSaving ? 'Yadda saxlanılır...' : 'Yadda Saxla'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
