'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from '@/shared/navigation';
import {
  MapPin,
  Calendar,
  Users,
  Car,
  Hotel,
  Clock,
  CheckCircle2,
  ShieldCheck,
  Star,
  MessageCircle,
  CreditCard,
  ArrowRight,
  X,
  Loader2,
  Check,
} from 'lucide-react';
import { customTourApi } from '../../api/customTourApi';
import { chatApi } from '@/modules/chat/api/chatApi';
import { CustomTourRequest, CustomTourBid, CustomTourBooking } from '@toursales/types';
import { resolveMediaUrl } from '@toursales/ui';
import { webSocketService } from '@/shared/services/webSocketService';
import { useToast } from '@/shared/context/ToastContext';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { parseApiError } from '@/shared/api/errorHandler';
import './CustomTourBidsPage.css';

const getVehicleLabel = (vehicleType?: string): string => {
  switch (vehicleType) {
    case 'SEDAN_4':
      return 'Komfortlu Sedan (1-3 nəfər)';
    case 'MINIVAN_MERCEDES_VITO_7':
      return 'Minivan (Mercedes Vito, 7 yer)';
    case 'MINIBUS_MERCEDES_SPRINTER_18':
      return 'Minibus (Mercedes Sprinter, 18 yer)';
    case 'BUS_NEOPLAN_50':
      return 'Turist Avtobusu (Neoplan, 50 yer)';
    case 'OWN_TRANSPORT':
      return 'Öz Şəxsi Nəqliyyatı';
    default:
      return vehicleType ? vehicleType.replace(/_/g, ' ') : 'Standart Nəqliyyat';
  }
};

const getHotelPreferenceLabel = (pref?: string): string => {
  switch (pref) {
    case 'NONE':
      return 'Qonaqlamasız (1 Günlük)';
    case 'HOTEL_3_STAR':
      return '3 Ulduzlu Otel';
    case 'HOTEL_4_STAR':
      return '4 Ulduzlu Otel';
    case 'HOTEL_5_STAR':
      return '5 Ulduzlu Otel';
    case 'COTTAGES':
      return 'A-Frame Kotteclər';
    case 'BOUTIQUE':
      return 'Butik Dağ Evi';
    default:
      return pref ? pref.replace(/_/g, ' ') : 'Standart Otel';
  }
};

const getStatusLabel = (status?: string): string => {
  switch (status) {
    case 'OPEN_FOR_BIDS':
      return 'Tender Açıqdır';
    case 'BIDS_REVIEW':
      return 'Təkliflər Nəzərdən Keçirilir';
    case 'ACCEPTED':
      return 'Təklif Seçildi (Ödəniş Gözlənilir)';
    case 'PAID_CONFIRMED':
      return 'Sifariş Təsdiqləndi (Ödənildi)';
    case 'COMPLETED':
      return 'Tamamlandı';
    case 'CANCELLED':
      return 'Ləğv Edildi';
    case 'EXPIRED':
      return 'Müddəti Bitib';
    default:
      return status || '';
  }
};

const getExpiryCountdownLabel = (expiresAt?: string): string => {
  if (!expiresAt) return 'Tender aktivdir';
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return 'Tender müddəti bitib';
  }
  const totalHours = Math.floor(diffMs / (1000 * 60 * 60));
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) {
    return `Bitməsinə ${days} gün ${hours} saat qalıb`;
  }
  return `Bitməsinə ${Math.max(1, hours)} saat qalıb`;
};

export const CustomTourBidsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { addToast } = useToast();
  const { formatPrice } = useCurrency();

  const [request, setRequest] = useState<CustomTourRequest | null>(null);
  const [loading, setLoading] = useState(true);

  const [selectedItineraryBid, setSelectedItineraryBid] = useState<CustomTourBid | null>(null);
  const [checkoutBid, setCheckoutBid] = useState<CustomTourBid | null>(null);
  const [paymentType, setPaymentType] = useState<'FULL' | 'DEPOSIT_30'>('DEPOSIT_30');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');
  const [paying, setPaying] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [chatOpeningBidId, setChatOpeningBidId] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<CustomTourBooking | null>(null);

  const fetchRequest = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await customTourApi.getRequestDetails(id);
      setRequest(data);
    } catch {
      setRequest(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchRequest();
  }, [fetchRequest]);

  useEffect(() => {
    if (!id) return;

    webSocketService.connect();
    webSocketService.joinTender(id);

    const handleNewBid = (data: { requestId: string; bid: CustomTourBid }) => {
      if (data.requestId === id) {
        addToast({
          type: 'info',
          message: `Yeni qiymət təklifi daxil oldu: ${formatPrice(data.bid?.offeredPrice || 0)}`,
        });
        fetchRequest();
      }
    };

    const handleBidUpdated = (data: { requestId: string }) => {
      if (data.requestId === id) {
        fetchRequest();
      }
    };

    const unsubNewBid = webSocketService.on('tender:new_bid', handleNewBid);
    const unsubUpdated = webSocketService.on('tender:bid_updated', handleBidUpdated);

    return () => {
      unsubNewBid();
      unsubUpdated();
      webSocketService.leaveTender(id);
    };
  }, [id, fetchRequest, addToast, formatPrice]);

  const handleOpenChat = async (bid: CustomTourBid) => {
    if (!request || !bid.companyId || chatOpeningBidId === bid.id) return;
    setChatOpeningBidId(bid.id);
    try {
      const conv = await chatApi.startOrGetConversation({
        companyId: bid.companyId,
        contextType: 'CUSTOM_TOUR',
        contextCustomTourRequestId: request.id,
        contextCustomTourBidId: bid.id,
      });
      window.dispatchEvent(
        new CustomEvent('open-chat', {
          detail: {
            conversationId: conv?.id,
            companyId: bid.companyId,
            contextType: 'CUSTOM_TOUR',
            contextCustomTourRequestId: request.id,
            contextCustomTourBidId: bid.id,
          },
        })
      );
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Çat açılarkən xəta baş verdi.'),
      });
    } finally {
      setChatOpeningBidId(null);
    }
  };

  const handleCancelRequest = async () => {
    if (!request || cancelling) return;
    setCancelling(true);
    try {
      await customTourApi.cancelRequest(request.id);
      addToast({ type: 'success', message: 'Fərdi tur sorğunuz ləğv edildi.' });
      await fetchRequest();
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Sorğu ləğv edilərkən xəta baş verdi.'),
      });
    } finally {
      setCancelling(false);
    }
  };

  const formatCardNumberInput = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 16);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  };

  const formatCardExpiryInput = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 4);
    if (digits.length >= 3) {
      return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    }
    return digits;
  };

  const handleAcceptAndPay = async () => {
    if (!request || !checkoutBid || paying) return;

    const cardDigits = cardNumber.replace(/\s+/g, '');
    if (!/^\d{16}$/.test(cardDigits)) {
      addToast({ type: 'error', message: 'Zəhmət olmasa 16 rəqəmli kart nömrəsini daxil edin.' });
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry)) {
      addToast({ type: 'error', message: 'Kartın bitmə tarixini MM/YY formatında daxil edin.' });
      return;
    }
    if (!/^\d{3,4}$/.test(cardCvv.trim())) {
      addToast({ type: 'error', message: 'CVV kodunu düzgün daxil edin (3-4 rəqəm).' });
      return;
    }

    setPaying(true);
    try {
      if (request.acceptedBidId !== checkoutBid.id) {
        await customTourApi.acceptBid(request.id, checkoutBid.id);
      }

      const booking = await customTourApi.checkoutBooking(request.id, checkoutBid.id, {
        paymentType,
        cardLast4: cardDigits.slice(-4),
        paymentReference: `CARD-${Date.now()}`,
      });

      setConfirmedBooking(booking);
      setCheckoutBid(null);
      setCardNumber('');
      setCardExpiry('');
      setCardCvv('');
      addToast({ type: 'success', message: 'Fərdi tur rezervasiyanız uğurla təsdiqləndi!' });
      await fetchRequest();
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Ödəniş zamanı xəta baş verdi.'),
      });
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="custom-bids-page custom-bids-center-state">
        <Loader2 size={40} strokeWidth={1.75} className="animate-spin custom-bids-loader" />
        <p className="custom-bids-state-text">Fərdi tur məlumatları və təkliflər yüklənir...</p>
      </div>
    );
  }

  if (!request) {
    return (
      <div className="custom-bids-page custom-bids-center-state">
        <h2>Sorğu tapılmadı</h2>
        <Link to="/custom-tour" className="custom-bids-notfound-link">
          Yeni Fərdi Tur Quraşdır
        </Link>
      </div>
    );
  }

  const isConfirmed = request.status === 'PAID_CONFIRMED' || request.status === 'COMPLETED';
  const isClosed = ['PAID_CONFIRMED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].includes(request.status);
  const canCancel = request.status === 'OPEN_FOR_BIDS' || request.status === 'BIDS_REVIEW';
  const bids = request.bids || [];
  const voucherCode =
    confirmedBooking?.voucherCode || request.booking?.voucherCode || 'VOUCHER-CONFIRMED';

  return (
    <div className="custom-bids-page">
      <div className="custom-bids-header-card">
        <div className="custom-bids-top-row">
          <div>
            <span className="custom-bids-req-num">Sorğu №: {request.requestNumber}</span>
            <h1 className="custom-bids-title">{request.title}</h1>
            <div className="custom-bids-status-row">
              <span className={`custom-bids-status-badge ${isConfirmed ? 'confirmed' : ''}`}>
                {getStatusLabel(request.status)}
              </span>
              <span className="custom-bids-created-date">
                Yaradıldı: {new Date(request.createdAt).toLocaleDateString('az-AZ')}
              </span>
            </div>
          </div>

          <div className="custom-bids-top-actions">
            {!isClosed && (
              <div className="custom-countdown-badge">
                <Clock size={16} strokeWidth={1.75} />
                <span>{getExpiryCountdownLabel(request.expiresAt)}</span>
              </div>
            )}
            {canCancel && (
              <button
                type="button"
                className="custom-bids-cancel-btn"
                onClick={handleCancelRequest}
                disabled={cancelling}
              >
                {cancelling ? (
                  <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
                ) : (
                  <X size={15} strokeWidth={1.75} />
                )}
                <span>Sorğunu Ləğv Et</span>
              </button>
            )}
          </div>
        </div>

        <div className="custom-specs-grid">
          <div className="custom-spec-item">
            <div className="custom-spec-icon">
              <MapPin size={18} strokeWidth={1.75} />
            </div>
            <div>
              <div className="custom-spec-label">İstiqamət</div>
              <div className="custom-spec-val">{request.destinations.join(' & ')}</div>
            </div>
          </div>

          <div className="custom-spec-item">
            <div className="custom-spec-icon">
              <Calendar size={18} strokeWidth={1.75} />
            </div>
            <div>
              <div className="custom-spec-label">Tarixlər & Müddət</div>
              <div className="custom-spec-val">
                {request.durationDays} gün ({new Date(request.startDate).toLocaleDateString('az-AZ')})
              </div>
            </div>
          </div>

          <div className="custom-spec-item">
            <div className="custom-spec-icon">
              <Users size={18} strokeWidth={1.75} />
            </div>
            <div>
              <div className="custom-spec-label">Sərnişin Heyəti</div>
              <div className="custom-spec-val">{request.totalPassengers} nəfər</div>
            </div>
          </div>

          <div className="custom-spec-item">
            <div className="custom-spec-icon">
              <Car size={18} strokeWidth={1.75} />
            </div>
            <div>
              <div className="custom-spec-label">Nəqliyyat Növü</div>
              <div className="custom-spec-val">{getVehicleLabel(request.vehicleType)}</div>
            </div>
          </div>

          <div className="custom-spec-item">
            <div className="custom-spec-icon">
              <Hotel size={18} strokeWidth={1.75} />
            </div>
            <div>
              <div className="custom-spec-label">Qonaqlama</div>
              <div className="custom-spec-val">{getHotelPreferenceLabel(request.hotelPreference)}</div>
            </div>
          </div>
        </div>
      </div>

      {isConfirmed && (
        <div className="custom-confirmed-banner">
          <div>
            <div className="custom-confirmed-title">
              <CheckCircle2 size={22} strokeWidth={1.75} className="custom-confirmed-icon" />
              <span>Fərdi Tur Rezervasiyanız Rəsmiləşdirildi!</span>
            </div>
            <p className="custom-confirmed-desc">
              QR Vauçeriniz hazırlandı və WhatsApp vasitəsilə sizə və partnyor şirkətə göndərildi.
            </p>
          </div>
          <div className="custom-confirmed-voucher">
            <div className="custom-confirmed-voucher-label">Vauçer Kodu:</div>
            <div className="custom-confirmed-voucher-code">{voucherCode}</div>
          </div>
        </div>
      )}

      <div>
        <div className="custom-bids-section-title">
          <span>Daxil Olmuş Qiymət və Proqram Təklifləri</span>
          <span className="custom-bids-count-pill">{bids.length} Təklif</span>
        </div>
        <p className="custom-bids-section-desc">
          Təsdiqlənmiş tərəfdaş turizm şirkətləri tərəfindən göndərilmiş fərdi təkliflər. Ən uyğununu seçərək dərhal
          30% depozitlə təsdiqləyə bilərsiniz.
        </p>

        {bids.length === 0 ? (
          <div className="custom-bids-empty">
            <Clock size={40} strokeWidth={1.5} className="custom-bids-empty-icon" />
            <h3 className="custom-bids-empty-title">Tender aktivdir, təkliflər toplanır</h3>
            <p className="custom-bids-empty-desc">
              Sorğunuz lisenziyalı turizm agentliklərinə göndərildi. İlk təkliflər daxil olduqda sizə WhatsApp və
              SMS bildirişi gələcəkdir.
            </p>
          </div>
        ) : (
          <div className="custom-bids-grid">
            {bids.map((bid) => {
              const isAccepted = request.acceptedBidId === bid.id;
              const isRejected = bid.status === 'REJECTED';

              return (
                <div
                  key={bid.id}
                  className={`custom-bid-card ${isAccepted ? 'accepted' : isRejected ? 'rejected' : ''}`}
                >
                  <div>
                    <div className="custom-bid-company-row">
                      <div className="custom-bid-company-avatar">
                        {bid.company?.logoUrl ? (
                          <img
                            src={resolveMediaUrl(bid.company.logoUrl)}
                            alt={bid.company?.name || 'Tərəfdaş Agentlik'}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '12px' }}
                          />
                        ) : bid.company?.name ? (
                          bid.company.name.charAt(0).toUpperCase()
                        ) : (
                          <ShieldCheck size={20} strokeWidth={1.75} />
                        )}
                      </div>
                      <div className="custom-bid-company-meta">
                        <div className="custom-bid-company-name">
                          <span>{bid.company?.name}</span>
                          <ShieldCheck size={16} strokeWidth={1.75} className="custom-bid-verified-icon" />
                        </div>
                        <div className="custom-bid-rating-row">
                          <Star size={13} strokeWidth={1.75} className="custom-bid-rating-star" />
                          <span>{(bid.company?.rating || 4.9).toFixed(1)} / 5.0 Reytinq</span>
                        </div>
                      </div>
                    </div>

                    <div className="custom-bid-price-box">
                      <div>
                        <div className="custom-bid-price-amount">{formatPrice(bid.offeredPrice)}</div>
                        <div className="custom-bid-deposit-note">
                          İlkin 30% Depozit: {formatPrice(Math.round(bid.offeredPrice * 0.3))}
                        </div>
                      </div>
                      <div className="custom-bid-price-pax">
                        <div>Adambaşı</div>
                        <strong className="custom-bid-pax-amount">
                          {bid.pricePerPerson ? formatPrice(Math.round(bid.pricePerPerson)) : ''}
                        </strong>
                      </div>
                    </div>

                    <div className="custom-bid-features">
                      {bid.vehicleDetails && (
                        <div className="custom-bid-feature-item">
                          <Car size={16} strokeWidth={1.75} className="custom-bid-feature-icon" />
                          <span>{bid.vehicleDetails}</span>
                        </div>
                      )}
                      {bid.hotelDetails && (
                        <div className="custom-bid-feature-item">
                          <Hotel size={16} strokeWidth={1.75} className="custom-bid-feature-icon" />
                          <span>{bid.hotelDetails}</span>
                        </div>
                      )}
                    </div>

                    <div className="custom-bid-included-wrap">
                      {bid.includedServices &&
                        bid.includedServices.slice(0, 4).map((inc, i) => (
                          <span key={i} className="custom-bid-included-pill">
                            <Check size={12} strokeWidth={2} />
                            <span>{inc}</span>
                          </span>
                        ))}
                    </div>
                  </div>

                  <div className="custom-bid-actions">
                    <button
                      type="button"
                      className="custom-bid-btn-chat"
                      title="Proqrama Ətraflı Bax"
                      onClick={() => setSelectedItineraryBid(bid)}
                    >
                      Proqram
                    </button>

                    <button
                      type="button"
                      className="custom-bid-btn-chat"
                      title="Agentliklə Yazış"
                      disabled={chatOpeningBidId === bid.id}
                      onClick={() => handleOpenChat(bid)}
                    >
                      {chatOpeningBidId === bid.id ? (
                        <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                      ) : (
                        <MessageCircle size={16} strokeWidth={1.75} />
                      )}
                      <span>Agentliklə Yazış</span>
                    </button>

                    {!isClosed && (
                      <button
                        type="button"
                        className="custom-bid-btn-accept"
                        onClick={() => setCheckoutBid(bid)}
                      >
                        <span>{isAccepted ? 'Ödəniş Et' : 'Təklifi Seç'}</span>
                        <ArrowRight size={16} strokeWidth={1.75} />
                      </button>
                    )}

                    {isConfirmed && isAccepted && (
                      <div className="custom-bid-winner-tag">
                        <CheckCircle2 size={16} strokeWidth={1.75} />
                        <span>Seçilmiş Qalib Təklif</span>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {selectedItineraryBid && (
        <div
          className="custom-modal-backdrop"
          onClick={() => setSelectedItineraryBid(null)}
        >
          <div
            className="custom-modal-card custom-modal-itinerary"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="custom-modal-header">
              <h3 className="custom-modal-title">
                {selectedItineraryBid.company?.name} — Fərdi Proqram
              </h3>
              <button
                type="button"
                onClick={() => setSelectedItineraryBid(null)}
                className="custom-modal-close-btn"
                aria-label="Bağla"
              >
                <X size={20} strokeWidth={1.75} />
              </button>
            </div>

            <div className="custom-itinerary-box">
              <div className="custom-itinerary-label">GÜNBƏGÜN SƏYAHƏT PROQRAMI:</div>
              <div className="custom-itinerary-text">
                {selectedItineraryBid.itineraryProgram}
              </div>
            </div>

            {selectedItineraryBid.vendorNotes && (
              <div className="custom-vendor-notes-box">
                <div className="custom-vendor-notes-label">Agentlik Menecerinin Qeydləri:</div>
                <div className="custom-vendor-notes-text">
                  {selectedItineraryBid.vendorNotes}
                </div>
              </div>
            )}

            <div className="custom-modal-footer-end">
              <button
                type="button"
                className="custom-btn-back"
                onClick={() => setSelectedItineraryBid(null)}
              >
                Bağla
              </button>
            </div>
          </div>
        </div>
      )}

      {checkoutBid && (
        <div
          className="custom-modal-backdrop custom-modal-backdrop-top"
          onClick={() => setCheckoutBid(null)}
        >
          <div
            className="custom-modal-card custom-modal-checkout"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="custom-modal-header">
              <div>
                <h3 className="custom-modal-title">Təklifi Qəbul Et və Təsdiqlə</h3>
                <span className="custom-modal-subtitle">
                  {checkoutBid.company?.name} • Ümumi Qiymət: {formatPrice(checkoutBid.offeredPrice)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutBid(null)}
                className="custom-modal-close-btn"
                aria-label="Bağla"
              >
                <X size={20} strokeWidth={1.75} />
              </button>
            </div>

            <div className="custom-checkout-modes">
              <label className={`custom-checkout-mode-label ${paymentType === 'DEPOSIT_30' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="paymentType"
                  checked={paymentType === 'DEPOSIT_30'}
                  onChange={() => setPaymentType('DEPOSIT_30')}
                />
                <div className="custom-checkout-mode-body">
                  <div className="custom-checkout-mode-title">
                    30% İlkin Depozit ({formatPrice(Math.round(checkoutBid.offeredPrice * 0.3))})
                  </div>
                  <div className="custom-checkout-mode-desc">
                    Qalan 70% ({formatPrice(Math.round(checkoutBid.offeredPrice * 0.7))}) səfərə 5 gün qalmışadək ödənilir
                  </div>
                </div>
              </label>

              <label className={`custom-checkout-mode-label ${paymentType === 'FULL' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="paymentType"
                  checked={paymentType === 'FULL'}
                  onChange={() => setPaymentType('FULL')}
                />
                <div className="custom-checkout-mode-body">
                  <div className="custom-checkout-mode-title">100% Tam Ödəniş</div>
                  <div className="custom-checkout-mode-desc">
                    Bütün məbləğ dərhal ödənilir ({formatPrice(checkoutBid.offeredPrice)})
                  </div>
                </div>
              </label>
            </div>

            <div className="custom-checkout-card-form">
              <div className="custom-checkout-card-header">
                <CreditCard size={16} strokeWidth={1.75} />
                <span>Bank Kartı Məlumatları</span>
              </div>

              <div className="custom-checkout-card-field">
                <label className="custom-checkout-field-label" htmlFor="custom-card-number">
                  Kart Nömrəsi
                </label>
                <input
                  id="custom-card-number"
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-number"
                  placeholder="0000 0000 0000 0000"
                  maxLength={19}
                  value={cardNumber}
                  onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                  className="custom-checkout-field-input"
                />
              </div>

              <div className="custom-checkout-card-row">
                <div className="custom-checkout-card-field">
                  <label className="custom-checkout-field-label" htmlFor="custom-card-expiry">
                    MM/YY
                  </label>
                  <input
                    id="custom-card-expiry"
                    type="text"
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM/YY"
                    maxLength={5}
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatCardExpiryInput(e.target.value))}
                    className="custom-checkout-field-input"
                  />
                </div>

                <div className="custom-checkout-card-field">
                  <label className="custom-checkout-field-label" htmlFor="custom-card-cvv">
                    CVV
                  </label>
                  <input
                    id="custom-card-cvv"
                    type="password"
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    placeholder="123"
                    maxLength={4}
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="custom-checkout-field-input"
                  />
                </div>
              </div>
            </div>

            <div className="custom-modal-footer-end">
              <button
                type="button"
                className="custom-btn-back"
                onClick={() => setCheckoutBid(null)}
              >
                Ləğv et
              </button>
              <button
                type="button"
                disabled={paying}
                onClick={handleAcceptAndPay}
                className="custom-checkout-pay-btn"
              >
                {paying ? (
                  <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                ) : (
                  <>
                    <CreditCard size={16} strokeWidth={1.75} />
                    <span>
                      {paymentType === 'DEPOSIT_30'
                        ? `${formatPrice(Math.round(checkoutBid.offeredPrice * 0.3))} Ödə və Təsdiqlə`
                        : `${formatPrice(checkoutBid.offeredPrice)} Ödə və Təsdiqlə`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
