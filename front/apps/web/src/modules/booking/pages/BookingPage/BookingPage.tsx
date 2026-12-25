'use client';

import React, { useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from '@/shared/navigation';
import { useTourDetail } from '@/modules/tour/hooks/useTourDetail';
import {
  getHotelOptionPrice,
  getPackageEffectivePrice,
  getPackageInclusions,
  getSortedPackages,
  hotelOptionToPackage,
} from '@/modules/tour/utils/packageHelpers';
import { useBookingFlow } from '@/modules/booking/hooks/useBookingFlow';
import { useSeatSelection } from '@/modules/booking/hooks/useSeatSelection';
import { BookingStepIndicator } from './components/BookingStepIndicator/BookingStepIndicator';
import { SeatSelectionStep } from './components/SeatSelectionStep/SeatSelectionStep';
import { PassengerDetailsStep } from './components/PassengerDetailsStep/PassengerDetailsStep';
import { BookingSummaryCard } from '@/modules/booking/components/BookingSummaryCard/BookingSummaryCard';
import { PromoInput } from '@/modules/booking/components/PromoInput/PromoInput';
import { Button, Spinner } from '@toursales/ui';
import { ArrowLeft, ArrowRight, Check, Hotel, Star, Utensils } from 'lucide-react';
import { useToast } from '@/shared/context/ToastContext';
import { useCurrency } from '@/shared/context/CurrencyContext';
import './BookingPage.css';

export const BookingPage: React.FC = () => {
  const { tourId } = useParams<{ tourId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { tour, loading: tourLoading } = useTourDetail(tourId);
  const { addToast } = useToast();
  const { formatPrice } = useCurrency();

  const isForeign = tour?.type === 'FOREIGN';
  const urlPax = parseInt(searchParams.get('pax') || '1', 10);
  const initialPaxCount = !isNaN(urlPax) && urlPax > 0 ? urlPax : 1;
  const initialPromoCode = (searchParams.get('promo') || '').trim().toUpperCase();
  const initialPackageId = (searchParams.get('packageId') || '').trim();

  const sortedPackages = useMemo(() => getSortedPackages(tour), [tour]);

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
    selectedPackageId,
    setSelectedPackageId,
    selectedPackage,
    selectedHotel,
    hotelOptions,
    priceBreakdown,
  } = useBookingFlow(
    tour,
    isForeign ? undefined : selectedSeats,
    initialPaxCount,
    initialPromoCode,
    initialPackageId
  );

  const effectiveSelectedPackage = useMemo(
    () => selectedPackage ?? (selectedHotel ? hotelOptionToPackage(selectedHotel) : null),
    [selectedPackage, selectedHotel]
  );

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
        ...(effectiveSelectedPackage
          ? {
              packageId: effectiveSelectedPackage.id,
              packageName: effectiveSelectedPackage.name,
              packageUnitPrice: getPackageEffectivePrice(effectiveSelectedPackage),
              packageInclusions: getPackageInclusions(effectiveSelectedPackage),
            }
          : {}),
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
              /* Foreign Tour: Hotel Option Selector (if applicable) + Direct Passenger Details Flow */
              <>
                {hotelOptions.length > 0 && (
                  <div className="web-booking-hotel-selector">
                    <div className="web-booking-hotel-selector-head">
                      <div>
                        <h3 className="web-booking-hotel-selector-title">
                          <Hotel size={18} />
                          <span>Hotel Seçimi</span>
                        </h3>
                        <p className="web-booking-hotel-selector-sub">
                          Seçdiyiniz hotelə uyğun adambaşı paket qiyməti dərhal yenilənir.
                        </p>
                      </div>
                    </div>

                    <div className="web-booking-hotel-grid">
                      {hotelOptions.map((hotel) => {
                        const isSelected = hotel.id === selectedHotel?.id;
                        const hotelPrice = getHotelOptionPrice(hotel);
                        return (
                          <button
                            key={hotel.id}
                            type="button"
                            onClick={() => setSelectedPackageId(hotel.id)}
                            className={`web-booking-hotel-card ${isSelected ? 'selected' : ''}`}
                            aria-pressed={isSelected}
                          >
                            <div className="web-booking-hotel-card-top">
                              <div className="web-booking-hotel-name-wrap">
                                <span className="web-booking-hotel-name">{hotel.hotelName}</span>
                                <div className="web-booking-hotel-badges">
                                  {hotel.hotelCategory && (
                                    <span className="web-booking-hotel-star-badge">
                                      <Star size={11} fill="currentColor" />
                                      <span>{hotel.hotelCategory}</span>
                                    </span>
                                  )}
                                  {isSelected && (
                                    <span className="web-booking-hotel-selected-badge">
                                      <Check size={11} strokeWidth={2.5} /> Seçilib
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="web-booking-hotel-price-wrap">
                                <strong className="web-booking-hotel-price">{formatPrice(hotelPrice)}</strong>
                                <span className="web-booking-hotel-unit">/ nəfər</span>
                              </div>
                            </div>

                            {(hotel.mealPlan || hotel.notes) && (
                              <div className="web-booking-hotel-meta">
                                {hotel.mealPlan && (
                                  <span className="web-booking-hotel-meal">
                                    <Utensils size={12} />
                                    <span>{hotel.mealPlan}</span>
                                  </span>
                                )}
                                {hotel.notes && (
                                  <span className="web-booking-hotel-notes">{hotel.notes}</span>
                                )}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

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
                      packages={sortedPackages.length > 0 ? sortedPackages : undefined}
                      selectedPackageId={selectedPackageId}
                      onSelectPackage={setSelectedPackageId}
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
              selectedPackage={effectiveSelectedPackage}
            />
          </aside>
        </div>
      </div>
    </div>
  );
};
