'use client';

import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from '@/shared/navigation';
import { 
  Ticket, 
  Calendar, 
  MapPin, 
  Clock, 
  Bus, 
  AlertCircle, 
  CheckCircle2, 
  XCircle,
  Star,
  Search,
  MessageSquarePlus,
  MessageCircle,
  Info,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  CreditCard,
  PlaneTakeoff
} from 'lucide-react';
import { Card, Badge, Button, Spinner, Modal, extractImageList } from '@toursales/ui';
import { Booking, HotelBooking } from '@toursales/types';
import { AccountLayout } from '../../components/AccountLayout/AccountLayout';
import { accountApi } from '../../api/accountApi';
import { hotelApi } from '@/modules/hotel/api/hotelApi';
import { tourApi } from '@/modules/tour/api/tourApi';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import { Building } from 'lucide-react';
import './BookingHistoryPage.css';

export const BookingHistoryPage: React.FC = () => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [hotelBookings, setHotelBookings] = useState<HotelBooking[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [bookingKind, setBookingKind] = useState<'ALL' | 'TOURS' | 'HOTELS'>('ALL');
  const [activeTab, setActiveTab] = useState<'ALL' | 'CONFIRMED' | 'PARTIALLY_PAID' | 'PENDING' | 'COMPLETED' | 'CANCELLED'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  
  // Cancel Modal state
  const [cancellingBooking, setCancellingBooking] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState<boolean>(false);

  // Review Modal state
  const [reviewingBooking, setReviewingBooking] = useState<Booking | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [reviewError, setReviewError] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  const { formatPrice } = useCurrency();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const extractBookingList = (raw: any): Booking[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw.data)) return raw.data;
    if (raw.data && Array.isArray(raw.data.data)) return raw.data.data;
    return [];
  };

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const [tourRes, hotelRes] = await Promise.all([
        accountApi.getMyBookings().catch(() => []),
        hotelApi.getMyHotelBookings().catch(() => []),
      ]);
      setBookings(extractBookingList(tourRes));
      setHotelBookings(Array.isArray(hotelRes) ? hotelRes : []);
    } catch {
      setBookings([]);
      setHotelBookings([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
  }, []);

  const getHoursLeft = (startDate?: string) => {
    if (!startDate) return 0;
    const diff = new Date(startDate).getTime() - Date.now();
    return Math.max(0, Math.floor(diff / (1000 * 60 * 60)));
  };

  const calculateCancellationDetails = (booking: Booking) => {
    const startDate = booking.tour?.startDate || booking.tourStartDate;
    const hours = getHoursLeft(startDate);
    let refundPercent = 0;
    if (hours >= 72) {
      refundPercent = 100;
    } else if (hours >= 24) {
      refundPercent = 70;
    } else if (hours > 0) {
      refundPercent = 30;
    } else {
      refundPercent = 0;
    }

    const paidAmount = Number(booking.paidAmount ?? booking.totalAmount ?? 0);
    const estimatedRefund = Number(((paidAmount * refundPercent) / 100).toFixed(2));
    const penaltyAmount = Number((paidAmount - estimatedRefund).toFixed(2));

    return { hours, refundPercent, estimatedRefund, penaltyAmount };
  };

  const handleConfirmCancel = async () => {
    if (!cancellingBooking) return;
    try {
      setIsSubmittingCancel(true);
      const res = await accountApi.cancelBooking(cancellingBooking.id, cancelReason);
      addToast({ 
        type: 'success', 
        message: (res as any).msg || res.message || 'Sifarişiniz uğurla ləğv edildi.' 
      });
      setCancellingBooking(null);
      setCancelReason('');
      await fetchBookings();
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Sifariş ləğv edilərkən xəta baş verdi.'),
      });
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingBooking) return;
    if (!reviewComment.trim()) {
      const msg = 'Zəhmət olmasa rəyinizi qeyd edin.';
      setReviewError(msg);
      addToast({ type: 'error', message: msg });
      return;
    }

    try {
      setIsSubmittingReview(true);
      setReviewError('');
      await tourApi.addReview(reviewingBooking.tourId, {
        rating,
        comment: reviewComment.trim()
      });
      addToast({ type: 'success', message: 'Təşəkkür edirik! Rəyiniz uğurla əlavə edildi.' });
      setReviewingBooking(null);
      setReviewComment('');
      setReviewError('');
      setRating(5);
    } catch (err: unknown) {
      const msg = parseApiError(err, 'Rəy göndərilərkən xəta baş verdi.');
      setReviewError(msg);
      addToast({
        type: 'error',
        message: msg,
      });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const safeBookings = Array.isArray(bookings) ? bookings : [];

  const filteredBookings = safeBookings.filter((b) => {
    // Status filter
    if (activeTab === 'PARTIALLY_PAID') {
      if (b.paymentStatus !== 'PARTIALLY_PAID' && b.status !== 'PARTIALLY_PAID') return false;
    } else if (activeTab !== 'ALL' && b.status !== activeTab) {
      return false;
    }
    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const title = (b.tour?.title || b.tourTitle || '').toLowerCase();
      const id = (b.id || b.bookingNumber || '').toLowerCase();
      return title.includes(q) || id.includes(q);
    }
    return true;
  });

  const safeHotelBookings = Array.isArray(hotelBookings) ? hotelBookings : [];

  const filteredHotelBookings = safeHotelBookings.filter((hb) => {
    if (activeTab === 'PARTIALLY_PAID') {
      if (hb.paymentStatus !== 'PARTIALLY_PAID' && hb.status !== 'PARTIALLY_PAID') return false;
    } else if (activeTab !== 'ALL' && hb.status !== activeTab) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const hName = (hb.hotel?.name || '').toLowerCase();
      const num = (hb.bookingNumber || hb.id || '').toLowerCase();
      return hName.includes(q) || num.includes(q);
    }
    return true;
  });

  const visibleTourBookings = bookingKind === 'HOTELS' ? [] : filteredBookings;
  const visibleHotelBookings = bookingKind === 'TOURS' ? [] : filteredHotelBookings;
  const totalVisibleCount = visibleTourBookings.length + visibleHotelBookings.length;

  const RATING_LABELS: Record<number, string> = {
    1: 'Çox pis təcrübə',
    2: 'Qənaətbəxş deyil',
    3: 'Orta səviyyə',
    4: 'Yaxşı və xoş təəssürat',
    5: 'Əla və unudulmaz!'
  };

  return (
    <AccountLayout>
      <div className="web-account-page-header">
        <div>
          <h1>Sifarişlərim və Biletlər</h1>
          <p>Aldığınız bütün tur biletləri və otel rezervasiyalarına baxın, canlı QR vauçeri açın və ya idarə edin.</p>
        </div>
      </div>

      {/* Kind Switcher: All / Tours / Hotels */}
      <div className="web-booking-kind-tabs">
        <button
          type="button"
          className={`web-booking-kind-btn ${bookingKind === 'ALL' ? 'active' : ''}`}
          onClick={() => setBookingKind('ALL')}
        >
          Hamısı ({safeBookings.length + safeHotelBookings.length})
        </button>
        <button
          type="button"
          className={`web-booking-kind-btn ${bookingKind === 'TOURS' ? 'active' : ''}`}
          onClick={() => setBookingKind('TOURS')}
        >
          Tur Biletləri ({safeBookings.length})
        </button>
        <button
          type="button"
          className={`web-booking-kind-btn ${bookingKind === 'HOTELS' ? 'active' : ''}`}
          onClick={() => setBookingKind('HOTELS')}
        >
          Otel Rezervasiyaları ({safeHotelBookings.length})
        </button>
      </div>

      {/* Search and Tabs Bar */}
          <div className="web-booking-controls-row">
            <div className="web-booking-search-wrap">
              <Search size={18} className="web-search-icon" />
              <input
                type="text"
                placeholder="Bilet № və ya Tur adı ilə axtar..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="web-booking-search-input"
              />
              {searchQuery && (
                <button 
                  type="button" 
                  className="web-search-clear-btn"
                  onClick={() => setSearchQuery('')}
                >
                  &times;
                </button>
              )}
            </div>

            <div className="web-booking-tabs">
              <button
                type="button"
                className={`web-booking-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
                onClick={() => setActiveTab('ALL')}
              >
                Hamısı ({safeBookings.length})
              </button>
              <button
                type="button"
                className={`web-booking-tab-btn ${activeTab === 'CONFIRMED' ? 'active' : ''}`}
                onClick={() => setActiveTab('CONFIRMED')}
              >
                Təsdiqlənmiş ({safeBookings.filter((b) => b.status === 'CONFIRMED').length})
              </button>
              <button
                type="button"
                className={`web-booking-tab-btn ${activeTab === 'PARTIALLY_PAID' ? 'active' : ''}`}
                onClick={() => setActiveTab('PARTIALLY_PAID')}
              >
                30% Depozit ({safeBookings.filter((b) => b.paymentStatus === 'PARTIALLY_PAID' || b.status === 'PARTIALLY_PAID').length})
              </button>
              <button
                type="button"
                className={`web-booking-tab-btn ${activeTab === 'PENDING' ? 'active' : ''}`}
                onClick={() => setActiveTab('PENDING')}
              >
                Gözləyən ({safeBookings.filter((b) => b.status === 'PENDING').length})
              </button>
              <button
                type="button"
                className={`web-booking-tab-btn ${activeTab === 'COMPLETED' ? 'active' : ''}`}
                onClick={() => setActiveTab('COMPLETED')}
              >
                Tamamlanmış ({safeBookings.filter((b) => b.status === 'COMPLETED').length})
              </button>
              <button
                type="button"
                className={`web-booking-tab-btn ${activeTab === 'CANCELLED' ? 'active' : ''}`}
                onClick={() => setActiveTab('CANCELLED')}
              >
                Ləğv Edilmiş ({safeBookings.filter((b) => b.status === 'CANCELLED').length})
              </button>
            </div>
          </div>

          {loading ? (
            <div className="web-booking-loading">
              <Spinner size="lg" />
              <p>Sifarişləriniz yüklənir...</p>
            </div>
          ) : totalVisibleCount === 0 ? (
            <Card variant="default" className="web-booking-empty-card">
              <Ticket size={48} className="web-empty-ticket-icon" />
              <h3>Bu bölmədə heç bir sifariş tapılmadı</h3>
              <p>
                {searchQuery 
                  ? `"${searchQuery}" sorğusuna uyğun heç bir rezervasiya tapılmadı.` 
                  : 'Hələ ki bu statusda rezervasiyanız mövcud deyil.'}
              </p>
              <Link to="/catalog">
                <Button variant="primary">Turları Kəşf Et</Button>
              </Link>
            </Card>
          ) : (
            <div className="web-booking-list">
              {visibleHotelBookings.map((hb) => {
                const hotelImg =
                  (Array.isArray(hb.hotelImages) && hb.hotelImages[0]) ||
                  (Array.isArray(hb.hotel?.images) && hb.hotel.images[0]) ||
                  hb.hotel?.featuredImage ||
                  'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80';
                const remaining =
                  hb.remainingAmount ??
                  hb.remainingBalance ??
                  Math.max(0, Number(hb.totalAmount || 0) - Number(hb.paidAmount || 0));

                return (
                  <Card key={`hotel-${hb.id}`} variant="default" className="web-booking-card">
                    <div className="web-booking-card-main">
                      <div className="web-booking-tour-thumb">
                        <img src={hotelImg} alt={hb.hotel?.name || 'Otel'} />
                      </div>
                      <div className="web-booking-card-info">
                        <div className="web-booking-card-top">
                          <span className="web-booking-number">№{hb.bookingNumber || hb.id}</span>
                          <Badge variant="primary" pill>
                            Otel Rezervasiyası
                          </Badge>
                          <Badge
                            variant={
                              hb.status === 'CONFIRMED'
                                ? 'success'
                                : hb.status === 'CANCELLED'
                                ? 'error'
                                : 'warning'
                            }
                            pill
                          >
                            {hb.status}
                          </Badge>
                        </div>
                        <h3 className="web-booking-tour-title">
                          <Building size={16} strokeWidth={1.75} className="web-hotel-inline-icon" />
                          {hb.hotel?.name || 'Otel Qonaqlaması'}
                          {hb.roomType?.name ? ` — ${hb.roomType.name}` : ''}
                        </h3>
                        <div className="web-booking-meta-grid">
                          <div className="web-booking-meta-item">
                            <Calendar size={14} strokeWidth={1.75} />
                            <span>
                              {new Date(hb.checkInDate).toLocaleDateString('az-AZ')} -{' '}
                              {new Date(hb.checkOutDate).toLocaleDateString('az-AZ')} ({hb.nightsCount} gecə)
                            </span>
                          </div>
                          {hb.hotel?.city && (
                            <div className="web-booking-meta-item">
                              <MapPin size={14} strokeWidth={1.75} />
                              <span>{hb.hotel.city}</span>
                            </div>
                          )}
                        </div>
                        <div className="web-booking-card-footer">
                          <div className="web-booking-price-info">
                            <strong>{formatPrice(hb.totalAmount)}</strong>
                            {remaining > 0 && (
                              <span className="web-booking-remaining-note">
                                Qalıq: {formatPrice(remaining)}
                              </span>
                            )}
                          </div>
                          <div className="web-booking-actions">
                            {(hb.companyId || (hb.hotel as any)?.companyId) && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  window.dispatchEvent(
                                    new CustomEvent('open-chat', {
                                      detail: {
                                        companyId: hb.companyId || (hb.hotel as any)?.companyId,
                                        contextType: 'BOOKING',
                                        contextBookingId: hb.id,
                                        contextHotelId: hb.hotelId,
                                      },
                                    })
                                  )
                                }
                              >
                                <MessageCircle size={14} />
                                <span>Agentliyə yaz</span>
                              </Button>
                            )}
                            <Link to={`/voucher/${hb.id}`}>
                              <Button variant="primary" size="sm">
                                QR Vauçer
                              </Button>
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}

              {visibleTourBookings.map((booking) => {
                const tour = booking.tour;
                const bookingId = booking.id || booking.bookingNumber;
                const isFutureTour = Boolean(
                  booking.tour?.startDate && new Date(booking.tour.startDate).getTime() > Date.now()
                );
                const isCancellable =
                  isFutureTour &&
                  (booking.status === 'CONFIRMED' || booking.status === 'PENDING' || booking.status === 'PARTIALLY_PAID');
                const isCompletedOrConfirmed =
                  booking.status === 'COMPLETED' ||
                  booking.status === 'CONFIRMED' ||
                  booking.status === 'PARTIALLY_PAID' ||
                  ((booking.paymentStatus === 'PAID' || booking.paymentStatus === 'PARTIALLY_PAID') &&
                    booking.status !== 'CANCELLED');
                const tourStarted = !(booking.tour?.startDate && new Date(booking.tour.startDate).getTime() > Date.now());
                const totalAmount = Number(booking.totalAmount ?? booking.totalPrice ?? 0);
                const paidAmount = Number(booking.paidAmount ?? 0);
                const isPartiallyPaid = booking.paymentStatus === 'PARTIALLY_PAID' || booking.status === 'PARTIALLY_PAID';
                const remainingBalance = Math.max(0, totalAmount - paidAmount);
                
                const FALLBACK = 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?w=300';
                const tourImg = extractImageList(booking.tour?.images, [FALLBACK])[0];

                return (
                  <Card key={booking.id} variant="default" className="web-booking-card">
                    <div className="web-booking-card-main">
                      <div className="web-booking-tour-thumb">
                        <img
                          src={tourImg}
                          alt={tour?.title || 'Tur Şəkli'}
                        />
                      </div>

                      <div className="web-booking-card-info">
                        <div className="web-booking-card-top">
                          <span className="web-booking-number">№{bookingId}</span>
                          <Badge
                            variant={
                              booking.status === 'CONFIRMED'
                                ? 'success'
                                : booking.status === 'COMPLETED'
                                ? 'neutral'
                                : isPartiallyPaid
                                ? 'warning'
                                : booking.status === 'PENDING'
                                ? 'warning'
                                : 'error'
                            }
                            pill
                          >
                            {booking.status === 'CONFIRMED'
                              ? 'Aktiv / Təsdiqlənib'
                              : booking.status === 'COMPLETED'
                              ? 'Tamamlandı'
                              : isPartiallyPaid
                              ? '30% Depozit'
                              : booking.status === 'PENDING'
                              ? 'Ödəniş Gözlənilir'
                              : 'Ləğv Edildi'}
                          </Badge>

                          {isPartiallyPaid ? (
                            <Badge variant="warning" pill>
                              Qalıq: {formatPrice(remainingBalance)}
                            </Badge>
                          ) : booking.paymentStatus === 'PAID' ? (
                            <Badge variant="success" pill>
                              Ödənilib
                            </Badge>
                          ) : null}

                          {booking.paymentType === 'INSTALLMENT' && booking.installmentMonths && (
                            <Badge variant="neutral" pill>
                              {booking.installmentMonths} Ay Taksit
                            </Badge>
                          )}

                          {booking.packageName && (
                            <Badge variant="info" pill>
                              Paket: {booking.packageName}
                            </Badge>
                          )}
                        </div>

                        <h3 className="web-booking-tour-title">
                          <Link to={`/tours/${booking.tourId}`}>
                            {tour?.title || booking.tourTitle || 'Tur'}
                          </Link>
                        </h3>

                        <div className="web-booking-meta-row">
                          <span className="web-meta-item">
                            <Calendar size={14} />
                            {tour?.startDate || booking.tourStartDate
                              ? new Date(tour?.startDate || booking.tourStartDate).toLocaleDateString('az-AZ', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : 'Tarix Təyin Edilməyib'}
                          </span>
                          <span className="web-meta-item">
                            <MapPin size={14} />
                            {tour?.type === 'FOREIGN' ? 'Xarici Tur' : 'Daxili Tur'}
                          </span>
                          <span className="web-meta-item">
                            {tour?.type === 'FOREIGN' ? <PlaneTakeoff size={14} /> : <Bus size={14} />}
                            {tour?.type === 'FOREIGN'
                              ? `${booking.seats || booking.passengers?.length || 1} sərnişin`
                              : `${booking.seats || booking.passengers?.length || 1} yer${booking.busSeatNumber ? ` (№${booking.busSeatNumber})` : ''}`}
                          </span>
                        </div>

                        {isPartiallyPaid && remainingBalance > 0 && (
                          <div className="web-deposit-warning-box">
                            <AlertCircle size={15} className="web-deposit-alert-icon" />
                            <div className="web-deposit-warning-text">
                              <span>30% depozit ödənilib. Qalıq: <strong>{formatPrice(remainingBalance)}</strong></span>
                              {booking.depositDueDate && (
                                <span className="web-deposit-due-date">
                                  (Son tarix: {new Date(booking.depositDueDate).toLocaleDateString('az-AZ', { day: 'numeric', month: 'short', year: 'numeric' })})
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="web-booking-card-actions">
                        <div className="web-booking-card-price">
                          <span className="web-price-label">Ümumi Məbləğ:</span>
                          <span className="web-price-val">{formatPrice(totalAmount)}</span>
                        </div>

                        <div className="web-action-buttons">
                          {/* Pay Remaining Balance Button */}
                          {isPartiallyPaid && remainingBalance > 0 && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => navigate(`/pay/balance/${booking.id}${booking.balanceToken ? `?token=${booking.balanceToken}` : ''}`)}
                              className="web-btn-pay-balance"
                            >
                              <CreditCard size={15} />
                              <span>Qalıq Ödə</span>
                            </Button>
                          )}

                          {/* Voucher Button */}
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => navigate(`/booking/voucher/${booking.id}`)}
                            className="web-btn-voucher"
                          >
                            <Ticket size={16} />
                            <span>Bileti Aç / QR</span>
                          </Button>

                          {/* Message Agency Button */}
                          {(booking.companyId || booking.tour?.companyId) && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                window.dispatchEvent(
                                  new CustomEvent('open-chat', {
                                    detail: {
                                      companyId: booking.companyId || booking.tour?.companyId,
                                      contextType: 'BOOKING',
                                      contextBookingId: booking.id,
                                      contextTourId: booking.tourId,
                                    },
                                  })
                                )
                              }
                            >
                              <MessageCircle size={15} />
                              <span>Agentliyə yaz</span>
                            </Button>
                          )}

                          {/* Write Review Button */}
                          {isCompletedOrConfirmed && tourStarted && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setReviewError('');
                                setReviewingBooking(booking);
                              }}
                              className="web-btn-review"
                              title="Təəssüratlarınızı bölüşün"
                            >
                              <MessageSquarePlus size={15} />
                              <span>Rəy Yaz</span>
                            </Button>
                          )}

                          {/* Dynamic Cancel Button */}
                          {isCancellable && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="web-cancel-btn"
                              onClick={() => setCancellingBooking(booking)}
                            >
                              Ləğv Et
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}

      {/* Dynamic Cancel Confirmation Modal */}
      {cancellingBooking && (() => {
        const { hours, refundPercent, estimatedRefund, penaltyAmount } = calculateCancellationDetails(cancellingBooking);
        return (
          <Modal
            isOpen={!!cancellingBooking}
            onClose={() => setCancellingBooking(null)}
            title="Rezervasiyanın Ləğv Qaydaları"
            size="md"
          >
            <div className="web-cancel-modal-content">
              <div className="web-cancel-modal-badge-row">
                <ShieldAlert size={36} className="web-cancel-modal-icon" />
              </div>

              <h4 className="web-cancel-modal-heading">
                №{cancellingBooking.id || cancellingBooking.bookingNumber} nömrəli bileti ləğv etmək istəyirsiniz?
              </h4>
              <p className="web-cancel-modal-tourname">
                {cancellingBooking.tour?.title || cancellingBooking.tourTitle}
              </p>

              {/* Dynamic Penalty Calculation Box */}
              <div className="web-cancellation-breakdown-box">
                <div className="web-breakdown-row">
                  <span className="web-bdown-label">
                    <Clock size={15} /> Tura qalan vaxt:
                  </span>
                  <span className="web-bdown-val">
                    <strong>{hours} saat</strong> ({Math.floor(hours / 24)} gün)
                  </span>
                </div>

                <div className="web-breakdown-row">
                  <span className="web-bdown-label">
                    <Info size={15} /> Geri qaytarılma faizi:
                  </span>
                  <span className={`web-bdown-percent ${refundPercent >= 70 ? 'good' : 'bad'}`}>
                    {refundPercent}%
                  </span>
                </div>

                <div className="web-breakdown-row">
                  <span className="web-bdown-label">Cərimə tutulması:</span>
                  <span className="web-bdown-penalty">
                    {100 - refundPercent}% ({penaltyAmount} AZN)
                  </span>
                </div>

                <div className="web-breakdown-row total-refund">
                  <span>Hesabınıza qaytarılacaq məbləğ:</span>
                  <strong className="web-bdown-refund-amount">{estimatedRefund} AZN</strong>
                </div>
              </div>

              <div className="web-cancel-terms-notice">
                <Info size={14} />
                <span>
                  Ləğv qaydaları: 72 saatdan çox qaldıqda 100% qaytarma, 24-72 saat arası 70%, 24 saatdan az qaldıqda 30% qaytarılır.
                </span>
              </div>

              <div className="web-cancel-reason-wrap">
                <label>Ləğvetmə səbəbiniz (məcburi deyil):</label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Məsələn: Planlarım dəyişdi, səhhətimdə problem yarandı..."
                  rows={2}
                />
              </div>

              <div className="web-modal-footer-actions">
                <Button
                  variant="secondary"
                  onClick={() => setCancellingBooking(null)}
                >
                  İmtina Et
                </Button>
                <Button
                  variant="danger"
                  onClick={handleConfirmCancel}
                  isLoading={isSubmittingCancel}
                >
                  Təsdiq Et və Ləğv Et
                </Button>
              </div>
            </div>
          </Modal>
        );
      })()}

      {/* Review Modal */}
      {reviewingBooking && (
        <Modal
          isOpen={!!reviewingBooking}
          onClose={() => setReviewingBooking(null)}
          title="Təcrübənizi Qiymətləndirin"
          size="md"
        >
          <form onSubmit={handleSubmitReview} className="web-review-modal-form">
            <div className="web-review-header">
              <Sparkles size={24} className="web-review-sparkle-icon" />
              <h4>{reviewingBooking.tour?.title || reviewingBooking.tourTitle}</h4>
              <p>Tur haqqında fikirləriniz digər səyahətçilər üçün olduqca dəyərlidir.</p>
            </div>

            {/* Interactive 5-Star Rating Selector */}
            <div className="web-star-rating-selector">
              <div className="web-stars-row">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const isFilled = (hoverRating || rating) >= starVal;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      className={`web-star-btn ${isFilled ? 'filled' : ''}`}
                      onMouseEnter={() => setHoverRating(starVal)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => setRating(starVal)}
                    >
                      <Star size={32} />
                    </button>
                  );
                })}
              </div>
              <span className="web-rating-label">
                {RATING_LABELS[hoverRating || rating]}
              </span>
            </div>

            <div className="web-review-comment-wrap">
              <label>Sizin rəyiniz və tövsiyələriniz:</label>
              <textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Bələdçi, nəqliyyat, otel və proqram haqqında təcrübənizi ətraflı qeyd edin..."
                rows={4}
                required
              />
            </div>

            {reviewError && (
              <div
                style={{
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  fontSize: '0.875rem',
                }}
              >
                {reviewError}
              </div>
            )}

            <div className="web-modal-footer-actions">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setReviewingBooking(null)}
              >
                Bağla
              </Button>
              <Button
                variant="primary"
                type="submit"
                isLoading={isSubmittingReview}
              >
                Rəyi Dərc Et
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </AccountLayout>
  );
};
