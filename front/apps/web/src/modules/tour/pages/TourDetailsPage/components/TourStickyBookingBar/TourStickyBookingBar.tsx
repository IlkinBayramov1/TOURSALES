'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate, useLocation, useSearchParams } from '@/shared/navigation';
import { ShieldCheck, Calendar, Users, ChevronDown, QrCode, Clock, ArrowRight, Tag, Check, AlertCircle, Sparkles, UserPlus, Zap, Flame, PlaneTakeoff, Layers, Hotel, Star } from 'lucide-react';
import { Tour, SeriesDepartureItem } from '@toursales/types';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { useAuth } from '@/shared/context/AuthContext';
import { AZ_MONTHS_SHORT, formatDate } from '@/shared/utils/formatters';
import { campaignApi } from '@/modules/campaign/api/campaignApi';
import { tourApi } from '@/modules/tour/api/tourApi';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import {
  formatHotelOptionLabel,
  getHotelOptionPrice,
  getPackageEffectivePrice,
  getPackageInclusions,
  getSortedHotelOptions,
  getSortedPackages,
  isForeignHotelSelectionTour,
  isPackageTour,
  resolveSelectedHotelOption,
  resolveSelectedPackage,
} from '@/modules/tour/utils/packageHelpers';
import './TourStickyBookingBar.css';

interface TourStickyBookingBarProps {
  tour: Tour;
  selectedPackageId?: string;
  onSelectPackage?: (packageId: string) => void;
}

const INACTIVE_DEPARTURE_STATUSES = new Set([
  'DRAFT',
  'ARCHIVED',
  'CANCELLED',
  'DEACTIVE',
]);

const formatShortAzDate = (dateString?: string | Date | null): string => {
  if (!dateString) return '';
  const date = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (!date || isNaN(date.getTime())) return '';
  return `${date.getDate()} ${AZ_MONTHS_SHORT[date.getMonth()]}`;
};

export const TourStickyBookingBar: React.FC<TourStickyBookingBarProps> = ({
  tour,
  selectedPackageId: controlledPackageId,
  onSelectPackage,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { formatPrice } = useCurrency();
  const { success, error: toastError } = useToast();

  const availableSeats = tour.availableSeats ?? 40;
  const isSoldOut = availableSeats <= 0;
  const maxSelectableSeats = Math.max(1, availableSeats);

  const initialPax = Math.min(
    maxSelectableSeats,
    Math.max(1, Number(searchParams.get('pax')) || 1)
  );
  const [passengerCount, setPassengerCount] = useState(initialPax);

  useEffect(() => {
    const paxParam = Number(searchParams.get('pax'));
    if (paxParam >= 1) {
      setPassengerCount(Math.min(maxSelectableSeats, paxParam));
    }
  }, [searchParams, maxSelectableSeats]);

  // Waiting list state
  const [waitingListJoined, setWaitingListJoined] = useState(false);
  const [waitingListLoading, setWaitingListLoading] = useState(false);

  // Multi-date series departures (current departure + active siblings)
  const seriesDepartures = useMemo<SeriesDepartureItem[]>(() => {
    if (!Array.isArray(tour.seriesDepartures) || tour.seriesDepartures.length === 0) {
      return [];
    }

    const byId = new Map<string, SeriesDepartureItem>();
    for (const dep of tour.seriesDepartures) {
      if (!dep?.id) continue;
      const statusUpper = String(dep.status || '').trim().toUpperCase();
      if (dep.id !== tour.id && statusUpper && INACTIVE_DEPARTURE_STATUSES.has(statusUpper)) {
        continue;
      }
      byId.set(dep.id, dep);
    }

    const existingCurrent = byId.get(tour.id);
    byId.set(tour.id, {
      id: tour.id,
      startDate: tour.startDate || existingCurrent?.startDate || '',
      endDate: tour.endDate ?? existingCurrent?.endDate ?? null,
      availableSeats: tour.availableSeats ?? existingCurrent?.availableSeats ?? 0,
      sellableCapacity: tour.capacity ?? existingCurrent?.sellableCapacity,
      busCapacity: tour.busCapacity ?? existingCurrent?.busCapacity,
      price: tour.basePrice ?? tour.price ?? existingCurrent?.price ?? 0,
      dynamicPrice: tour.dynamicPrice ?? tour.price ?? existingCurrent?.dynamicPrice,
      status: tour.status ?? existingCurrent?.status,
    });

    const sorted = Array.from(byId.values()).sort((a, b) => {
      const ta = a.startDate ? new Date(a.startDate).getTime() : Number.MAX_SAFE_INTEGER;
      const tb = b.startDate ? new Date(b.startDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
      if (Number.isNaN(ta)) return 1;
      if (Number.isNaN(tb)) return -1;
      return ta - tb;
    });

    return sorted.length > 1 ? sorted : [];
  }, [
    tour.seriesDepartures,
    tour.id,
    tour.startDate,
    tour.endDate,
    tour.availableSeats,
    tour.capacity,
    tour.busCapacity,
    tour.basePrice,
    tour.price,
    tour.dynamicPrice,
    tour.status,
  ]);

  // Promo Code State
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoMeta, setPromoMeta] = useState<{ discountType?: string; discountValue?: number } | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccessMsg, setPromoSuccessMsg] = useState<string | null>(null);

  // Reset per-departure interactive state when navigating between sibling dates
  useEffect(() => {
    setWaitingListJoined(false);
    setAppliedPromo(null);
    setPromoMeta(null);
    setDiscountAmount(0);
    setPromoInput('');
    setPromoError(null);
    setPromoSuccessMsg(null);
  }, [tour.id]);

  // Keep passengerCount within live available seat bounds
  useEffect(() => {
    setPassengerCount((prev) => Math.min(maxSelectableSeats, Math.max(1, prev)));
  }, [maxSelectableSeats]);

  // Package selection state (supports controlled prop synced with TourInclusionsCard or standalone fallback)
  const isPackagesMode = isPackageTour(tour);
  const sortedPackages = useMemo(() => getSortedPackages(tour), [tour]);
  const [internalPackageId, setInternalPackageId] = useState<string>('');
  const activePackageId = controlledPackageId !== undefined && controlledPackageId !== ''
    ? controlledPackageId
    : internalPackageId;
  const selectedPackage = useMemo(
    () => (isPackagesMode ? resolveSelectedPackage(tour, activePackageId) : null),
    [isPackagesMode, tour, activePackageId]
  );

  useEffect(() => {
    if (!isPackagesMode || sortedPackages.length === 0) {
      setInternalPackageId('');
      return;
    }
    const resolved = resolveSelectedPackage(tour, activePackageId);
    if (resolved && resolved.id !== internalPackageId) {
      setInternalPackageId(resolved.id);
    }
  }, [isPackagesMode, sortedPackages, tour, activePackageId, internalPackageId]);

  // Foreign multi-hotel selection state
  const isForeignHotelsMode = isForeignHotelSelectionTour(tour);
  const sortedHotelOptions = useMemo(() => getSortedHotelOptions(tour), [tour]);
  const [internalHotelId, setInternalHotelId] = useState<string>('');
  const activeHotelId = controlledPackageId !== undefined && controlledPackageId !== ''
    ? controlledPackageId
    : internalHotelId;
  const selectedHotel = useMemo(
    () => (isForeignHotelsMode ? resolveSelectedHotelOption(tour, activeHotelId) : null),
    [isForeignHotelsMode, tour, activeHotelId]
  );

  useEffect(() => {
    if (!isForeignHotelsMode || sortedHotelOptions.length === 0) {
      setInternalHotelId('');
      return;
    }
    const resolved = resolveSelectedHotelOption(tour, activeHotelId);
    if (resolved && resolved.id !== internalHotelId) {
      setInternalHotelId(resolved.id);
    }
  }, [isForeignHotelsMode, sortedHotelOptions, tour, activeHotelId, internalHotelId]);

  // Smart Yield Pricing Calculation
  const basePrice = isPackagesMode && selectedPackage
    ? Number(selectedPackage.price ?? 0)
    : isForeignHotelsMode && selectedHotel
    ? getHotelOptionPrice(selectedHotel)
    : (tour.basePrice ?? tour.price ?? 0);
  const unitPrice = isPackagesMode && selectedPackage
    ? getPackageEffectivePrice(selectedPackage)
    : isForeignHotelsMode && selectedHotel
    ? getHotelOptionPrice(selectedHotel)
    : (tour.dynamicPrice ?? tour.price ?? basePrice);
  const hasEarlyBirdDiscount = unitPrice < basePrice;
  const isSurge = unitPrice > basePrice;
  const discountPercent = hasEarlyBirdDiscount && basePrice > 0
    ? Math.round(((basePrice - unitPrice) / basePrice) * 100)
    : 0;

  const subtotal = unitPrice * passengerCount;
  const finalPrice = Math.max(0, subtotal - discountAmount);

  // Deposit calculation
  const depositPercentage = tour.depositPercentage ?? 30;
  const allowDeposit = tour.allowDeposit !== false;
  const depositAmount = Math.round((finalPrice * (depositPercentage / 100)) * 100) / 100;

  const handleApplyPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoInput.trim()) return;

    setPromoLoading(true);
    setPromoError(null);
    setPromoSuccessMsg(null);

    try {
      const res = await campaignApi.validatePromoCode(promoInput.trim(), subtotal, tour.id);
      if ((res?.success || res?.status === 'success') && res?.data) {
        const discount = Number(res.data.discountAmount ?? res.discountAmount ?? 0);
        setDiscountAmount(discount);
        setPromoMeta({
          discountType: res.data.discountType,
          discountValue: res.data.discountValue,
        });
        const appliedCode = res.data.promoCode || promoInput.trim().toUpperCase();
        setAppliedPromo(appliedCode);
        setPromoSuccessMsg(`"${appliedCode}" kuponu tətbiq edildi!`);
      } else {
        setPromoError(res?.msg || res?.message || 'Promo kod etibarsızdır');
      }
    } catch (err: any) {
      setPromoError(parseApiError(err, 'Promo kod etibarsızdır və ya müddəti bitib'));
    } finally {
      setPromoLoading(false);
    }
  };

  const handleRemovePromo = useCallback(() => {
    setAppliedPromo(null);
    setPromoMeta(null);
    setDiscountAmount(0);
    setPromoInput('');
    setPromoSuccessMsg(null);
    setPromoError(null);
  }, []);

  const revalidatePromoForSubtotal = useCallback(
    async (newSubtotal: number) => {
      if (!appliedPromo) return;
      try {
        const res = await campaignApi.validatePromoCode(appliedPromo, newSubtotal, tour.id);
        if ((res?.success || res?.status === 'success') && res?.data) {
          setDiscountAmount(Number(res.data.discountAmount ?? res.discountAmount ?? 0));
          setPromoError(null);
        } else {
          handleRemovePromo();
        }
      } catch (err: any) {
        if (err?.response?.status === 400 || err?.response?.status === 404) {
          const msg = parseApiError(err, 'Promo kod seçilmiş məbləğ üçün keçərli deyil');
          handleRemovePromo();
          setPromoError(msg);
        } else if (promoMeta?.discountType === 'PERCENTAGE' && promoMeta.discountValue) {
          setDiscountAmount(Math.round(newSubtotal * (promoMeta.discountValue / 100) * 100) / 100);
        } else if (promoMeta?.discountType === 'FIXED' && promoMeta.discountValue) {
          setDiscountAmount(Math.min(newSubtotal, promoMeta.discountValue));
        } else {
          handleRemovePromo();
        }
      }
    },
    [appliedPromo, tour.id, promoMeta, handleRemovePromo]
  );

  const activeSelectedOptionId = selectedPackage?.id ?? selectedHotel?.id;
  const prevSelectedPkgIdRef = useRef<string | undefined>(activeSelectedOptionId);
  useEffect(() => {
    if (prevSelectedPkgIdRef.current !== activeSelectedOptionId) {
      prevSelectedPkgIdRef.current = activeSelectedOptionId;
      if (appliedPromo) {
        revalidatePromoForSubtotal(unitPrice * passengerCount);
      }
    }
  }, [activeSelectedOptionId, appliedPromo, unitPrice, passengerCount, revalidatePromoForSubtotal]);

  const handleSelectPackage = (pkgId: string) => {
    setInternalPackageId(pkgId);
    onSelectPackage?.(pkgId);
  };

  const handleSelectHotel = (hotelId: string) => {
    setInternalHotelId(hotelId);
    onSelectPackage?.(hotelId);
  };

  const handleJoinWaitingList = async () => {
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    setWaitingListLoading(true);
    try {
      await tourApi.joinWaitingList(tour.id);
      setWaitingListJoined(true);
      success('Gözləmə siyahısına yazıldınız! Yeni yer açıldıqda sizə dərhal SMS və bildiriş göndəriləcək.', 'Uğurlu');
    } catch (err: any) {
      toastError(err?.response?.data?.message || 'Gözləmə siyahısına qoşularkən xəta baş verdi');
    } finally {
      setWaitingListLoading(false);
    }
  };

  const handlePassengerChange = async (val: number) => {
    setPassengerCount(val);
    if (!appliedPromo) return;
    await revalidatePromoForSubtotal(val * unitPrice);
  };

  const handleBookNow = () => {
    const params = new URLSearchParams();
    params.set('pax', passengerCount.toString());
    if (appliedPromo) params.set('promo', appliedPromo);
    if (isPackagesMode && selectedPackage) {
      params.set('packageId', selectedPackage.id);
    } else if (isForeignHotelsMode && selectedHotel) {
      params.set('packageId', selectedHotel.id);
    }
    navigate(`/booking/${tour.id}?${params.toString()}`);
  };

  const passengerOptions = Array.from(
    new Set([1, 2, 3, 4, 5, 6, 8, 10, initialPax].filter((n) => n >= 1 && n <= maxSelectableSeats))
  ).sort((a, b) => a - b);

  return (
    <>
      <div className="web-sticky-booking-card">
      {/* Price Header with Smart Yield indicator */}
      <div className="web-booking-card-header">
        <div className="web-booking-price-wrap">
          {hasEarlyBirdDiscount ? (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 13, textDecoration: 'line-through', color: '#94a3b8', fontWeight: 600 }}>
                {formatPrice(basePrice)}
              </span>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
                <span className="web-booking-price-amount" style={{ color: '#10b981' }}>
                  {formatPrice(unitPrice)}
                </span>
                <span className="web-booking-price-label">/ adambaşı</span>
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
              <span className="web-booking-price-amount">{formatPrice(unitPrice)}</span>
              <span className="web-booking-price-label">/ adambaşı</span>
            </div>
          )}
        </div>

        {availableSeats <= 5 && availableSeats > 0 ? (
          <span className="web-booking-discount-badge" style={{ background: '#fef2f2', color: '#ef4444', borderColor: '#fca5a5' }}>
            Yalnız {availableSeats} yer qaldı!
          </span>
        ) : hasEarlyBirdDiscount ? (
          <span className="web-booking-discount-badge" style={{ background: '#ecfdf5', color: '#059669', borderColor: '#a7f3d0' }}>
            <Zap size={12} style={{ display: 'inline', marginRight: 3 }} />
            -%{discountPercent} Erkən Rezerv
          </span>
        ) : isSurge ? (
          <span className="web-booking-discount-badge" style={{ background: '#fff7ed', color: '#ea580c', borderColor: '#fed7aa' }}>
            <Flame size={12} style={{ display: 'inline', marginRight: 3 }} />
            Yüksək Tələbat
          </span>
        ) : null}
      </div>

      {/* Series Departures Selector Strip */}
      {seriesDepartures.length > 1 && (
        <div className="web-sticky-series-section">
          <div className="web-sticky-series-header">
            <span className="web-sticky-series-label">
              <Calendar size={13} /> Digər Çıxış Tarixləri
            </span>
            <span className="web-sticky-series-count">{seriesDepartures.length} tarix</span>
          </div>
          <div className="web-sticky-series-list" role="listbox" aria-label="Digər Çıxış Tarixləri">
            {seriesDepartures.map((dep) => {
              const isCurrent = dep.id === tour.id;
              const depAvailable = Math.max(0, Number(dep.availableSeats ?? 0));
              const isDepSoldOut = depAvailable <= 0;
              const isDepLowSeats = depAvailable > 0 && depAvailable <= 5;
              const shortDate = formatShortAzDate(dep.startDate) || 'Tarix';
              const tooltipDate = formatDate(dep.startDate) || shortDate;

              return (
                <button
                  key={dep.id}
                  type="button"
                  role="option"
                  aria-selected={isCurrent}
                  onClick={() => {
                    if (!isCurrent) {
                      navigate(`/tours/${dep.id}`);
                    }
                  }}
                  className={`web-sticky-series-chip ${isCurrent ? 'active' : ''} ${
                    isDepSoldOut ? 'sold-out' : ''
                  }`}
                  title={`${tooltipDate} • ${
                    isDepSoldOut ? 'Yerlər dolub' : `${depAvailable} boş yer`
                  }`}
                >
                  <span className="web-sticky-series-date">{shortDate}</span>
                  <span
                    className={`web-sticky-series-seats ${isDepLowSeats ? 'low' : ''} ${
                      isDepSoldOut ? 'sold-out' : ''
                    }`}
                  >
                    {isDepSoldOut ? 'Dolub' : `${depAvailable} yer`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Foreign Multi-Hotel Selector */}
      {isForeignHotelsMode && sortedHotelOptions.length > 0 && (
        <div className="web-sticky-packages-section">
          <div className="web-sticky-packages-header">
            <span className="web-sticky-packages-label">
              <Hotel size={13} /> Hotel Seçimi
            </span>
            <span className="web-sticky-packages-count">{sortedHotelOptions.length} otel</span>
          </div>
          <div className="web-sticky-packages-list">
            {sortedHotelOptions.map((hotel) => {
              const isSelected = hotel.id === selectedHotel?.id;
              const hotelPrice = getHotelOptionPrice(hotel);

              return (
                <button
                  key={hotel.id}
                  type="button"
                  onClick={() => handleSelectHotel(hotel.id)}
                  className={`web-sticky-package-option ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                >
                  <div className="web-sticky-package-left">
                    <span className={`web-sticky-package-radio ${isSelected ? 'checked' : ''}`}>
                      {isSelected && <Check size={11} strokeWidth={3} />}
                    </span>
                    <div className="web-sticky-package-meta">
                      <div className="web-sticky-hotel-title-row">
                        <span className="web-sticky-package-name">{hotel.hotelName}</span>
                        {hotel.hotelCategory && (
                          <span className="web-sticky-hotel-category-badge">
                            <Star size={10} fill="currentColor" />
                            <span>{hotel.hotelCategory}</span>
                          </span>
                        )}
                      </div>
                      <span className="web-sticky-package-inclusions">
                        {hotel.mealPlan?.trim() || hotel.notes?.trim() || 'Standart yerləşmə'}
                      </span>
                    </div>
                  </div>
                  <div className="web-sticky-package-price-col">
                    <span className="web-sticky-package-price">{formatPrice(hotelPrice)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Package Tier Selector (PACKAGES mode) */}
      {isPackagesMode && sortedPackages.length > 0 && (
        <div className="web-sticky-packages-section">
          <div className="web-sticky-packages-header">
            <span className="web-sticky-packages-label">
              <Layers size={13} /> Paket Seçimi
            </span>
            <span className="web-sticky-packages-count">{sortedPackages.length} variant</span>
          </div>
          <div className="web-sticky-packages-list">
            {sortedPackages.map((pkg) => {
              const isSelected = pkg.id === selectedPackage?.id;
              const pkgUnitPrice = getPackageEffectivePrice(pkg);
              const pkgInclusions = getPackageInclusions(pkg);
              const hasPkgDiscount = pkg.dynamicPrice !== undefined && pkg.dynamicPrice < pkg.price;

              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => handleSelectPackage(pkg.id)}
                  className={`web-sticky-package-option ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                >
                  <div className="web-sticky-package-left">
                    <span className={`web-sticky-package-radio ${isSelected ? 'checked' : ''}`}>
                      {isSelected && <Check size={11} strokeWidth={3} />}
                    </span>
                    <div className="web-sticky-package-meta">
                      <span className="web-sticky-package-name">{pkg.name}</span>
                      <span className="web-sticky-package-inclusions">
                        {pkgInclusions.length > 0
                          ? `${pkgInclusions.length} xidmət daxildir`
                          : 'Standart xidmətlər'}
                      </span>
                    </div>
                  </div>
                  <div className="web-sticky-package-price-col">
                    {hasPkgDiscount && (
                      <span className="web-sticky-package-old-price">{formatPrice(pkg.price)}</span>
                    )}
                    <span className="web-sticky-package-price">{formatPrice(pkgUnitPrice)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Booking Form Preview */}
      <div className="web-booking-form-preview">
        <div className="web-booking-input-group">
          <div className="web-booking-input-label">Səfər Tarixi</div>
          <div className="web-booking-input-value">
            <Calendar size={15} />
            <span>{tour.startDate ? formatDate(tour.startDate) : 'Hər həftəsonu'}</span>
          </div>
        </div>

        <div className="web-booking-input-group">
          <div className="web-booking-input-label">Sərnişin Sayı</div>
          <div className="web-booking-input-value web-booking-passengers-select">
            <div className="web-booking-passengers-left">
              <Users size={15} />
              <select
                value={passengerCount}
                disabled={isSoldOut}
                onChange={(e) => handlePassengerChange(Number(e.target.value))}
                className="web-booking-native-select"
              >
                {passengerOptions.map((n) => (
                  <option key={n} value={n}>
                    {n} Sərnişin
                  </option>
                ))}
              </select>
            </div>
            <ChevronDown size={14} className="web-booking-select-arrow" />
          </div>
        </div>
      </div>

      {/* Instant Promo Code Input */}
      {!isSoldOut && (
        <div className="web-booking-promo-wrap" style={{ margin: '14px 0' }}>
          {!appliedPromo ? (
            <form onSubmit={handleApplyPromo} style={{ display: 'flex', gap: 6 }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  type="text"
                  placeholder="Promo kod daxil edin"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 34px',
                    borderRadius: 12,
                    border: promoError ? '1px solid #ef4444' : '1px solid #e2e8f0',
                    fontSize: 13,
                    fontWeight: 600,
                    outline: 'none',
                    textTransform: 'uppercase',
                  }}
                />
                <Tag size={15} color="#94a3b8" style={{ position: 'absolute', left: 11, top: 11 }} />
              </div>
              <button
                type="submit"
                disabled={promoLoading || !promoInput.trim()}
                style={{
                  padding: '9px 14px',
                  borderRadius: 12,
                  background: '#0f172a',
                  color: '#fff',
                  border: 'none',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: promoInput.trim() ? 'pointer' : 'default',
                  opacity: promoInput.trim() ? 1 : 0.6,
                }}
              >
                {promoLoading ? '...' : 'Tətbiq'}
              </button>
            </form>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ecfdf5', border: '1px solid #a7f3d0', padding: '8px 12px', borderRadius: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#059669' }}>
                <Check size={16} />
                <span>{appliedPromo} (-{formatPrice(discountAmount)})</span>
              </div>
              <button
                type="button"
                onClick={handleRemovePromo}
                style={{ background: 'none', border: 'none', color: '#ef4444', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                Ləğv et
              </button>
            </div>
          )}
          {promoError && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#ef4444', fontSize: 12, marginTop: 4 }}>
              <AlertCircle size={13} />
              <span>{promoError}</span>
            </div>
          )}
          {promoSuccessMsg && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#059669', fontSize: 12, marginTop: 4 }}>
              <Sparkles size={13} />
              <span>{promoSuccessMsg}</span>
            </div>
          )}
        </div>
      )}

      {/* Primary CTA / Waiting List */}
      {isSoldOut ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button
            type="button"
            className="web-btn-book-primary"
            style={{
              background: waitingListJoined ? '#059669' : 'linear-gradient(135deg, #f59e0b, #d97706)',
            }}
            disabled={waitingListLoading || waitingListJoined}
            onClick={handleJoinWaitingList}
          >
            <UserPlus size={16} />
            <span>
              {waitingListJoined
                ? 'Gözləmə Siyahısındasınız'
                : waitingListLoading
                ? 'Qeydiyyat edilir...'
                : 'Gözləmə Siyahısına Yazıl'}
            </span>
          </button>
          <p style={{ fontSize: 12, color: '#64748b', textAlign: 'center', margin: 0 }}>
            Turda yerlər tam dolub. Boşalan yer olduqda ilk sizə məlumat veriləcək.
          </p>
        </div>
      ) : (
        <button
          type="button"
          className="web-btn-book-primary"
          onClick={handleBookNow}
        >
          <span>{tour.type === 'FOREIGN' ? 'Rezervasiya Et' : 'Avtobusda Yerini Seç'}</span>
          {tour.type === 'FOREIGN' ? <PlaneTakeoff size={16} /> : <ArrowRight size={16} />}
        </button>
      )}

      {/* Deposit Option Hint */}
      {allowDeposit && !isSoldOut && (
        <p className="web-booking-note">
          İlkin olaraq cəmi <strong>{depositPercentage}% ({formatPrice(depositAmount)})</strong> depozit ödəyib qalanını səfər gününə 5 gün qalmış tamamlaya bilərsiniz.
        </p>
      )}

      {/* Price Breakdown */}
      {!isSoldOut && (
        <div className="web-price-breakdown">
          <div className="web-price-row">
            <span>
              {isPackagesMode && selectedPackage
                ? `${selectedPackage.name}: ${formatPrice(unitPrice)} x ${passengerCount} Sərnişin`
                : isForeignHotelsMode && selectedHotel
                ? `${formatHotelOptionLabel(selectedHotel)}: ${formatPrice(unitPrice)} x ${passengerCount} Sərnişin`
                : `${formatPrice(unitPrice)} x ${passengerCount} Sərnişin`}
            </span>
            <span>{formatPrice(subtotal)}</span>
          </div>
          {discountAmount > 0 && (
            <div className="web-price-row" style={{ color: '#059669', fontWeight: 600 }}>
              <span>Kupon Endirimi</span>
              <span>-{formatPrice(discountAmount)}</span>
            </div>
          )}
          <div className="web-price-row">
            <span>Xidmət haqqı</span>
            <span className="web-free-badge">Pulsuz</span>
          </div>
          <div className="web-price-divider" />
          <div className="web-price-total-row">
            <span>Ümumi Məbləğ</span>
            <span>{formatPrice(finalPrice)}</span>
          </div>
        </div>
      )}

      {/* Trust reassurance icons */}
      <div className="web-booking-reassurance">
        <div className="web-reassurance-item">
          <ShieldCheck size={14} className="web-reassurance-icon" />
          <span>Dərhal Onlayn Təsdiq</span>
        </div>
        <div className="web-reassurance-item">
          <QrCode size={14} className="web-reassurance-icon" />
          <span>Elektron QR Bilet</span>
        </div>
        <div className="web-reassurance-item">
          <Clock size={14} className="web-reassurance-icon" />
          <span>24/7 Dəstək Xidməti</span>
        </div>
      </div>
    </div>

      {/* Mobile Sticky Bottom Booking Bar */}
      <div className="web-mobile-sticky-booking-bar">
        <div className="web-mobile-sticky-price">
          <span className="web-mobile-sticky-amount">{formatPrice(finalPrice)}</span>
          <span className="web-mobile-sticky-sub">
            {isPackagesMode && selectedPackage
              ? `${selectedPackage.name} • ${passengerCount} Sərnişin`
              : isForeignHotelsMode && selectedHotel
              ? `${formatHotelOptionLabel(selectedHotel)} • ${passengerCount} Sərnişin`
              : `${passengerCount} Sərnişin • Ümumi`}
          </span>
        </div>
        {isSoldOut ? (
          <button
            type="button"
            className="web-mobile-sticky-cta waitlist"
            disabled={waitingListLoading || waitingListJoined}
            onClick={handleJoinWaitingList}
          >
            {waitingListJoined ? 'Siyahıdasınız' : 'Növbəyə Yazıl'}
          </button>
        ) : (
          <button
            type="button"
            className="web-mobile-sticky-cta"
            onClick={handleBookNow}
          >
            <span>{tour.type === 'FOREIGN' ? 'Rezervasiya Et' : 'Yer Seç'}</span>
            <ArrowRight size={15} strokeWidth={1.75} />
          </button>
        )}
      </div>
    </>
  );
};
