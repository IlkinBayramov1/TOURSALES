import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { ShieldCheck, Calendar, Users, ChevronDown, QrCode, Clock, ArrowRight, Tag, Check, AlertCircle, Sparkles, UserPlus, Zap, Flame, PlaneTakeoff } from 'lucide-react';
import { Tour } from '@toursales/types';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { useAuth } from '@/shared/context/AuthContext';
import { formatDate } from '@/shared/utils/formatters';
import { campaignApi } from '@/modules/campaign/api/campaignApi';
import { tourApi } from '@/modules/tour/api/tourApi';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import './TourStickyBookingBar.css';

interface TourStickyBookingBarProps {
  tour: Tour;
}

export const TourStickyBookingBar: React.FC<TourStickyBookingBarProps> = ({ tour }) => {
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

  // Promo Code State
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoMeta, setPromoMeta] = useState<{ discountType?: string; discountValue?: number } | null>(null);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccessMsg, setPromoSuccessMsg] = useState<string | null>(null);

  // Smart Yield Pricing Calculation
  const basePrice = tour.basePrice ?? tour.price ?? 0;
  const unitPrice = tour.dynamicPrice ?? tour.price ?? basePrice;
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

  const handleRemovePromo = () => {
    setAppliedPromo(null);
    setPromoMeta(null);
    setDiscountAmount(0);
    setPromoInput('');
    setPromoSuccessMsg(null);
    setPromoError(null);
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

    const newSubtotal = val * unitPrice;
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
  };

  const handleBookNow = () => {
    const params = new URLSearchParams();
    params.set('pax', passengerCount.toString());
    if (appliedPromo) params.set('promo', appliedPromo);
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
            <span>{formatPrice(unitPrice)} x {passengerCount} Sərnişin</span>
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
          <span className="web-mobile-sticky-sub">{passengerCount} Sərnişin • Ümumi</span>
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
