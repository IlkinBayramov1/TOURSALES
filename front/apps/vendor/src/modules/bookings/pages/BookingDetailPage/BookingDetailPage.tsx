import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { 
  ArrowLeft, 
  Ticket, 
  Calendar, 
  MapPin, 
  CreditCard, 
  CheckCircle2, 
  Printer, 
  Bus, 
  User,
  AlertTriangle,
  XCircle,
  Clock,
  ShieldCheck,
  QrCode,
  Send
} from 'lucide-react';
import { Card, Badge, Button, Spinner, Modal } from '@toursales/ui';
import { Booking } from '@toursales/types';

import { vendorBookingApi } from '../../api/vendorBookingApi';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import './BookingDetailPage.css';

export const BookingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useVendorToast();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderSuccess, setReminderSuccess] = useState(false);

  const fetchDetail = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const res = await vendorBookingApi.getBookingById(id);
      setBooking(res.data);
    } catch (err) {
      console.error('Bilet tapılmadı:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDetail();
  }, [id]);

  const handlePrint = () => {
    window.print();
  };

  const handleConfirmCancel = async () => {
    if (!booking) return;
    try {
      setCancelling(true);
      const res = await vendorBookingApi.cancelBooking(booking.id);
      setCancelMsg((res as any).msg || res.message || 'Rezervasiya uğurla ləğv edildi.');
      setTimeout(() => {
        setCancelModalOpen(false);
        fetchDetail();
      }, 1500);
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Ləğv edilərkən xəta baş verdi.');
    } finally {
      setCancelling(false);
    }
  };

  const handleTogglePassengerCheckIn = async (seatNumber: number) => {
    if (!booking) return;
    try {
      await vendorBookingApi.toggleCheckIn(booking.id, seatNumber);
      fetchDetail();
    } catch (err) {
      console.error('Minik statusu dəyişdirilərkən xəta:', err);
    }
  };

  const handleSendBalanceReminder = async () => {
    if (!booking) return;
    try {
      setSendingReminder(true);
      await vendorBookingApi.sendBalanceReminderWhatsApp(booking.id);
      setReminderSuccess(true);
      toast.success('Qalıq ödəniş bildirişi göndərildi.');
      setTimeout(() => setReminderSuccess(false), 3500);
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Qalıq bildirişi göndərilə bilmədi.');
    } finally {
      setSendingReminder(false);
    }
  };

  const getPaymentStatusInfo = (status?: string) => {
    switch (status) {
      case 'PAID':
        return { label: 'Ödənilib', className: 'text-success' };
      case 'PARTIALLY_PAID':
        return { label: 'Qismən Ödənilib', className: 'text-warning' };
      case 'PENDING':
        return { label: 'Gözləmədə', className: 'text-warning' };
      case 'FAILED':
        return { label: 'Uğursuz', className: 'text-danger' };
      case 'REFUNDED':
        return { label: 'Geri qaytarılıb', className: 'text-secondary' };
      default:
        return { label: status || '—', className: 'text-warning' };
    }
  };

  const getPaymentTypeLabel = (b: Booking) => {
    if (b.paymentType === 'DEPOSIT') return 'Depozit (30%)';
    if (b.paymentType === 'INSTALLMENT') {
      return `Taksit${b.installmentMonths ? ` (${b.installmentMonths} ay)` : ''}`;
    }
    if (b.paymentType === 'BALANCE') return 'Qalıq Ödənişi';
    return '100% Tam Ödəniş';
  };

  // Calculate refund policy preview
  const getRefundPreview = () => {
    if (!booking?.tourStartDate) return null;
    const now = new Date();
    const start = new Date(booking.tourStartDate);
    const diffHours = (start.getTime() - now.getTime()) / (1000 * 60 * 60);

    if (diffHours < 0) {
      return { percent: 0, text: 'Tur artıq başlayıb. Geri qaytarılma məbləği: 0 AZN (0%)' };
    } else if (diffHours < 24) {
      return { percent: 0, text: 'Tura 24 saatdan az qalıb. Qaydalara əsasən geri ödəmə: 0 AZN (0%)' };
    } else if (diffHours < 72) {
      const refund = ((booking.totalAmount || 0) * 0.5).toFixed(2);
      return { percent: 50, text: `Tura 72 saatdan az qalıb. 50% cərimə tətbiq olunur. Geri ödəmə: ${refund} AZN` };
    } else {
      return { percent: 100, text: `Tura 72 saatdan çox var. 100% tam geri qaytarılma: ${booking.totalAmount} AZN` };
    }
  };

  const refundPreview = getRefundPreview();

  const totalAmount = booking ? Number(booking.totalAmount || booking.totalPrice || 0) : 0;
  const paidAmount = booking ? Number(booking.paidAmount || 0) : 0;
  const remainingAmount = booking
    ? Number(
        booking.remainingAmount !== undefined && booking.remainingAmount !== null
          ? booking.remainingAmount
          : Math.max(0, totalAmount - paidAmount)
      )
    : 0;
  const paymentStatusInfo = getPaymentStatusInfo(booking?.paymentStatus);
  const transactions: any[] = Array.isArray((booking as any)?.transactions)
    ? (booking as any).transactions
    : [];

  return (
    <div className="vendor-booking-detail-page">
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Rezervasiya Təfərrüatları</h1>
          <p className="vendor-page-subtitle">{booking ? `Bilet №${booking.bookingNumber}` : 'Bilet məlumatları'}</p>
        </div>
      </div>

      <div className="vendor-page-content">
        <div className="vendor-detail-top-bar no-print">
          <Link to="/bookings" className="vendor-back-link">
            <ArrowLeft size={16} />
            <span>Sifarişlərə Qayıt</span>
          </Link>
          <div className="vendor-detail-actions">
            {booking && booking.status === 'CONFIRMED' && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => setCancelModalOpen(true)}
              >
                <XCircle size={15} />
                <span>Rezervasiyanı Ləğv Et</span>
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer size={15} />
              <span>Çap Et</span>
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="vendor-detail-loading">
            <Spinner size="lg" />
            <p>Məlumatlar hazırlanır...</p>
          </div>
        ) : !booking ? (
          <div className="vendor-detail-error">Bilet tapılmadı.</div>
        ) : (
          <div className="vendor-detail-grid">
            {/* Left: General & Tour Info */}
            <div className="vendor-detail-left-col">
              <Card variant="default" className="vendor-detail-card">
                <div className="vendor-detail-header-row">
                  <div>
                    <span className="vendor-detail-booking-num">
                      №{booking.bookingNumber}
                    </span>
                    <h2>{booking.tourTitle || 'Tur'}</h2>
                  </div>
                  <div className="vendor-badge-group">
                    <Badge
                      variant={
                        booking.status === 'CONFIRMED'
                          ? 'success'
                          : booking.status === 'CANCELLED'
                          ? 'error'
                          : 'warning'
                      }
                      pill
                    >
                      {booking.status === 'CONFIRMED'
                        ? 'Təsdiqlənib'
                        : booking.status === 'CANCELLED'
                        ? 'Ləğv Edilib'
                        : booking.status}
                    </Badge>

                    <Badge
                      variant={booking.isCheckedIn ? 'success' : 'neutral'}
                      pill
                    >
                      {booking.isCheckedIn ? 'Minikdən Keçib' : 'Minik Gözləyir'}
                    </Badge>
                  </div>
                </div>

                <div className="vendor-detail-info-grid">
                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Sifariş Tarixi:</span>
                    <strong>
                      {new Date(booking.createdAt).toLocaleDateString('az-AZ', {
                        day: '2-digit',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Tur Başlanğıcı:</span>
                    <strong>
                      {booking.tourStartDate
                        ? new Date(booking.tourStartDate).toLocaleDateString('az-AZ', {
                            day: '2-digit',
                            month: 'long',
                            year: 'numeric',
                          })
                        : '—'}
                    </strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Ödəniş Metodu:</span>
                    <strong>{booking.paymentMethod || 'Onlayn Kart'}</strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Ödəniş Növü:</span>
                    <strong>{getPaymentTypeLabel(booking)}</strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Ödəniş Statusu:</span>
                    <strong className={paymentStatusInfo.className}>
                      {paymentStatusInfo.label}
                    </strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Ümumi Məbləğ:</span>
                    <strong className="vendor-detail-total-price">
                      {totalAmount} {booking.currency || 'AZN'}
                    </strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Ödənilmiş Məbləğ:</span>
                    <strong className="text-success">
                      {paidAmount} {booking.currency || 'AZN'}
                    </strong>
                  </div>

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Qalıq Məbləğ:</span>
                    <strong className={remainingAmount > 0 ? 'text-warning' : 'text-success'}>
                      {remainingAmount} {booking.currency || 'AZN'}
                    </strong>
                  </div>

                  {booking.depositDueDate && (
                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Son Ödəniş Tarixi:</span>
                      <strong>
                        {new Date(booking.depositDueDate).toLocaleDateString('az-AZ', {
                          day: '2-digit',
                          month: 'long',
                          year: 'numeric',
                        })}
                      </strong>
                    </div>
                  )}

                  <div className="vendor-info-box">
                    <span className="vendor-info-label">Minik Vaxtı:</span>
                    <strong>
                      {booking.checkedInAt
                        ? new Date(booking.checkedInAt).toLocaleString('az-AZ')
                        : 'Gözləmədə'}
                    </strong>
                  </div>
                </div>

                {remainingAmount > 0 && (
                  <div className="vendor-detail-balance-reminder no-print">
                    <div className="vendor-detail-balance-text">
                      <AlertTriangle size={16} />
                      <span>
                        Müştərinin <strong>{remainingAmount} {booking.currency || 'AZN'}</strong> qalıq borcu var.
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSendBalanceReminder}
                      isLoading={sendingReminder}
                      className="vendor-whatsapp-reminder-btn"
                    >
                      <Send size={14} />
                      <span>{reminderSuccess ? 'Göndərildi!' : 'WhatsApp Qalıq Bildirişi'}</span>
                    </Button>
                  </div>
                )}

                {transactions.length > 0 && (
                  <div className="vendor-detail-transactions">
                    <h4 className="vendor-detail-sub-title">
                      <CreditCard size={15} />
                      <span>Ödəniş Tarixçəsi ({transactions.length})</span>
                    </h4>
                    <div className="vendor-transactions-list">
                      {transactions.map((tx: any, idx: number) => {
                        const txStatus = getPaymentStatusInfo(tx.status);
                        return (
                          <div key={tx.id || idx} className="vendor-transaction-row">
                            <div className="vendor-tx-left">
                              <strong>
                                {tx.amount} {tx.currency || booking.currency || 'AZN'}
                              </strong>
                              <span className="vendor-tx-meta">
                                {tx.paymentType || tx.type || tx.paymentMethod || 'Ödəniş'}
                                {tx.createdAt && ` · ${new Date(tx.createdAt).toLocaleString('az-AZ')}`}
                              </span>
                            </div>
                            <span className={`vendor-tx-status ${txStatus.className}`}>
                              {txStatus.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </Card>

              {/* Passengers list table */}
              <Card variant="default" className="vendor-detail-card">
                <h3 className="vendor-detail-section-title">
                  <User size={18} />
                  <span>Sərnişinlər ({booking.passengers?.length || 1})</span>
                </h3>

                <div className="vendor-passengers-table-wrap">
                  <table className="vendor-passengers-table">
                    <thead>
                      <tr>
                        <th>Yer №</th>
                        <th>Ad, Soyad</th>
                        <th>Əlaqə</th>
                        <th>FİN Kod</th>
                        <th>Minik</th>
                        <th className="no-print">Nəzarət</th>
                      </tr>
                    </thead>
                    <tbody>
                      {booking.passengers?.map((p: any, idx: number) => (
                        <tr key={idx}>
                          <td>
                            <span className="vendor-roster-seat">№{p.seatNumber}</span>
                          </td>
                          <td><strong>{p.fullName}</strong></td>
                          <td>{p.phone}</td>
                          <td>
                            <span className="vendor-roster-fin">{p.finCode || '—'}</span>
                          </td>
                          <td>
                            <Badge
                              variant={p.isCheckedIn ? 'success' : 'neutral'}
                              pill
                            >
                              {p.isCheckedIn ? 'Mindirildi' : 'Gözləyir'}
                            </Badge>
                          </td>
                          <td className="no-print">
                            {booking.status === 'CONFIRMED' && (
                              <Button
                                variant={p.isCheckedIn ? 'ghost' : 'secondary'}
                                size="sm"
                                onClick={() => handleTogglePassengerCheckIn(p.seatNumber)}
                              >
                                {p.isCheckedIn ? 'Ləğv Et' : 'Mindir'}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Right: QR Code ticket visual */}
            <div className="vendor-detail-right-col">
              <Card variant="default" className="vendor-qr-card-box">
                <h4>Rəsmi Bilet QR Kodu</h4>
                <div className="vendor-qr-img-frame">
                  <div className="vdm-qr-local-box">
                    <QrCode size={76} strokeWidth={1.5} />
                    <span className="vdm-qr-local-code">{booking.qrToken || booking.bookingNumber}</span>
                  </div>
                </div>
                <span className="vendor-qr-token font-mono">{booking.bookingNumber}</span>
                <p className="vendor-qr-desc">
                  Minik zamanı skanerlə oxudularaq dərhal təsdiqlənir və status avtomatik yenilənir.
                </p>

                <div className="vendor-ticket-meta">
                  <div className="vendor-meta-row">
                    <span>Avtobus Yerləri:</span>
                    <strong>
                      {booking.passengers && booking.passengers.length > 0
                        ? booking.passengers.map((p: any) => `№${p.seatNumber}`).join(', ')
                        : booking.busSeatNumber
                        ? booking.busSeatNumber
                            .split(',')
                            .map((s) => `№${s.trim().replace(/^№/, '')}`)
                            .filter((s) => s !== '№')
                            .join(', ')
                        : '—'}
                    </strong>
                  </div>
                  <div className="vendor-meta-row">
                    <span>Platforma:</span>
                    <strong>TOURSALES Bilet Nəzarət Sistemi</strong>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Cancel Confirmation Modal */}
      <Modal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Rezervasiyanın Ləğv Edilməsi"
        size="md"
      >
        <div className="vendor-cancel-modal-content">
          <AlertTriangle size={48} className="vendor-cancel-warn-icon" />
          <h3>Bu rezervasiyanı ləğv etmək istədiyinizdən əminsiniz?</h3>
          
          {refundPreview && (
            <div className="vendor-cancel-policy-card">
              <h4>Ləğvetmə və Qaytarılma Siyasəti:</h4>
              <p>{refundPreview.text}</p>
            </div>
          )}

          {cancelMsg ? (
            <div className="vendor-cancel-success-msg text-success">
              <CheckCircle2 size={20} />
              <span>{cancelMsg}</span>
            </div>
          ) : (
            <div className="vendor-cancel-actions">
              <Button
                variant="ghost"
                onClick={() => setCancelModalOpen(false)}
                disabled={cancelling}
              >
                Geri Qayıt
              </Button>
              <Button
                variant="danger"
                onClick={handleConfirmCancel}
                isLoading={cancelling}
              >
                Ləğvi Təsdiqlə
              </Button>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
