'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from '@/shared/navigation';
import { PaymentMethod, Tour, PassengerInfo, PriceCalculationResult } from '@toursales/types';
import { CheckoutTimer } from './components/CheckoutTimer/CheckoutTimer';
import {
  PaymentMethodSelector,
  CardDetails,
  isCardDetailsValid,
} from './components/PaymentMethodSelector/PaymentMethodSelector';
import { OrderSummaryPanel } from './components/OrderSummaryPanel/OrderSummaryPanel';
import { bookingApi } from '@/modules/booking/api/bookingApi';
import { Button, Spinner } from '@toursales/ui';
import { ArrowLeft, PlaneTakeoff } from 'lucide-react';
import { useToast } from '@/shared/context/ToastContext';
import { useAuth } from '@/shared/context/AuthContext';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { formatDate } from '@/shared/utils/formatters';
import { parseApiError } from '@/shared/api/errorHandler';
import {
  getPackageEffectivePrice,
  getPackageInclusions,
  hotelOptionToPackage,
  isForeignHotelSelectionTour,
  resolveSelectedHotelOption,
} from '@/modules/tour/utils/packageHelpers';
import './CheckoutPage.css';

const CHECKOUT_DATA_KEY = 'toursales_checkout_data';
const CHECKOUT_BOOKING_ID_KEY = 'toursales_checkout_booking_id';

export const CheckoutPage: React.FC = () => {
  const { user } = useAuth();
  const { formatPrice } = useCurrency();
  const { tourId, bookingId } = useParams<{ tourId?: string; bookingId?: string }>();
  const activeTourId = tourId || bookingId;
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [paymentScheme, setPaymentScheme] = useState<'FULL' | 'DEPOSIT'>('FULL');
  const [cardDetails, setCardDetails] = useState<CardDetails>({
    cardNumber: '',
    expiry: '',
    cvv: '',
  });
  const [showCardErrors, setShowCardErrors] = useState<boolean>(false);
  const [createdBookingId, setCreatedBookingId] = useState<string | null>(() =>
    sessionStorage.getItem(CHECKOUT_BOOKING_ID_KEY)
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [promoError, setPromoError] = useState<string | null>(null);

  const [bookingData, setBookingData] = useState<{
    tour: Tour;
    selectedSeats: number[];
    passengers: PassengerInfo[];
    promoCode?: string;
    priceBreakdown: PriceCalculationResult | null;
    packageId?: string;
    packageName?: string;
    packageUnitPrice?: number;
    packageInclusions?: string[];
  } | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem(CHECKOUT_DATA_KEY);
    if (!raw) {
      if (activeTourId) {
        navigate(`/tours/${activeTourId}`);
      } else {
        navigate('/catalog');
      }
      return;
    }
    try {
      const parsed = JSON.parse(raw);
      setBookingData(parsed);
    } catch {
      if (activeTourId) {
        navigate(`/tours/${activeTourId}`);
      } else {
        navigate('/catalog');
      }
    }
  }, [activeTourId, navigate]);

  const handleTimerExpire = useCallback(() => {
    addToast({
      type: 'warning',
      message: 'Ödəniş üçün ayrılan vaxt bitdi. Zəhmət olmasa tura qayıdaraq yerləri yenidən seçin.',
    });
    sessionStorage.removeItem(CHECKOUT_DATA_KEY);
    sessionStorage.removeItem(CHECKOUT_BOOKING_ID_KEY);
    setCreatedBookingId(null);
    const returnPath = activeTourId ? `/booking/${activeTourId}` : '/catalog';
    navigate(returnPath);
  }, [activeTourId, addToast, navigate]);

  const tourPrice = Number((bookingData?.tour as any)?.price ?? (bookingData?.tour as any)?.basePrice ?? 0);
  const rawPackageId = bookingData?.packageId || bookingData?.priceBreakdown?.packageId || undefined;
  const fallbackHotelAsPkg =
    bookingData?.tour && isForeignHotelSelectionTour(bookingData.tour)
      ? (() => {
          const resolved = resolveSelectedHotelOption(bookingData.tour, rawPackageId);
          return resolved ? hotelOptionToPackage(resolved) : null;
        })()
      : null;
  const effectivePackageId = rawPackageId || fallbackHotelAsPkg?.id || undefined;
  const effectivePackageName =
    bookingData?.packageName ||
    bookingData?.priceBreakdown?.packageName ||
    fallbackHotelAsPkg?.name ||
    undefined;
  const effectivePackageInclusions =
    bookingData?.packageInclusions && bookingData.packageInclusions.length > 0
      ? bookingData.packageInclusions
      : bookingData?.priceBreakdown?.packageInclusions &&
        bookingData.priceBreakdown.packageInclusions.length > 0
      ? bookingData.priceBreakdown.packageInclusions
      : fallbackHotelAsPkg
      ? getPackageInclusions(fallbackHotelAsPkg)
      : undefined;
  const effectiveUnitPrice = Number(
    bookingData?.packageUnitPrice ??
      (fallbackHotelAsPkg ? getPackageEffectivePrice(fallbackHotelAsPkg) : tourPrice)
  );
  const isForeignTour = bookingData?.tour?.type === 'FOREIGN';
  const seatsCount = isForeignTour
    ? (bookingData?.passengers?.length || 1)
    : (bookingData?.selectedSeats?.length || 1);
  const totalAmount = Number(
    bookingData?.priceBreakdown?.totalPrice ??
    (bookingData?.priceBreakdown as any)?.totalAmountAZN ??
    (effectiveUnitPrice * seatsCount)
  );

  const isDepositAllowed = bookingData?.tour?.allowDeposit !== false;
  const depositPercent = Number(bookingData?.tour?.depositPercentage || 30);
  const remainingPercent = Math.max(0, 100 - depositPercent);
  const depositAmount = Math.round(((totalAmount * depositPercent) / 100) * 100) / 100;
  const remainingAmount = Math.max(0, totalAmount - depositAmount);

  const tourStartDate = bookingData?.tour?.startDate
    ? new Date(bookingData.tour.startDate)
    : new Date(Date.now() + 10 * 86400000);
  const dueDays = bookingData?.tour?.depositDueDaysBefore || 5;
  const depositDueDate = new Date(tourStartDate.getTime() - dueDays * 86400000);

  const chargeAmount = paymentScheme === 'DEPOSIT' ? depositAmount : totalAmount;

  const updateCheckoutPromo = async (nextCode: string) => {
    if (!bookingData) return;
    const normalizedCode = nextCode.trim().toUpperCase();
    try {
      const res: any = await bookingApi.calculatePrice(bookingData.tour.id, {
        seatsCount,
        promoCode: normalizedCode || undefined,
        packageId: effectivePackageId,
      });

      if (!res) return;

      const promoDiscountVal = Number(res.promoDiscount ?? res.promoDiscountAZN ?? 0);
      if (normalizedCode && (res.promoError || promoDiscountVal <= 0)) {
        setPromoError(res.promoError || 'Promo kod etibarsızdır və ya bu tura şamil edilmir');
        return;
      }

      setPromoError(null);
      const nextBreakdown: PriceCalculationResult = {
        basePrice: Number(res.basePrice ?? res.basePriceAZN ?? effectiveUnitPrice),
        seatsCount: Number(res.seatsCount ?? res.seats ?? seatsCount),
        subtotal: Number(res.subtotal ?? (effectiveUnitPrice * seatsCount)),
        earlyBirdDiscount: Number(res.earlyBirdDiscount ?? 0),
        loyaltyDiscount: Number(res.loyaltyDiscount ?? 0),
        promoDiscount: promoDiscountVal,
        totalPrice: Number(res.totalPrice ?? res.totalAmountAZN ?? (effectiveUnitPrice * seatsCount)),
        currency: res.currency ?? res.targetCurrency ?? bookingData.tour.currency ?? 'AZN',
        packageId: res.packageId ?? effectivePackageId ?? null,
        packageName: res.packageName ?? effectivePackageName ?? null,
        packagePrice:
          res.packagePrice !== undefined ? Number(res.packagePrice) : bookingData.packageUnitPrice,
        packageInclusions: Array.isArray(res.packageInclusions)
          ? res.packageInclusions
          : effectivePackageInclusions,
      };

      const updated = {
        ...bookingData,
        promoCode: normalizedCode || undefined,
        priceBreakdown: nextBreakdown,
      };
      setBookingData(updated);
      sessionStorage.setItem(CHECKOUT_DATA_KEY, JSON.stringify(updated));
      sessionStorage.removeItem(CHECKOUT_BOOKING_ID_KEY);
      setCreatedBookingId(null);

      if (normalizedCode) {
        addToast({ type: 'success', message: `"${normalizedCode}" promo kodu tətbiq edildi.` });
      } else {
        addToast({ type: 'info', message: 'Promo kod ləğv edildi.' });
      }
    } catch (err: any) {
      setPromoError(parseApiError(err, 'Promo kod tətbiq edilərkən xəta baş verdi.'));
    }
  };

  const handlePayment = async () => {
    if (!bookingData) return;

    if (!isCardDetailsValid(cardDetails)) {
      setShowCardErrors(true);
      addToast({
        type: 'error',
        message: 'Zəhmət olmasa bank kartı məlumatlarını düzgün daxil edin.',
      });
      return;
    }

    setLoading(true);

    try {
      let activeBookingId = createdBookingId || sessionStorage.getItem(CHECKOUT_BOOKING_ID_KEY);

      if (!activeBookingId) {
        const primary = bookingData.passengers[0];
        const fullName = primary?.fullName || user?.name || 'Müştəri Sərnişin';
        const parts = fullName.trim().split(/\s+/);
        const passengerName = parts[0] || 'Müştəri';
        const passengerSurname = parts.slice(1).join(' ') || 'Sərnişin';
        const contactEmail = user?.email || (primary as any)?.email || '';
        const contactNumber = primary?.phone || (user as any)?.phoneNumber || user?.phone || '';
        const passengerPassport = isForeignTour
          ? (primary?.passportNumber || primary?.finCode || primary?.idNumber || undefined)
          : (primary?.finCode || primary?.idNumber || primary?.passportNumber || undefined);

        // 1. Create booking in backend (reuse existing bookingId on retry to prevent duplicate seat lock errors)
        const booking = await bookingApi.createBooking({
          tourId: bookingData.tour.id,
          seatNumbers: bookingData.selectedSeats,
          passengers: bookingData.passengers,
          packageId: effectivePackageId,
          promoCode: bookingData.promoCode,
          paymentMethod: 'CARD' as PaymentMethod,
          paymentType: paymentScheme,
          ...({
            passengerName,
            passengerSurname,
            passengerPassport,
            contactNumber,
            contactEmail,
            userId: user?.id,
            seats: seatsCount,
          } as any),
        });

        activeBookingId = booking.id;
        setCreatedBookingId(activeBookingId);
        sessionStorage.setItem(CHECKOUT_BOOKING_ID_KEY, activeBookingId);
      }

      // 2. Initialize card payment
      const paymentRes = await bookingApi.initPayment({
        bookingId: activeBookingId,
        amount: chargeAmount,
        currency: bookingData.tour.currency || 'AZN',
        provider: 'CARD',
        paymentMethod: 'CARD',
        paymentType: paymentScheme,
        returnUrl: `${window.location.origin}/voucher/${activeBookingId}`,
        cancelUrl: `${window.location.origin}/checkout/${bookingData.tour.id}`,
      });

      const redirectUrl = paymentRes?.paymentUrl || paymentRes?.redirectUrl || paymentRes?.checkoutUrl;
      const isSameOriginOrMock =
        !redirectUrl ||
        redirectUrl.startsWith('/') ||
        redirectUrl.startsWith(window.location.origin) ||
        redirectUrl.includes('localhost') ||
        redirectUrl.includes('mock') ||
        Boolean(paymentRes?.isMock) ||
        Boolean(paymentRes?.sandbox);

      if (process.env.NODE_ENV !== 'production' || isSameOriginOrMock) {
        await bookingApi.simulateSuccess({
          bookingId: activeBookingId,
          paymentType: paymentScheme,
          amount: chargeAmount,
        });
      } else if (redirectUrl) {
        sessionStorage.removeItem(CHECKOUT_DATA_KEY);
        sessionStorage.removeItem(CHECKOUT_BOOKING_ID_KEY);
        window.location.href = redirectUrl;
        return;
      }

      if (paymentScheme === 'DEPOSIT') {
        addToast({
          type: 'success',
          message: `${depositPercent}% depozit ödənişi uğurla tamamlandı! Qalan ${formatPrice(remainingAmount)} üçün ödəniş linki nömrənizə göndərildi.`,
        });
      } else {
        addToast({
          type: 'success',
          message: 'Ödəniş uğurla tamamlandı! Elektron biletiniz və QR vauçeriniz hazırlandı.',
        });
      }

      sessionStorage.removeItem(CHECKOUT_DATA_KEY);
      sessionStorage.removeItem(CHECKOUT_BOOKING_ID_KEY);
      setCreatedBookingId(null);
      navigate(`/voucher/${activeBookingId}`);
    } catch (err: any) {
      const msg = parseApiError(err);
      addToast({ type: 'error', message: msg });
    } finally {
      setLoading(false);
    }
  };

  if (!bookingData) {
    return (
      <div className="web-checkout-loading">
        <Spinner size="lg" />
        <p>Məlumatlar yoxlanılır...</p>
      </div>
    );
  }

  return (
    <div className="web-checkout-page">
      <div className="web-container">
        {/* Checkout Urgency Timer (only for domestic tours with locked seats) */}
        {!isForeignTour && bookingData.selectedSeats.length > 0 && (
          <CheckoutTimer initialSeconds={600} onExpire={handleTimerExpire} />
        )}

        <div className="web-checkout-layout">
          {/* Left Column: Payment Scheme + Bank Card Form */}
          <div className="web-checkout-left">
            {/* International Travel Alert Banner */}
            {bookingData.tour.type === 'FOREIGN' && (
              <div className="web-foreign-travel-notice-card">
                <div className="foreign-notice-icon-wrap">
                  <PlaneTakeoff size={24} />
                </div>
                <div className="foreign-notice-body">
                  <h4 className="foreign-notice-title">Beynəlxalq Səyahət və Pasport Qaydası</h4>
                  <p className="foreign-notice-desc">
                    Xarici pasportunuzun etibarlılıq müddəti turun bitmə tarixindən etibarən ən azı <strong>6 ay</strong> olmalıdır.
                    Beynəlxalq aviabilet, baqaj qeydiyyatı və tibbi sığorta təminatınız daxil etdiyiniz pasport məlumatlarına əsasən rəsmiləşdiriləcəkdir.
                  </p>
                </div>
              </div>
            )}

            {/* 1. FinTech Payment Scheme Selector (Full vs Deposit) */}
            {isDepositAllowed && (
              <div className="web-payment-scheme-card">
                <div className="scheme-card-header">
                  <h4>Ödəniş Modelini Seçin</h4>
                  <span className="scheme-subtitle">İstəyinizə uyğun rahat ödəniş sxemini təyin edin</span>
                </div>

                <div className="scheme-toggle-pills">
                  <button
                    type="button"
                    className={`scheme-pill-btn ${paymentScheme === 'FULL' ? 'active' : ''}`}
                    onClick={() => setPaymentScheme('FULL')}
                  >
                    <div className="scheme-pill-title">100% Tam Ödəniş</div>
                    <div className="scheme-pill-sub">Birdəfəlik tam ödəniş</div>
                    <div className="scheme-pill-price">{formatPrice(totalAmount)}</div>
                  </button>

                  <button
                    type="button"
                    className={`scheme-pill-btn ${paymentScheme === 'DEPOSIT' ? 'active' : ''}`}
                    onClick={() => setPaymentScheme('DEPOSIT')}
                  >
                    <div className="scheme-pill-badge">Çox Satılan</div>
                    <div className="scheme-pill-title">{depositPercent}% Depozit Seçimi</div>
                    <div className="scheme-pill-sub">İndi cəmi {depositPercent}%, qalan {remainingPercent}% sonra</div>
                    <div className="scheme-pill-price">{formatPrice(depositAmount)} indi</div>
                  </button>
                </div>

                {paymentScheme === 'DEPOSIT' && (
                  <div className="deposit-explanation-box">
                    <div className="deposit-steps-visual">
                      <div className="step-badge active">
                        <span className="step-num">1</span>
                        <div className="step-info">
                          <strong>İndi Ödənilir ({depositPercent}%):</strong>
                          <span>{formatPrice(depositAmount)}</span>
                        </div>
                      </div>
                      <div className="step-divider" />
                      <div className="step-badge future">
                        <span className="step-num">2</span>
                        <div className="step-info">
                          <strong>Qalan {remainingPercent}% (Son tarix: {formatDate(depositDueDate)}):</strong>
                          <span>{formatPrice(remainingAmount)}</span>
                        </div>
                      </div>
                    </div>
                    <p className="deposit-note-text">
                      Yerləriniz dərhal adınıza rəsmi qeydiyyata alınır. Qalan {remainingPercent}% məbləği turun çıxışına {dueDays} gün qalmışadək WhatsApp ilə göndəriləcək 1-klik ödəniş linki vasitəsilə rahatlıqla tamamlaya bilərsiniz.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* 2. Bank Card Payment Form */}
            <PaymentMethodSelector
              totalAmount={chargeAmount}
              currency={bookingData.tour.currency || 'AZN'}
              isForeignTour={bookingData.tour.type === 'FOREIGN'}
              cardDetails={cardDetails}
              onCardDetailsChange={setCardDetails}
              showValidationErrors={showCardErrors}
            />

            <div className="web-checkout-back-link">
              <Link
                to={`/booking/${activeTourId || bookingData.tour.id}?pax=${seatsCount}${
                  bookingData.promoCode ? `&promo=${encodeURIComponent(bookingData.promoCode)}` : ''
                }${
                  effectivePackageId ? `&packageId=${encodeURIComponent(effectivePackageId)}` : ''
                }`}
              >
                <Button variant="ghost">
                  <ArrowLeft size={16} />
                  <span>Sərnişin məlumatlarını redaktə et</span>
                </Button>
              </Link>
            </div>
          </div>

          {/* Right Column: Order Summary and Pay Action */}
          <div className="web-checkout-right">
            <OrderSummaryPanel
              tour={bookingData.tour}
              passengers={bookingData.passengers}
              priceBreakdown={bookingData.priceBreakdown}
              onPay={handlePayment}
              isLoading={loading}
              paymentScheme={paymentScheme}
              depositAmount={depositAmount}
              remainingAmount={remainingAmount}
              promoCode={bookingData.promoCode}
              promoError={promoError}
              onApplyPromo={(code) => updateCheckoutPromo(code)}
              onRemovePromo={() => updateCheckoutPromo('')}
              packageName={effectivePackageName}
              packageInclusions={effectivePackageInclusions}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
