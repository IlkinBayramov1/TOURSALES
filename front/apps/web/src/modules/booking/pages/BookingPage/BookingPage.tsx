import React from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTourDetail } from '@/modules/tour/hooks/useTourDetail';
import { useBookingFlow } from '@/modules/booking/hooks/useBookingFlow';
import { useSeatSelection } from '@/modules/booking/hooks/useSeatSelection';
import { BookingStepIndicator } from './components/BookingStepIndicator/BookingStepIndicator';
import { SeatSelectionStep } from './components/SeatSelectionStep/SeatSelectionStep';
import { PassengerDetailsStep } from './components/PassengerDetailsStep/PassengerDetailsStep';
import { BookingSummaryCard } from '@/modules/booking/components/BookingSummaryCard/BookingSummaryCard';
import { PromoInput } from '@/modules/booking/components/PromoInput/PromoInput';
import { Button, Spinner } from '@toursales/ui';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useToast } from '@/shared/context/ToastContext';
import './BookingPage.css';

export const BookingPage: React.FC = () => {
  const { tourId } = useParams<{ tourId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tour, loading: tourLoading } = useTourDetail(tourId);
  const { addToast } = useToast();

  const isForeign = tour?.type === 'FOREIGN';
  const urlPax = parseInt(searchParams.get('pax') || '1', 10);
  const initialPaxCount = !isNaN(urlPax) && urlPax > 0 ? urlPax : 1;
  const initialPromoCode = (searchParams.get('promo') || '').trim().toUpperCase();

  // For foreign tours, avoid bus seat locking sockets
  const seatTourId = isForeign ? '' : (tourId || '');
  const {
    seatMatrix,
    selectedSeats,
    toggleSeat,
    extendLock,
    isSocketConnected,
    lockTimeRemaining,
  } = useSeatSelection(seatTourId);

  const {
    step,
    setStep,
    passengers,
    updatePassenger,
    copyPassengerDetailsToAll,
    addPassenger,
    removePassenger,
    promoCode,
    setPromoCode,
    promoError,
    clearPromo,
    priceBreakdown,
  } = useBookingFlow(tour, isForeign ? undefined : selectedSeats, initialPaxCount, initialPromoCode);

  if (tourLoading || !tour) {
    return (
      <div className="web-booking-loading">
        <Spinner size="lg" />
        <p>Rezervasiya sistemi hazırlanır...</p>
      </div>
    );
  }

  const handleProceedToStep2 = () => {
    if (selectedSeats.length === 0) {
      addToast({ type: 'warning', message: 'Davam etmək üçün ən azı 1 oturacaq seçməlisiniz' });
      return;
    }
    setStep(2);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleProceedToCheckout = () => {
    if (passengers.length === 0) {
      addToast({ type: 'warning', message: 'Davam etmək üçün ən azı 1 sərnişin olmalıdır' });
      return;
    }

    const isForeign = tour.type === 'FOREIGN';

    // Validate each passenger individually with explicit feedback
    for (let i = 0; i < passengers.length; i++) {
      const p = passengers[i];
      const pLabel = isForeign ? `Sərnişin #${i + 1}` : `Sərnişin #${i + 1} (Oturacaq ${p.seatNumber})`;

      if (!p.fullName || p.fullName.trim().split(/\s+/).length < 2) {
        addToast({
          type: 'warning',
          message: `${pLabel}: Ad və soyad tam daxil edilməlidir (məs: Əli Məmmədov)`,
        });
        return;
      }

      const digitsOnlyPhone = (p.phone || '').replace(/\D/g, '');
      if (!digitsOnlyPhone || digitsOnlyPhone.length < 9) {
        addToast({
          type: 'warning',
          message: `${pLabel}: Ən azı 9 rəqəmli əlaqə nömrəsi daxil edilməlidir`,
        });
        return;
      }

      const fin = (p.finCode || p.idNumber || '').trim().toUpperCase();
      if (!fin || !/^[A-Z0-9]{7}$/.test(fin)) {
        addToast({
          type: 'warning',
          message: `${pLabel}: 7 simvollu FİN kod düzgün daxil edilməlidir (məs: 7ABC123)`,
        });
        return;
      }

      if (isForeign) {
        if (!p.passportNumber || p.passportNumber.trim().length < 6) {
          addToast({
            type: 'warning',
            message: `${pLabel}: Xarici pasport nömrəsi tələb olunur`,
          });
          return;
        }

        if (!p.birthDate) {
          addToast({
            type: 'warning',
            message: `${pLabel}: Doğum tarixi daxil edilməlidir`,
          });
          return;
        }

        if (!p.gender) {
          addToast({
            type: 'warning',
            message: `${pLabel}: Cinsiyyət seçilməlidir (Kişi / Qadın)`,
          });
          return;
        }
      }
    }

    // Normalized passengers payload
    const normalizedPassengers = passengers.map((p) => ({
      ...p,
      finCode: (p.finCode || p.idNumber || '').toUpperCase().trim(),
      idNumber: (p.finCode || p.idNumber || '').toUpperCase().trim(),
      passportNumber: p.passportNumber ? p.passportNumber.toUpperCase().trim() : undefined,
    }));

    // Save booking state in sessionStorage for CheckoutPage
    sessionStorage.removeItem('toursales_checkout_booking_id');
    sessionStorage.setItem(
      'toursales_checkout_data',
      JSON.stringify({
        tourId: tour.id,
        tour,
        selectedSeats: isForeign ? [] : selectedSeats,
        passengers: normalizedPassengers,
        promoCode,
        priceBreakdown,
      })
    );

    navigate(`/checkout/${tour.id}`);
  };

  return (
    <div className="web-booking-page">
      <div className="web-container">
        {/* Step Indicator */}
        <BookingStepIndicator currentStep={step} isForeignTour={isForeign} />

        <div className="web-booking-layout">
          {/* Main Content Step */}
          <main className="web-booking-main">
            {isForeign ? (
              /* Foreign Tour: Direct Passenger Details Flow (No Bus Seat Map) */
              <>
                <PassengerDetailsStep
                  passengers={passengers}
                  onUpdatePassenger={updatePassenger}
                  onCopyDetailsToAll={copyPassengerDetailsToAll}
                  isForeignTour={true}
                  onAddPassenger={addPassenger}
                  onRemovePassenger={removePassenger}
                />

                <div className="web-seat-step-promo-box" style={{ marginTop: 16 }}>
                  <PromoInput
                    onApplyPromo={setPromoCode}
                    onRemovePromo={clearPromo}
                    appliedPromo={promoCode}
                    discountAmount={priceBreakdown?.promoDiscount}
                    promoError={promoError}
                  />
                </div>

                <div className="web-booking-step-actions">
                  <Link to={`/tours/${tour.id}`}>
                    <Button variant="ghost" leftIcon={<ArrowLeft size={16} />}>
                      Tura Qayıt
                    </Button>
                  </Link>
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleProceedToCheckout}
                    rightIcon={<ArrowRight size={16} />}
                  >
                    Ödəniş Mərhələsinə Keç ({passengers.length} sərnişin)
                  </Button>
                </div>
              </>
            ) : (
              /* Domestic Tour: Standard 2-Step Flow (Seats -> Passengers) */
              <>
                {step === 1 && (
                  <>
                    <SeatSelectionStep
                      seatMatrix={seatMatrix}
                      selectedSeats={selectedSeats}
                      onToggleSeat={toggleSeat}
                      lockTimeRemaining={lockTimeRemaining}
                      promoCode={promoCode}
                      onApplyPromo={setPromoCode}
                      onRemovePromo={clearPromo}
                      promoDiscount={priceBreakdown?.promoDiscount}
                      promoError={promoError}
                      onExtendLock={extendLock}
                      isSocketConnected={isSocketConnected}
                    />

                    <div className="web-booking-step-actions">
                      <Link to={`/tours/${tour.id}`}>
                        <Button variant="ghost" leftIcon={<ArrowLeft size={16} />}>
                          Tura Qayıt
                        </Button>
                      </Link>
                      <Button
                        variant="primary"
                        size="lg"
                        disabled={selectedSeats.length === 0}
                        onClick={handleProceedToStep2}
                        rightIcon={<ArrowRight size={16} />}
                      >
                        Sərnişin Məlumatlarına Keç ({selectedSeats.length} yer)
                      </Button>
                    </div>
                  </>
                )}

                {step === 2 && (
                  <>
                    <PassengerDetailsStep
                      passengers={passengers}
                      onUpdatePassenger={updatePassenger}
                      onCopyDetailsToAll={copyPassengerDetailsToAll}
                      isForeignTour={false}
                    />

                    <div className="web-seat-step-promo-box" style={{ marginTop: 16 }}>
                      <PromoInput
                        onApplyPromo={setPromoCode}
                        onRemovePromo={clearPromo}
                        appliedPromo={promoCode}
                        discountAmount={priceBreakdown?.promoDiscount}
                        promoError={promoError}
                      />
                    </div>

                    <div className="web-booking-step-actions">
                      <Button
                        variant="ghost"
                        leftIcon={<ArrowLeft size={16} />}
                        onClick={() => setStep(1)}
                      >
                        Oturacaq Seçiminə Qayıt
                      </Button>
                      <Button
                        variant="primary"
                        size="lg"
                        onClick={handleProceedToCheckout}
                        rightIcon={<ArrowRight size={16} />}
                      >
                        Ödəniş Mərhələsinə Keç
                      </Button>
                    </div>
                  </>
                )}
              </>
            )}
          </main>

          {/* Right Summary Panel */}
          <aside className="web-booking-aside">
            <BookingSummaryCard
              tour={tour}
              selectedSeats={selectedSeats}
              priceBreakdown={priceBreakdown}
              passengersCount={passengers.length}
            />
          </aside>
        </div>
      </div>
    </div>
  );
};
