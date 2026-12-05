import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  Star,
  MapPin,
  Calendar,
  Users,
  CheckCircle2,
  Coffee,
  ArrowRight,
  Building,
  Loader2,
  ChevronRight,
  MessageCircle,
  Sparkles,
  Tag,
} from 'lucide-react';
import { hotelApi } from '../../api/hotelApi';
import { Hotel, RoomType } from '@toursales/types';
import { useCurrency } from '../../../../shared/context/CurrencyContext';
import { parseApiError } from '../../../../shared/api/errorHandler';
import { RoomAvailabilityCalendarModal } from '../../components/RoomAvailabilityCalendarModal/RoomAvailabilityCalendarModal';
import './HotelDetailsPage.css';

const formatDate = (date: Date): string => {
  return date.toISOString().split('T')[0];
};

const getMealPlanLabel = (plan?: string): string => {
  switch (plan) {
    case 'BB':
      return 'Səhər yeməyi daxildir (BB)';
    case 'HB':
      return 'Yarım pansion: Səhər və Axşam (HB)';
    case 'FB':
      return 'Tam pansion: 3 dəfə qidalanma (FB)';
    case 'ALL_INCLUSIVE':
      return 'Hər şey daxildir (All Inclusive)';
    case 'RO':
    default:
      return 'Yalnız otaq (Qidalanma daxil deyil)';
  }
};

const getHotelCategoryLabel = (category?: string): string => {
  switch (category) {
    case 'HOTEL_5_STAR':
      return '5 Ulduzlu Otel';
    case 'HOTEL_4_STAR':
      return '4 Ulduzlu Otel';
    case 'HOTEL_3_STAR':
      return '3 Ulduzlu Otel';
    case 'HOTEL_2_STAR':
      return '2 Ulduzlu Otel';
    case 'HOTEL_1_STAR':
      return '1 Ulduzlu Otel';
    case 'LUXURY':
      return 'Lüks və Premium Otel';
    case 'RESORT':
      return 'Kurort və İstirahət Mərkəzi';
    case 'BOUTIQUE':
      return 'Butik Otel';
    case 'COTTAGE_VILLA':
      return 'Kottec / Villa';
    case 'SPA':
      return 'Sağlamlıq və SPA';
    case 'BUSINESS':
      return 'Biznes Otel';
    case 'BUDGET':
      return 'Büdcəli / Ailəvi Otel';
    case 'HOSTEL':
      return 'Hostel';
    default:
      return category ? category.replace(/_/g, ' ') : 'Otel';
  }
};

const getBedTypeLabel = (bedType?: string): string => {
  switch (bedType) {
    case 'SINGLE':
      return 'Tək nəfərlik';
    case 'DOUBLE':
      return 'İki nəfərlik';
    case 'TWIN':
      return 'İki ayrı çarpayı';
    case 'QUEEN':
      return 'Queen çarpayı';
    case 'KING':
      return 'King çarpayı';
    case 'SOFA_BED':
      return 'Divan-çarpayı';
    default:
      return bedType ? bedType.replace(/_/g, ' ') : 'Standart';
  }
};

export const HotelDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const fromTour = searchParams.get('fromTour');
  const linkedTourBookingId = searchParams.get('linkedTourBookingId');
  const hasTourPackageDiscount = Boolean(fromTour || linkedTourBookingId);
  const { formatPrice } = useCurrency();

  const [hotel, setHotel] = useState<Hotel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [calendarModalState, setCalendarModalState] = useState<{
    isOpen: boolean;
    roomId: string;
    roomName: string;
    basePrice: number;
  } | null>(null);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const afterThreeDays = new Date();
  afterThreeDays.setDate(afterThreeDays.getDate() + 3);

  const [checkInDate, setCheckInDate] = useState<string>(
    searchParams.get('checkIn') || formatDate(tomorrow)
  );
  const [checkOutDate, setCheckOutDate] = useState<string>(
    searchParams.get('checkOut') || formatDate(afterThreeDays)
  );

  const calculateNights = (inDate: string, outDate: string) => {
    const d1 = new Date(inDate);
    const d2 = new Date(outDate);
    const diff = Math.ceil((d2.getTime() - d1.getTime()) / (1000 * 3600 * 24));
    return diff > 0 ? diff : 1;
  };

  const nights = calculateNights(checkInDate, checkOutDate);

  const handleCheckInChange = (value: string) => {
    setCheckInDate(value);
    if (value && checkOutDate && new Date(checkOutDate) <= new Date(value)) {
      const nextDay = new Date(value);
      nextDay.setDate(nextDay.getDate() + 1);
      setCheckOutDate(formatDate(nextDay));
    }
  };

  const loadHotel = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await hotelApi.getHotelDetails(id, {
        checkIn: checkInDate,
        checkOut: checkOutDate,
      });
      setHotel(data);
    } catch (err: any) {
      setError(
        err?.response?.data?.msg ||
          parseApiError(err, 'Otel məlumatları yüklənərkən xəta baş verdi.')
      );
    } finally {
      setLoading(false);
    }
  }, [id, checkInDate, checkOutDate]);

  useEffect(() => {
    loadHotel();
  }, [loadHotel]);

  if (loading) {
    return (
      <div className="web-hotel-details-page web-hotel-details-loading">
        <Loader2 size={40} strokeWidth={1.75} className="animate-spin web-hotel-loader-icon" />
      </div>
    );
  }

  if (error || !hotel) {
    return (
      <div className="web-hotel-details-page">
        <div className="web-catalog-error-state">
          <p>{error || 'Otel tapılmadı.'}</p>
          <div className="web-hotel-error-action">
            <Link to="/hotels" className="web-room-book-btn">
              Otellər Kataloquna Qayıt
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rooms: RoomType[] = hotel.rooms || hotel.roomTypes || [];

  const galleryImages =
    hotel.images && hotel.images.length > 0
      ? hotel.images
      : [
          'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=600&q=80',
          'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=600&q=80',
          'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=600&q=80',
        ];

  return (
    <div className="web-hotel-details-page">
      {/* Breadcrumbs */}
      <nav className="web-hotel-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/" className="web-hotel-breadcrumb-link">Ana Səhifə</Link>
        <ChevronRight size={14} strokeWidth={1.75} />
        <Link to="/hotels" className="web-hotel-breadcrumb-link">Otellər</Link>
        <ChevronRight size={14} strokeWidth={1.75} />
        <span className="web-hotel-breadcrumb-current">{hotel.name}</span>
      </nav>

      {/* Header Info */}
      <div className="web-hotel-header-wrap">
        <div className="web-hotel-header-meta">
          <div className="web-hotel-stars-row" aria-label={`${hotel.starRating || 5} ulduz`}>
            {Array.from({ length: hotel.starRating || 5 }).map((_, i) => (
              <Star key={i} size={16} strokeWidth={1.75} className="web-hotel-star-icon" />
            ))}
          </div>
          <span className="web-hotel-badge-category">
            {getHotelCategoryLabel(hotel.category)}
          </span>
          {hotel.allowDeposit && (
            <span className="web-hotel-badge-deposit">30% İlkin Ödənişlə</span>
          )}
          {hotel.allowInstallments && (
            <span className="web-hotel-badge-installment">Birkart / Tamkart Taksit</span>
          )}
        </div>

        <h1 className="web-hotel-details-title">{hotel.name}</h1>
        <div className="web-hotel-details-address">
          <MapPin size={16} strokeWidth={1.75} className="web-hotel-address-icon" />
          <span>{hotel.address || `${hotel.city}, ${hotel.region || 'Azərbaycan'}`}</span>
        </div>

        {hasTourPackageDiscount && (
          <div className="web-hotel-cross-sell-banner">
            <Sparkles size={18} strokeWidth={1.75} className="sparkle-icon" />
            <div className="banner-text">
              <strong>Turla Birlikdə Səyahət Paketi:</strong>
              <span>
                Bu oteli turla eyni zamanda seçdiyiniz üçün bütün otaqlara 10% paket endirimi tətbiq olunur.
              </span>
            </div>
            <span className="banner-tag">-10% Paket Endirimi</span>
          </div>
        )}
      </div>

      {/* Gallery Grid */}
      <div className="web-hotel-gallery-grid">
        <div className="web-hotel-gallery-main">
          <img src={galleryImages[0]} alt={hotel.name} className="web-hotel-gallery-img" />
        </div>
        {galleryImages.slice(1, 5).map((img, idx) => (
          <div key={idx} className="web-hotel-gallery-item">
            <img src={img} alt={`${hotel.name} - ${idx + 1}`} className="web-hotel-gallery-img" />
          </div>
        ))}
      </div>

      {/* 2-Column Content Layout */}
      <div className="web-hotel-content-layout">
        {/* Left Column: Dates Bar & Room List */}
        <div>
          <div className="web-hotel-date-filter-box">
            <div className="web-hotel-dates-inputs">
              <div className="web-hotel-date-field">
                <label htmlFor="hotel-detail-checkin">Giriş Tarixi</label>
                <input
                  id="hotel-detail-checkin"
                  type="date"
                  value={checkInDate}
                  onChange={(e) => handleCheckInChange(e.target.value)}
                />
              </div>

              <div className="web-hotel-date-field">
                <label htmlFor="hotel-detail-checkout">Çıxış Tarixi</label>
                <input
                  id="hotel-detail-checkout"
                  type="date"
                  value={checkOutDate}
                  min={checkInDate}
                  onChange={(e) => setCheckOutDate(e.target.value)}
                />
              </div>
            </div>

            <div className="web-hotel-nights-badge">
              <Calendar size={14} strokeWidth={1.75} />
              <span>{nights} Gecə Qonaqlama</span>
            </div>
          </div>

          {/* Room Types List */}
          <div className="web-hotel-rooms-section">
            <h2 className="web-hotel-section-title">
              <Building size={22} strokeWidth={1.75} className="web-hotel-section-icon" />
              <span>Mövcud Otaq Seçimləri</span>
            </h2>

            {rooms.length > 0 ? (
              <div className="web-hotel-rooms-list">
                {rooms.map((room: RoomType) => {
                  const baseNightly = Number(
                    room.currentPrice ??
                      (room as any).calculatedNightlyRate ??
                      room.basePrice ??
                      0
                  );
                  const displayNightly = hasTourPackageDiscount
                    ? Math.round(baseNightly * 0.9)
                    : Math.round(baseNightly);
                  const displayTotal = displayNightly * nights;
                  const isSurged =
                    Boolean(room.isSurge || baseNightly > Number(room.basePrice || 0)) &&
                    !hasTourPackageDiscount;
                  const isDiscounted =
                    Boolean(room.isDiscount || baseNightly < Number(room.basePrice || 0)) ||
                    hasTourPackageDiscount;

                  const roomPhoto =
                    room.images && room.images.length > 0
                      ? room.images[0]
                      : galleryImages[1] || galleryImages[0];

                  const checkoutQuery = new URLSearchParams({
                    hotelId: hotel.id,
                    checkIn: checkInDate,
                    checkOut: checkOutDate,
                    nights: String(nights),
                    roomName: room.name,
                    hotelName: hotel.name,
                    price: String(baseNightly),
                  });
                  if (fromTour) checkoutQuery.set('fromTour', fromTour);
                  if (linkedTourBookingId) {
                    checkoutQuery.set('linkedTourBookingId', linkedTourBookingId);
                  }

                  return (
                    <div key={room.id} className="web-room-card">
                      <div className="web-room-photo-wrap">
                        <img src={roomPhoto} alt={room.name} className="web-room-photo" />
                      </div>

                      <div className="web-room-info">
                        <h3 className="web-room-title">{room.name}</h3>

                        <div className="web-room-meta-tags">
                          <span className="web-room-tag">
                            <Users size={13} strokeWidth={1.75} />
                            {room.capacityAdults} Böyük
                            {room.capacityChildren > 0 ? ` + ${room.capacityChildren} Uşaq` : ''}
                          </span>
                          <span className="web-room-tag">
                            {getBedTypeLabel(room.bedType)}
                          </span>
                          <span className="web-room-tag web-room-tag-meal">
                            <Coffee size={13} strokeWidth={1.75} />
                            {getMealPlanLabel(room.mealPlan)}
                          </span>
                        </div>

                        {room.description && (
                          <p className="web-room-desc">{room.description}</p>
                        )}

                        {room.amenities && room.amenities.length > 0 && (
                          <div className="web-room-amenities-inline">
                            {room.amenities.slice(0, 4).map((am: string, i: number) => (
                              <span key={i} className="web-room-amenity-dot">
                                {am}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="web-room-pricing-actions">
                        {isSurged && (
                          <span className="web-room-yield-tag">Yüksək Tələbat</span>
                        )}
                        {isDiscounted && (
                          <span className="web-room-yield-tag web-room-yield-discount">
                            <Tag size={12} strokeWidth={1.75} />
                            <span>
                              {hasTourPackageDiscount
                                ? '10% Paket Endirimi'
                                : 'Son Dəqiqə Fürsəti'}
                            </span>
                          </span>
                        )}

                        <div className="web-room-price-total">
                          {formatPrice(displayTotal)}
                        </div>
                        <div className="web-room-price-nightly">
                          {formatPrice(displayNightly)} / gecə ({nights} gecə)
                        </div>

                        {hotel.allowDeposit && (
                          <span className="web-room-deposit-note">
                            İndi sadəcə {formatPrice(Math.round(displayTotal * 0.3))} ödə
                          </span>
                        )}

                        <button
                          type="button"
                          className="web-room-matrix-btn"
                          onClick={() =>
                            setCalendarModalState({
                              isOpen: true,
                              roomId: room.id,
                              roomName: room.name,
                              basePrice: Number(room.basePrice),
                            })
                          }
                        >
                          <Calendar size={13} strokeWidth={1.75} />
                          <span>30 Günlük Qiymət Təqvimi</span>
                        </button>

                        <Link
                          to={`/hotels/checkout/${room.id}?${checkoutQuery.toString()}`}
                          className="web-room-book-btn"
                        >
                          <span>Rezerv Et</span>
                          <ArrowRight size={16} strokeWidth={1.75} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="web-hotel-empty-state">
                <p className="web-hotel-empty-desc">
                  Bu otel üçün hazırda aktiv otaq növü tapılmadı.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Hotel Details & Policies */}
        <aside className="web-hotel-sidebar-card">
          <div className="web-hotel-sidebar-box">
            <h3 className="web-hotel-detail-sidebar-title">Otel Təminatları</h3>
            <div className="web-hotel-amenities-cloud">
              {hotel.amenities && hotel.amenities.length > 0 ? (
                hotel.amenities.map((am, i) => (
                  <span key={i} className="web-hotel-amenity-pill">
                    {am}
                  </span>
                ))
              ) : (
                <span className="web-hotel-amenity-pill">Standart Otel Xidmətləri</span>
              )}
            </div>
          </div>

          <div className="web-hotel-sidebar-box">
            <h3 className="web-hotel-detail-sidebar-title">Gəliş və Çıxış Qaydaları</h3>
            <div className="web-hotel-policy-item">
              <span>Qeydiyyat (Check-in):</span>
              <strong>{hotel.checkInTime || '14:00'} - dan</strong>
            </div>
            <div className="web-hotel-policy-item">
              <span>Çıxış (Check-out):</span>
              <strong>{hotel.checkOutTime || '12:00'} - dək</strong>
            </div>
          </div>

          <div className="web-hotel-sidebar-box">
            <h3 className="web-hotel-detail-sidebar-title">Ödəniş Üstünlükləri</h3>
            <div className="web-hotel-perks-list">
              <div className="web-hotel-perk-row">
                <CheckCircle2 size={16} strokeWidth={1.75} className="web-hotel-perk-icon" />
                <span>30% İlkin depozitlə bronlaşdırma</span>
              </div>
              <div className="web-hotel-perk-row">
                <CheckCircle2 size={16} strokeWidth={1.75} className="web-hotel-perk-icon" />
                <span>Birkart və Tamkart ilə 12 ayadək faizsiz taksit</span>
              </div>
              <div className="web-hotel-perk-row">
                <CheckCircle2 size={16} strokeWidth={1.75} className="web-hotel-perk-icon" />
                <span>Ani WhatsApp Vauçeri və QR bilet</span>
              </div>
            </div>
          </div>

          <div className="web-hotel-sidebar-box web-hotel-chat-box">
            <h3 className="web-hotel-detail-sidebar-title web-hotel-chat-title">
              <MessageCircle size={18} strokeWidth={1.75} />
              <span>Otel Operatoru ilə Canlı Çat</span>
            </h3>
            <p className="web-hotel-chat-desc">
              Otaq şərtləri, transfer və ya xüsusi istəklərinizlə bağlı dərhal canlı operatora yazın.
            </p>
            <button
              type="button"
              className="web-room-book-btn web-hotel-chat-btn"
              onClick={() => {
                window.dispatchEvent(
                  new CustomEvent('open-chat', {
                    detail: {
                      companyId: hotel.companyId,
                      contextType: 'HOTEL',
                      contextHotelId: hotel.id,
                    },
                  })
                );
              }}
            >
              <MessageCircle size={16} strokeWidth={1.75} />
              <span>Onlayn Çat Başlat</span>
            </button>
          </div>
        </aside>
      </div>

      {/* 30-Day Room Availability & Dynamic Price Calendar Matrix Modal */}
      {calendarModalState && (
        <RoomAvailabilityCalendarModal
          isOpen={calendarModalState.isOpen}
          onClose={() => setCalendarModalState(null)}
          hotelId={hotel.id}
          roomId={calendarModalState.roomId}
          roomName={calendarModalState.roomName}
          hotelName={hotel.name}
          basePrice={calendarModalState.basePrice}
          initialCheckIn={checkInDate}
          initialCheckOut={checkOutDate}
          onSelectDates={(newIn, newOut) => {
            setCheckInDate(newIn);
            setCheckOutDate(newOut);
          }}
        />
      )}
    </div>
  );
};
