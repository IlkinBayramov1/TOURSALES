'use client';

import React, { useEffect, useState } from 'react';
import { useParams, Link } from '@/shared/navigation';
import { CheckCircle2, ArrowLeft, AlertCircle, Clock, XCircle } from 'lucide-react';
import { Spinner, Button } from '@toursales/ui';
import { Booking } from '@toursales/types';
import { bookingApi } from '../../api/bookingApi';
import { LiveQrCodeCard } from './components/LiveQrCodeCard/LiveQrCodeCard';
import { VoucherDetailsCard } from './components/VoucherDetailsCard/VoucherDetailsCard';
import { PrintVoucherButton } from './components/PrintVoucherButton/PrintVoucherButton';
import './VoucherPage.css';

export const VoucherPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [qrToken, setQrToken] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchBooking = async () => {
      if (!id) return;
      try {
        setLoading(true);
        const data = await bookingApi.getVoucherDetail(id);
        if (data?.booking) {
          setBooking(data.booking);
          setQrToken(data.qrToken || data.booking.bookingNumber || id);
          setPdfUrl(data.pdfUrl || bookingApi.getPdfVoucherUrl(id));
          if ((data as any).qrDataUrl) setQrDataUrl((data as any).qrDataUrl);
        } else {
          setError('Bilet məlumatları tapılmadı.');
        }
      } catch (err: any) {
        console.error('Bilet tapılmadı:', err);
        setError('Bilet məlumatları yüklənərkən xəta baş verdi və ya bilet mövcud deyil.');
      } finally {
        setLoading(false);
      }
    };

    fetchBooking();
  }, [id]);

  if (loading) {
    return (
      <div className="web-voucher-loading">
        <Spinner size="lg" />
        <p>Rəsmi elektron bilet hazırlanır...</p>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="web-voucher-error-wrap">
        <AlertCircle size={48} className="web-voucher-error-icon" />
        <h2>Bilet Tapılmadı</h2>
        <p>{error || 'Axtardığınız bilet qeydiyyatı mövcud deyil.'}</p>
        <Link to="/account/bookings">
          <Button variant="primary">Sifarişlərimə Qayıt</Button>
        </Link>
      </div>
    );
  }

  const bNumber = booking.bookingNumber || booking.id;
  const bookingStatus = (booking.status || 'CONFIRMED').toUpperCase();
  const isCancelled = bookingStatus === 'CANCELLED' || bookingStatus === 'EXPIRED';
  const isPending = bookingStatus === 'PENDING' || booking.paymentStatus === 'PENDING';
  const bannerVariant = isCancelled ? 'cancelled' : isPending ? 'pending' : 'confirmed';

  return (
    <div className="web-voucher-container">
      <div className="web-voucher-top-bar">
        <Link to="/account/bookings" className="web-voucher-back-link">
          <ArrowLeft size={18} />
          <span>Sifarişlərimə Qayıt</span>
        </Link>
        <PrintVoucherButton
          bookingId={booking.id}
          bookingNumber={bNumber}
          pdfUrl={pdfUrl}
          tourTitle={booking.tour?.title}
        />
      </div>

      <div className={`web-voucher-banner ${bannerVariant}`}>
        <div className="web-voucher-banner-icon">
          {isCancelled ? (
            <XCircle size={32} />
          ) : isPending ? (
            <Clock size={32} />
          ) : (
            <CheckCircle2 size={32} />
          )}
        </div>
        <div className="web-voucher-banner-content">
          <h1>
            {isCancelled
              ? 'Rezervasiya Ləğv Edilib'
              : isPending
              ? 'Ödəniş Gözlənilir'
              : 'Sifarişiniz Uğurla Təsdiqləndi!'}
          </h1>
          <p>
            {isCancelled
              ? 'Bu bilet artıq aktiv deyil. Əlavə sualınız varsa dəstək mərkəzinə müraciət edə bilərsiniz.'
              : isPending
              ? 'Rezervasiyanız qeydə alınıb. Ödəniş tamamlandıqdan sonra biletiniz aktivləşəcək.'
              : 'Tur biletiniz hazırdır. Həmçinin elektron qəbz və bilet təsdiqi e-poçt ünvanınıza göndərildi.'}
          </p>
        </div>
      </div>

      <div className="web-voucher-main-layout">
        <div className="web-voucher-left-col">
          <LiveQrCodeCard
            bookingNumber={bNumber}
            qrToken={qrToken}
            qrDataUrl={qrDataUrl}
            isCheckedIn={booking.status === 'COMPLETED' || (booking as any).isCheckedIn}
          />
        </div>

        <div className="web-voucher-right-col">
          <VoucherDetailsCard booking={booking} />
        </div>
      </div>
    </div>
  );
};
