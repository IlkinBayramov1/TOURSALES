import React, { useState, useEffect } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  AlertCircle,
  Loader2,
  Info,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { ticketApi } from '../api/ticketApi';
import { accountApi } from '../../account/api/accountApi';
// import { hotelApi } from '@/modules/hotel/api/hotelApi';
import { TicketCategory, Booking /* , HotelBooking */ } from '@toursales/types';
import { useToast } from '../../../shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import './CustomerTicketsPage.css';

export const CreateTicketPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { success, error: toastError } = useToast();

  const [category, setCategory] = useState<TicketCategory>(
    (searchParams.get('category') as TicketCategory) || 'REFUND_REQUEST'
  );
  const [subject, setSubject] = useState(searchParams.get('subject') || '');
  const [description, setDescription] = useState('');
  const [bookingId, setBookingId] = useState(searchParams.get('bookingId') || '');
  const [requestedRefund, setRequestedRefund] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // User's bookings (tours) for 1-click association
  const [userBookings, setUserBookings] = useState<Booking[]>([]);
  // const [hotelBookings, setHotelBookings] = useState<HotelBooking[]>([]);

  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const tourRes = await accountApi.getMyBookings({ limit: 50 }).catch(() => []);
        /*
        const [tourRes, hotelRes] = await Promise.all([
          accountApi.getMyBookings({ limit: 50 }).catch(() => []),
          hotelApi.getMyHotelBookings().catch(() => []),
        ]);
        */
        const list = (tourRes as any)?.data ?? (Array.isArray(tourRes) ? tourRes : []);
        if (Array.isArray(list)) {
          setUserBookings(list);
        }
        /*
        if (Array.isArray(hotelRes)) {
          setHotelBookings(hotelRes);
        }
        */
      } catch {
        // Guest or unauthenticated, ignore
      }
    };
    fetchBookings();
  }, []);

  // When a booking is selected from dropdown, calculate refund guidelines
  const handleBookingSelect = (bId: string) => {
    setBookingId(bId);
    if (!bId) return;

    const selectedTour = userBookings.find((b) => b.id === bId);
    if (selectedTour) {
      const startDate = selectedTour.tour?.startDate ? new Date(selectedTour.tour.startDate) : null;
      const totalAmt = Number(selectedTour.paidAmount ?? selectedTour.totalAmount ?? 0);

      if (category === 'REFUND_REQUEST' && totalAmt > 0) {
        if (startDate) {
          const hoursLeft = Math.max(0, (startDate.getTime() - Date.now()) / (1000 * 60 * 60));
          if (hoursLeft >= 72) {
            setRequestedRefund(totalAmt.toString());
          } else if (hoursLeft >= 24) {
            setRequestedRefund(Math.round(totalAmt * 0.7).toString());
          } else {
            setRequestedRefund(Math.round(totalAmt * 0.3).toString());
          }
        } else {
          setRequestedRefund(totalAmt.toString());
        }
      }

      if (!subject) {
        setSubject(
          `${selectedTour.tour?.title || 'Tur'} üçün ${
            category === 'REFUND_REQUEST' ? 'Geri Ödəniş Tələbi' : 'Dəstək Müraciəti'
          }`
        );
      }
      return;
    }

    /*
    const selectedHotel = hotelBookings.find((hb) => hb.id === bId);
    if (selectedHotel) {
      const checkIn = selectedHotel.checkInDate ? new Date(selectedHotel.checkInDate) : null;
      const totalAmt = Number(selectedHotel.paidAmount ?? selectedHotel.totalAmount ?? 0);

      if (category === 'REFUND_REQUEST' && totalAmt > 0) {
        if (checkIn) {
          const hoursLeft = Math.max(0, (checkIn.getTime() - Date.now()) / (1000 * 60 * 60));
          if (hoursLeft >= 72) {
            setRequestedRefund(totalAmt.toString());
          } else if (hoursLeft >= 24) {
            setRequestedRefund(Math.round(totalAmt * 0.7).toString());
          } else {
            setRequestedRefund(Math.round(totalAmt * 0.3).toString());
          }
        } else {
          setRequestedRefund(totalAmt.toString());
        }
      }

      if (!subject) {
        setSubject(
          `${selectedHotel.hotel?.name || 'Otel'} üçün ${
            category === 'REFUND_REQUEST' ? 'Geri Ödəniş Tələbi' : 'Otel Sorğusu'
          }`
        );
      }
    }
    */
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setError('Mövzu və müraciət mətni daxil edilməlidir.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const ticket = await ticketApi.createTicket({
        category,
        subject: subject.trim(),
        description: description.trim(),
        bookingId: bookingId.trim() || undefined,
        requestedRefund: requestedRefund ? Number(requestedRefund) : undefined,
      });

      success('Müraciətiniz qeydə alındı!');
      navigate(`/account/tickets/${ticket.id}`);
    } catch (err: unknown) {
      const errMsg = parseApiError(err, 'Müraciət göndərilərkən xəta baş verdi.');
      setError(errMsg);
      toastError(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccountLayout>
      <div className="web-tickets-page">
      <div className="web-ticket-details-top-nav">
        <Link to="/account/tickets" className="web-ticket-btn-secondary">
          <ArrowLeft size={16} />
          <span>Müraciətlərə Qayıt</span>
        </Link>
      </div>

      <div className="web-tickets-header" style={{ marginBottom: 20 }}>
        <div className="web-tickets-title-wrap">
          <h1>Yeni Dəstək Müraciəti Aç</h1>
          <p>Tur şirkəti və platforma moderatorları müraciətinizə ən qısa zamanda baxacaq</p>
        </div>
      </div>

      {error && (
        <div className="web-ticket-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="web-ticket-form-card">
        {/* Category */}
        <div className="web-ticket-field">
          <label>Müraciət Kateqoriyası *</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as TicketCategory)}
          >
            <option value="REFUND_REQUEST">Pulun Geri Qaytarılması (Refund)</option>
            <option value="DATE_OR_SEAT_CHANGE">Tarix və ya Oturacaq Dəyişimi</option>
            <option value="COMPLAINT">Xidmət / Bələdçi / Nəqliyyat Şikayəti</option>
            <option value="PAYMENT_ISSUE">Ödəniş və Taksit Problemi</option>
            {/* <option value="HOTEL_INQUIRY">Otel və Qonaqlama Sorğusu</option> */}
            <option value="GENERAL_SUPPORT">Ümumi Dəstək və Suallar</option>
          </select>
        </div>

        {/* Policy Callout for Refund */}
        {category === 'REFUND_REQUEST' && (
          <div className="web-ticket-policy-callout">
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
              <Info size={16} />
              <span>Rəsmi Standart Qaytarılma Siyasəti:</span>
            </div>
            <p>• Başlanğıca 72 saat və daha çox qalmış: <strong>100% tam geri qaytarılma</strong>.</p>
            <p>• Başlanğıca 24–72 saat qalmış: <strong>70% qaytarılma</strong> (30% cərimə tutulur).</p>
            <p>• Başlanğıca 24 saatdan az qalmış: <strong>30% qaytarılma</strong>.</p>
          </div>
        )}

        {/* Booking Association */}
        {userBookings.length > 0 && (
          <div className="web-ticket-field">
            <label>Mövcud Sifarişlərinizdən Seçin</label>
            <select
              value={bookingId}
              onChange={(e) => handleBookingSelect(e.target.value)}
            >
              <option value="">-- Xüsusi sifarişə aid deyil / Əl ilə daxil et --</option>
              {userBookings.map((b) => (
                <option key={b.id} value={b.id}>
                  Tur: {b.bookingNumber || b.id} — {b.tour?.title || 'Sifariş'} ({b.totalAmount} AZN)
                </option>
              ))}
              {/*
              {hotelBookings.map((hb) => (
                <option key={hb.id} value={hb.id}>
                  Otel: {hb.bookingNumber || hb.id} — {hb.hotel?.name || 'Otel'} ({hb.totalAmount} AZN)
                </option>
              ))}
              */}
            </select>
          </div>
        )}

        <div className="web-ticket-field">
          <label>Sifariş Kodu (İxtiyari)</label>
          <input
            type="text"
            placeholder="Məs: TR-492019 və ya HTR-168816"
            value={bookingId}
            onChange={(e) => setBookingId(e.target.value)}
          />
        </div>

        {category === 'REFUND_REQUEST' && (
          <div className="web-ticket-field">
            <label>Tələb Olunan Məbləğ (AZN)</label>
            <input
              type="number"
              placeholder="Məs: 110"
              value={requestedRefund}
              onChange={(e) => setRequestedRefund(e.target.value)}
            />
          </div>
        )}

        {/* Subject */}
        <div className="web-ticket-field">
          <label>Mövzu *</label>
          <input
            type="text"
            required
            placeholder="Məs: Turun ləğvi və ödənişin kartıma qaytarılması"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
        </div>

        {/* Description */}
        <div className="web-ticket-field">
          <label>Ətraflı İzah və Müraciət Mətni *</label>
          <textarea
            rows={5}
            required
            placeholder="Səbəbi, tələbinizi və ya yaranmış çətinliyi ətraflı qeyd edin..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="web-ticket-btn-primary"
          style={{ alignSelf: 'flex-start', padding: '14px 32px' }}
        >
          {submitting ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              <span>Göndərilir...</span>
            </>
          ) : (
            <>
              <Send size={18} />
              <span>Müraciəti Göndər</span>
            </>
          )}
        </button>
      </form>
      </div>
    </AccountLayout>
  );
};
