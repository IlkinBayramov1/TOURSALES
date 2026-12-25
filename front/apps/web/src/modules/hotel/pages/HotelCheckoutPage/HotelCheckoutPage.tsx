'use client';

import React, { useState } from 'react';
import { useParams, useSearchParams, Link } from '@/shared/navigation';
import {
  ShieldCheck,
  CreditCard,
  CheckCircle2,
  User,
  AlertCircle,
  Loader2,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { hotelApi } from '../../api/hotelApi';
import { CreateHotelBookingPayload, HotelBooking } from '@toursales/types';
import { useCurrency } from '../../../../shared/context/CurrencyContext';
import { parseApiError } from '../../../../shared/api/errorHandler';
import './HotelCheckoutPage.css';

export const HotelCheckoutPage: React.FC = () => {
  const { roomTypeId } = useParams<{ roomTypeId: string }>();
  const [searchParams] = useSearchParams();
  const { formatPrice } = useCurrency();

  const hotelIdParam = searchParams.get('hotelId') || '';
  const checkInDate = searchParams.get('checkIn') || '';
  const checkOutDate = searchParams.get('checkOut') || '';
  const nightsCount = Math.max(1, parseInt(searchParams.get('nights') || '1', 10));
  const roomNameParam = searchParams.get('roomName') || 'Standart Otaq';
  const hotelNameParam = searchParams.get('hotelName') || 'Otel Qonaqlaması';
  const priceParam = Number(searchParams.get('price')) || 150;
  const fromTour = searchParams.get('fromTour');
  const linkedTourBookingId = searchParams.get('linkedTourBookingId') || '';
  const isAlreadyDiscounted = searchParams.get('discounted') === 'true';

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('+994 ');
  const [guestEmail, setGuestEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [paymentType, setPaymentType] = useState<'DEPOSIT_30' | 'FULL_PAYMENT'>('DEPOSIT_30');
  const [paymentProvider, setPaymentProvider] = useState<'BIRKART' | 'TAMKART' | 'BOLKART' | 'CARD'>('CARD');
  const [installmentMonths, setInstallmentMonths] = useState<number>(3);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<HotelBooking | null>(null);

  const isCrossSell = Boolean(fromTour || linkedTourBookingId);
  const discountMultiplier = isCrossSell && !isAlreadyDiscounted ? 0.9 : 1.0;
  const nightlyRate = Math.round(priceParam * discountMultiplier);
  const totalAmount = nightlyRate * nightsCount;
  const depositAmount = Math.round(totalAmount * 0.3);
  const balanceAmount = totalAmount - depositAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomTypeId || !checkInDate || !checkOutDate) {
      setError('Tarixlər və otaq məlumatları tam deyil.');
      return;
    }

    if (!guestName.trim() || guestPhone.trim().length < 9) {
      setError('Zəhmət olmasa ad, soyad və əlaqə nömrənizi qeyd edin.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const payload: CreateHotelBookingPayload = {
        hotelId: hotelIdParam || undefined,
        roomTypeId,
        checkInDate,
        checkOutDate,
        roomsCount: 1,
        guestsCount: 2,
        primaryGuestName: guestName.trim(),
        primaryGuestPhone: guestPhone.trim(),
        primaryGuestEmail: guestEmail.trim() || undefined,
        guestNotes: specialRequests.trim() || undefined,
        paymentType,
        paymentMethod: paymentType === 'FULL_PAYMENT' ? paymentProvider : 'CARD',
        installmentMonths:
          paymentType === 'FULL_PAYMENT' && paymentProvider !== 'CARD'
            ? installmentMonths
            : undefined,
        linkedTourBookingId: linkedTourBookingId || undefined,
      };

      const booking = await hotelApi.createHotelBooking(payload);
      setConfirmedBooking(booking);
    } catch (err: unknown) {
      setError(
        parseApiError(
          err,
          'Rezervasiya tamamlanarkən xəta baş verdi. Zəhmət olmasa məlumatları yoxlayın.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedBooking) {
    const confirmedPhone =
      confirmedBooking.primaryGuestPhone || confirmedBooking.guestPhone || guestPhone;
    const confirmedName =
      confirmedBooking.primaryGuestName || confirmedBooking.guestName || guestName;
    const confirmedPaid =
      confirmedBooking.paidAmount ?? confirmedBooking.depositAmount ?? depositAmount;
    const confirmedRemaining =
      confirmedBooking.remainingAmount ?? confirmedBooking.remainingBalance ?? balanceAmount;

    return (
      <div className="web-hotel-checkout-page">
        <div className="web-checkout-success-card">
          <div className="web-checkout-success-icon">
            <CheckCircle2 size={40} strokeWidth={1.75} />
          </div>

          <h1 className="web-checkout-success-title">
            Rezervasiyanız Uğurla Qeydə Alındı!
          </h1>
          <p className="web-checkout-success-desc">
            Təsdiq bildirişi və rəqəmsal QR vauçer WhatsApp nömrənizə ({confirmedPhone}) göndərildi.
          </p>

          <div className="web-checkout-success-code">
            {confirmedBooking.bookingNumber}
          </div>

          <div className="web-checkout-success-details">
            <div className="web-summary-line">
              <span>Qonaq:</span>
              <strong>{confirmedName}</strong>
            </div>
            <div className="web-summary-line">
              <span>Giriş / Çıxış:</span>
              <strong>
                {new Date(confirmedBooking.checkInDate).toLocaleDateString('az-AZ')} -{' '}
                {new Date(confirmedBooking.checkOutDate).toLocaleDateString('az-AZ')} ({confirmedBooking.nightsCount} gecə)
              </strong>
            </div>
            <div className="web-summary-line">
              <span>Ümumi Məbləğ:</span>
              <strong>{formatPrice(confirmedBooking.totalAmount)}</strong>
            </div>
            {confirmedBooking.paymentType === 'DEPOSIT_30' && (
              <>
                <div className="web-summary-line web-summary-line-paid">
                  <span>Ödənilən 30% Depozit:</span>
                  <strong>{formatPrice(confirmedPaid)}</strong>
                </div>
                <div className="web-summary-line web-summary-line-remaining">
                  <span>Qalan Qalıq Məbləğ:</span>
                  <strong>{formatPrice(confirmedRemaining)}</strong>
                </div>
              </>
            )}
          </div>

          <div className="web-checkout-success-actions">
            <Link
              to={`/voucher/${confirmedBooking.id}`}
              className="web-checkout-action-primary"
            >
              Elektron QR Vauçeri Aç
            </Link>
            <button
              type="button"
              className="web-checkout-action-secondary"
              onClick={() => {
                const msg = `Salam! TOURSALES portalından ${confirmedBooking.bookingNumber} nömrəli otel rezervasiyam təsdiqləndi: ${window.location.origin}/voucher/${confirmedBooking.id}`;
                window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank');
              }}
            >
              WhatsApp ilə Paylaş
            </button>
            <Link to="/account/bookings" className="web-checkout-action-secondary">
              Sifarişlərimə Keç
            </Link>
            <Link to="/" className="web-checkout-action-secondary">
              Ana Səhifə
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="web-hotel-checkout-page">
      <div className="web-checkout-header">
        <h1 className="web-checkout-title">Otel Qonaqlamasının Rəsmiləşdirilməsi</h1>
        <p className="web-checkout-subtitle">
          Təhlükəsiz və rəsmi nağdsız ödəniş, ani elektron vauçer və WhatsApp bildirişi
        </p>
      </div>

      <div className="web-checkout-grid">
        <form onSubmit={handleSubmit} className="web-checkout-form-card">
          {error && (
            <div className="web-checkout-error-box">
              <AlertCircle size={20} strokeWidth={1.75} />
              <span>{error}</span>
            </div>
          )}

          <div>
            <h2 className="web-checkout-section-heading">
              <User size={20} strokeWidth={1.75} className="web-checkout-heading-icon" />
              <span>Əsas Qonaq və Əlaqə Məlumatları</span>
            </h2>

            <div className="web-checkout-inputs-grid">
              <div className="web-checkout-input-field">
                <label htmlFor="hotel-guest-name">Ad və Soyad *</label>
                <input
                  id="hotel-guest-name"
                  type="text"
                  required
                  placeholder="Məs: Cəmil Əliyev"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                />
              </div>

              <div className="web-checkout-input-field">
                <label htmlFor="hotel-guest-phone">WhatsApp Mobil Nömrəsi *</label>
                <input
                  id="hotel-guest-phone"
                  type="tel"
                  required
                  placeholder="+994 50 123 45 67"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                />
              </div>

              <div className="web-checkout-input-field web-checkout-input-full">
                <label htmlFor="hotel-guest-email">E-poçt Ünvanı (İxtiyari)</label>
                <input
                  id="hotel-guest-email"
                  type="email"
                  placeholder="qonaq@example.com"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                />
              </div>

              <div className="web-checkout-input-field web-checkout-input-full">
                <label htmlFor="hotel-guest-notes">Xüsusi İstəklər (İxtiyari)</label>
                <textarea
                  id="hotel-guest-notes"
                  rows={2}
                  placeholder="Məs: Sakit otaq, körpə çarpayısı, gec giriş və s."
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div>
            <h2 className="web-checkout-section-heading">
              <CreditCard size={20} strokeWidth={1.75} className="web-checkout-heading-icon" />
              <span>Ödəniş Seçimi</span>
            </h2>

            <div className="web-checkout-payment-modes">
              <div
                className={`web-checkout-mode-card ${paymentType === 'DEPOSIT_30' ? 'active' : ''}`}
                onClick={() => setPaymentType('DEPOSIT_30')}
              >
                <div className="web-checkout-mode-title">
                  <span>30% İlkin Depozit</span>
                  <span className="web-checkout-mode-badge-rec">Tövsiyə olunur</span>
                </div>
                <p className="web-checkout-mode-desc">
                  İndi sadəcə 30% depozit ödəyərək otağınızı zəmanətə alın. Qalan 70% gəlişə 3 gün qalmış və ya oteldə ödənilir.
                </p>
              </div>

              <div
                className={`web-checkout-mode-card ${paymentType === 'FULL_PAYMENT' ? 'active' : ''}`}
                onClick={() => setPaymentType('FULL_PAYMENT')}
              >
                <div className="web-checkout-mode-title">
                  <span>100% Tam Ödəniş</span>
                  <span className="web-checkout-mode-badge-inst">Taksitlə</span>
                </div>
                <p className="web-checkout-mode-desc">
                  Birkart və ya Tamkart ilə 12 ayadək faizsiz taksit və ya bank kartı ilə tam nağdsız ödəniş.
                </p>
              </div>
            </div>

            {paymentType === 'FULL_PAYMENT' && (
              <div className="web-checkout-installment-wrap">
                <label className="web-checkout-sublabel">
                  Taksit və Kart Təminatçısı
                </label>
                <div className="web-checkout-providers-grid">
                  {(['CARD', 'BIRKART', 'TAMKART', 'BOLKART'] as const).map((prov) => (
                    <button
                      type="button"
                      key={prov}
                      className={`web-installment-pill ${paymentProvider === prov ? 'active' : ''}`}
                      onClick={() => setPaymentProvider(prov)}
                    >
                      {prov === 'CARD' ? 'Bank Kartı' : prov}
                    </button>
                  ))}
                </div>

                {paymentProvider !== 'CARD' && (
                  <div className="web-checkout-months-wrap">
                    <label className="web-checkout-sublabel">
                      Taksit Müddəti (Faizsiz)
                    </label>
                    <div className="web-installment-options">
                      {[3, 6, 12].map((m) => (
                        <button
                          type="button"
                          key={m}
                          className={`web-installment-pill ${installmentMonths === m ? 'active' : ''}`}
                          onClick={() => setInstallmentMonths(m)}
                        >
                          {m} Ay ({formatPrice(Math.round(totalAmount / m))}/ay)
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="web-checkout-submit-btn"
          >
            {submitting ? (
              <>
                <Loader2 size={20} strokeWidth={1.75} className="animate-spin" />
                <span>Bronlaşdırma aparılır...</span>
              </>
            ) : (
              <>
                <ShieldCheck size={20} strokeWidth={1.75} />
                <span>
                  {paymentType === 'DEPOSIT_30'
                    ? `${formatPrice(depositAmount)} Depoziti Təsdiqlə və Ödə`
                    : `${formatPrice(totalAmount)} Tam Ödənişi Tamamla`}
                </span>
              </>
            )}
          </button>
        </form>

        <aside className="web-checkout-summary-card">
          <div className="web-summary-hotel-header">
            <h3 className="web-summary-hotel-name">{hotelNameParam}</h3>
            <div className="web-summary-room-name">{roomNameParam}</div>
            {isCrossSell && (
              <div className="web-summary-cross-sell-badge">
                <Sparkles size={13} strokeWidth={1.75} />
                <span>Turla Birlikdə 10% Paket Endirimi</span>
              </div>
            )}
          </div>

          <div className="web-summary-dates-box">
            <div>
              <div className="web-summary-date-label">Giriş</div>
              <strong className="web-summary-date-val">{checkInDate || 'Təyin edilməyib'}</strong>
            </div>
            <div className="web-summary-date-right">
              <div className="web-summary-date-label">Çıxış</div>
              <strong className="web-summary-date-val">{checkOutDate || 'Təyin edilməyib'}</strong>
            </div>
          </div>

          <div className="web-summary-line">
            <span>Qonaqlama müddəti:</span>
            <strong>{nightsCount} Gecə</strong>
          </div>

          <div className="web-summary-line">
            <span>Qonaq sayı:</span>
            <strong>2 Nəfər</strong>
          </div>

          <div className="web-summary-total-line">
            <span>Ümumi Qiymət:</span>
            <span>{formatPrice(totalAmount)}</span>
          </div>

          {paymentType === 'DEPOSIT_30' && (
            <div className="web-summary-deposit-box">
              <div className="web-summary-deposit-row">
                <span>İndi Ödəniləcək (30%):</span>
                <span>{formatPrice(depositAmount)}</span>
              </div>
              <div className="web-summary-balance-row">
                <span>Gəlişdən əvvəl qalıq:</span>
                <span>{formatPrice(balanceAmount)}</span>
              </div>
            </div>
          )}

          <div className="web-summary-whatsapp-note">
            <MessageSquare size={16} strokeWidth={1.75} className="web-summary-wa-icon" />
            <span>QR kodlu vauçer və təsdiq dərhal WhatsApp-a göndərilir.</span>
          </div>
        </aside>
      </div>
    </div>
  );
};
