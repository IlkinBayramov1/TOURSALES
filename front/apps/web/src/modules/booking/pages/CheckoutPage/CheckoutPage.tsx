import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { PaymentMethod, Tour, PassengerInfo, PriceCalculationResult } from '@toursales/types';
import { CheckoutTimer } from './components/CheckoutTimer/CheckoutTimer';
import { PaymentMethodSelector } from './components/PaymentMethodSelector/PaymentMethodSelector';
import { OrderSummaryPanel } from './components/OrderSummaryPanel/OrderSummaryPanel';
import { bookingApi } from '@/modules/booking/api/bookingApi';
import { Button, Spinner, Modal } from '@toursales/ui';
import { ArrowLeft, Copy, Check, Terminal, ExternalLink, PlaneTakeoff } from 'lucide-react';
import { useToast } from '@/shared/context/ToastContext';
import { useAuth } from '@/shared/context/AuthContext';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { formatDate } from '@/shared/utils/formatters';
import { parseApiError } from '@/shared/api/errorHandler';
import './CheckoutPage.css';

interface TerminalModalState {
  isOpen: boolean;
  provider: string;
  bookingId: string;
  terminalCode: string;
  amount: number;
  currency: string;
}

export const CheckoutPage: React.FC = () => {
  const { user } = useAuth();
  const { formatPrice } = useCurrency();
  const { tourId, bookingId } = useParams<{ tourId?: string; bookingId?: string }>();
  const activeTourId = tourId || bookingId;
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('BIRBANK');
  const [paymentScheme, setPaymentScheme] = useState<'FULL' | 'DEPOSIT'>('FULL');
  const [installmentMonths, setInstallmentMonths] = useState<number>(1);
  const [detectedCard, setDetectedCard] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [codeCopied, setCodeCopied] = useState<boolean>(false);
  const [terminalModal, setTerminalModal] = useState<TerminalModalState | null>(null);

  const [bookingData, setBookingData] = useState<{
    tour: Tour;
    selectedSeats: number[];
    passengers: PassengerInfo[];
    promoCode?: string;
    priceBreakdown: PriceCalculationResult | null;
  } | null>(null);

  useEffect(() => {
    const raw = sessionStorage.getItem('toursales_checkout_data');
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
      if (parsed?.tour?.type === 'FOREIGN') {
        setPaymentMethod('STRIPE');
      }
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
    sessionStorage.removeItem('toursales_checkout_data');
    const returnPath = activeTourId ? `/booking/${activeTourId}` : '/catalog';
    navigate(returnPath);
  }, [activeTourId, addToast, navigate]);

  const handleCopyTerminalCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCodeCopied(true);
    addToast({ type: 'success', message: 'Terminal ödəniş kodu kopyalandı!' });
    setTimeout(() => setCodeCopied(false), 3000);
  };

  const tourPrice = Number((bookingData?.tour as any)?.price ?? (bookingData?.tour as any)?.basePrice ?? 0);
  const isForeignTour = bookingData?.tour?.type === 'FOREIGN';
  const seatsCount = isForeignTour
    ? (bookingData?.passengers?.length || 1)
    : (bookingData?.selectedSeats?.length || 1);
  const totalAmount = Number(
    bookingData?.priceBreakdown?.totalPrice ??
    (bookingData?.priceBreakdown as any)?.totalAmountAZN ??
    (tourPrice * seatsCount)
  );

  const isDepositAllowed = bookingData?.tour?.allowDeposit !== false;
  const depositPercent = Number(bookingData?.tour?.depositPercentage || 30);
  const remainingPercent = Math.max(0, 100 - depositPercent);
  const depositAmount = Math.round(((totalAmount * depositPercent) / 100) * 100) / 100;
  const remainingAmount = Math.max(0, totalAmount - depositAmount);

  const tourStartDate = bookingData?.tour?.startDate ? new Date(bookingData.tour.startDate) : new Date(Date.now() + 10 * 86400000);
  const dueDays = bookingData?.tour?.depositDueDaysBefore || 5;
  const depositDueDate = new Date(tourStartDate.getTime() - (dueDays * 86400000));

  const chargeAmount = paymentScheme === 'DEPOSIT' ? depositAmount : totalAmount;

  const handlePayment = async () => {
    if (!bookingData) return;
    setLoading(true);

    const isTerminal = paymentMethod === 'EMANAT' || paymentMethod === 'MILLION';

    try {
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

      // 1. Create booking in backend with paymentType (FULL / DEPOSIT)
      const booking = await bookingApi.createBooking({
        tourId: bookingData.tour.id,
        seatNumbers: bookingData.selectedSeats,
        passengers: bookingData.passengers,
        promoCode: bookingData.promoCode,
        paymentMethod,
        paymentType: paymentScheme,
        installmentMonths: installmentMonths || 1,
        installmentCardType: detectedCard?.cardName || paymentMethod,
        ...({
          passengerName,
          passengerSurname,
          passengerPassport,
          contactNumber,
          contactEmail,
          userId: user?.id,
          seats: seatsCount,
          paidAmount: isTerminal ? 0 : chargeAmount,
          paymentStatus: isTerminal ? 'PENDING' : (paymentScheme === 'DEPOSIT' ? 'PARTIALLY_PAID' : 'PAID'),
        } as any),
      });

      // 2. Initialize payment with selected gateway
      const providerKey =
        paymentMethod === 'KAPITAL_BANK' ? 'KAPITAL' : paymentMethod;

      const paymentRes = await bookingApi.initPayment({
        bookingId: booking.id,
        amount: chargeAmount,
        currency: bookingData.tour.currency || 'AZN',
        provider: providerKey,
        paymentType: paymentScheme,
        installmentMonths,
        returnUrl: `${window.location.origin}/voucher/${booking.id}`,
        cancelUrl: `${window.location.origin}/checkout/${bookingData.tour.id}`,
      });

      // If Terminal payment, show modal with code
      if (isTerminal) {
        const terminalCode = booking.bookingNumber || booking.id.replace('TR-', 'TS-');
        setTerminalModal({
          isOpen: true,
          provider: paymentMethod === 'EMANAT' ? 'eManat' : 'MilliÖN',
          bookingId: booking.id,
          terminalCode,
          amount: chargeAmount,
          currency: bookingData.tour.currency || 'AZN',
        });
      } else {
        const redirectUrl = paymentRes?.paymentUrl || paymentRes?.redirectUrl || paymentRes?.checkoutUrl;
        if (redirectUrl) {
          sessionStorage.removeItem('toursales_checkout_data');
          window.location.href = redirectUrl;
          return;
        }

        if (import.meta.env.DEV) {
          try {
            await bookingApi.simulateSuccess({
              bookingId: booking.id,
              paymentType: paymentScheme,
              amount: chargeAmount,
            });
          } catch {
            // continue
          }
        }
        // Card payment success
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
        sessionStorage.removeItem('toursales_checkout_data');
        navigate(`/voucher/${booking.id}`);
      }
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
          {/* Left Column: Payment Scheme + Payment Method Selection */}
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

            {/* 1. FinTech Payment Scheme Selector (Full vs 30% Deposit) */}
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
                    <div className="scheme-pill-sub">Birdəfəlik və ya Taksitlə</div>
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

            {/* 2. Payment Method Selector */}
            <PaymentMethodSelector
              selectedMethod={paymentMethod}
              onSelectMethod={setPaymentMethod}
              totalAmount={chargeAmount}
              currency={bookingData.tour.currency || 'AZN'}
              selectedInstallment={installmentMonths}
              onSelectInstallment={setInstallmentMonths}
              onCardDetected={setDetectedCard}
              isForeignTour={bookingData.tour.type === 'FOREIGN'}
            />

            <div className="web-checkout-back-link">
              <Link to={`/booking/${activeTourId || bookingData.tour.id}`}>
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
            />
          </div>
        </div>
      </div>

      {/* Terminal Payment Instruction Modal */}
      {terminalModal && (
        <Modal
          isOpen={terminalModal.isOpen}
          onClose={() => {
            sessionStorage.removeItem('toursales_checkout_data');
            navigate(`/voucher/${terminalModal.bookingId}`);
          }}
          title={
            <div className="terminal-modal-header-title">
              <Terminal size={22} className="terminal-modal-title-icon" />
              <span>{terminalModal.provider} Terminalı üçün Ödəniş Kodu</span>
            </div>
          }
          size="md"
        >
          <div className="web-terminal-modal-body">
            {bookingData.tour.type === 'FOREIGN' ? (
              <p className="terminal-modal-desc">
                Rezervasiyanız qeydə alındı və xarici tur yerləriniz <strong>12 saat</strong> müddətinə bloklandı.
                Nəzərə alın ki, bu ödəniş kodu <strong>yalnız Azərbaycan ərazisindəki {terminalModal.provider} terminallarında</strong> nağd qəbul olunur.
              </p>
            ) : (
              <p className="terminal-modal-desc">
                Rezervasiyanız qeydə alındı və oturacaqlarınız <strong>12 saat</strong> müddətinə bloklandı.
                Aşağıdakı kodu istənilən <strong>{terminalModal.provider}</strong> terminalında daxil edərək nağd ödəniş edə bilərsiniz.
              </p>
            )}

            <div className="terminal-code-display-box">
              <span className="code-label">Terminal Ödəniş Kodu:</span>
              <div className="code-value-row">
                <span className="code-digits">{terminalModal.terminalCode}</span>
                <button
                  type="button"
                  className="terminal-copy-action-btn"
                  onClick={() => handleCopyTerminalCode(terminalModal.terminalCode)}
                >
                  {codeCopied ? <Check size={18} /> : <Copy size={18} />}
                  <span>{codeCopied ? 'Kopyalandı' : 'Kodu Kopyala'}</span>
                </button>
              </div>
              <span className="code-amount-notice">
                Ödəniləcək məbləğ: <strong>{terminalModal.amount} {terminalModal.currency}</strong>
              </span>
            </div>

            <div className="terminal-steps-timeline">
              <h5>Addım-addım necə ödəmək olar?</h5>
              <ol>
                <li>Ən yaxın <strong>{terminalModal.provider}</strong> terminalına yaxınlaşın.</li>
                <li>Ekranda <strong>"Turizm və Biletlər"</strong> kateqoriyasını seçin.</li>
                <li><strong>"TOURSALES"</strong> xidmətinə klikləyin.</li>
                <li>Yuxarıdakı <strong>{terminalModal.terminalCode}</strong> kodunu daxil edin.</li>
                <li><strong>{terminalModal.amount} {terminalModal.currency}</strong> nağd məbləği daxil edin və qəbzi götürün.</li>
              </ol>
            </div>

            <div className="terminal-modal-actions">
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  sessionStorage.removeItem('toursales_checkout_data');
                  navigate(`/voucher/${terminalModal.bookingId}`);
                }}
                rightIcon={<ExternalLink size={16} />}
                style={{ width: '100%' }}
              >
                Elektron Vauçerə Keçid
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
