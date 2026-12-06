import React, { useState } from 'react';
import { 
  Ticket, 
  User, 
  Phone, 
  MapPin, 
  Calendar, 
  CreditCard, 
  Send, 
  CheckCircle2, 
  Clock, 
  Printer, 
  ExternalLink,
  Bus, 
  AlertTriangle,
  Copy,
  Check,
  QrCode
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Modal, Badge, Button } from '@toursales/ui';
import { Booking } from '@toursales/types';
import { vendorBookingApi } from '../../api/vendorBookingApi';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import './BookingDetailModal.css';

interface BookingDetailModalProps {
  booking: Booking | null;
  isOpen: boolean;
  onClose: () => void;
  onStatusUpdated?: () => void;
}

export const BookingDetailModal: React.FC<BookingDetailModalProps> = ({
  booking,
  isOpen,
  onClose,
  onStatusUpdated,
}) => {
  const toast = useVendorToast();
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderSuccess, setReminderSuccess] = useState(false);
  const [copied, setCopied] = useState(false);
  const [togglingSeat, setTogglingSeat] = useState<number | null>(null);

  if (!booking) return null;

  const total = Number(booking.totalAmount || booking.totalPrice || 0);
  const paid = Number(booking.paidAmount || 0);
  const remaining = Number(
    booking.remainingAmount !== undefined && booking.remainingAmount !== null
      ? booking.remainingAmount
      : Math.max(0, total - paid)
  );
  const isPartiallyPaid = 
    booking.paymentStatus === 'PARTIALLY_PAID' || 
    booking.status === 'PARTIALLY_PAID' ||
    (booking.paymentType === 'DEPOSIT' && remaining > 0);

  const handleCopyId = () => {
    navigator.clipboard.writeText(booking.id || booking.bookingNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSendReminder = async () => {
    try {
      setSendingReminder(true);
      await vendorBookingApi.sendBalanceReminderWhatsApp(booking.id);
      setReminderSuccess(true);
      toast.success('Qalıq ödəniş linki göndərildi.');
      setTimeout(() => setReminderSuccess(false), 3500);
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Qalıq bildirişi göndərilə bilmədi.');
    } finally {
      setSendingReminder(false);
    }
  };

  const handleToggleCheckIn = async (seatNumber?: number) => {
    try {
      if (seatNumber) setTogglingSeat(seatNumber);
      await vendorBookingApi.toggleCheckIn(booking.id, seatNumber);
      if (onStatusUpdated) onStatusUpdated();
    } catch (err) {
      console.error('Minik statusu dəyişdirilərkən xəta:', err);
    } finally {
      setTogglingSeat(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Rezervasiya Təfərrüatları: ${booking.bookingNumber}`}
      size="lg"
    >
      <div className="vendor-detail-modal-root">
        {/* Header Bar with ID, Badges and Quick Copy */}
        <div className="vdm-header-banner">
          <div className="vdm-id-group">
            <span className="vdm-label">Bilet №:</span>
            <strong className="vdm-booking-num font-mono">{booking.bookingNumber}</strong>
            <button 
              type="button" 
              className="vdm-copy-btn" 
              onClick={handleCopyId}
              title="Bilet nömrəsini kopyala"
            >
              {copied ? <Check size={14} className="vdm-icon-success" /> : <Copy size={14} />}
            </button>
          </div>

          <div className="vdm-badge-cluster">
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
                ? 'Ləğv edilib'
                : isPartiallyPaid
                ? '30% Depozit'
                : booking.status}
            </Badge>

            <Badge
              variant={booking.isCheckedIn ? 'success' : 'neutral'}
              pill
            >
              {booking.isCheckedIn ? 'Minikdən Keçib' : 'Minik Gözləyir'}
            </Badge>

            {booking.paymentStatus === 'PAID' ? (
              <Badge variant="success" pill>Tam Ödənilib</Badge>
            ) : isPartiallyPaid ? (
              <Badge variant="warning" pill>Qalıq Borc Var</Badge>
            ) : (
              <Badge variant="neutral" pill>{booking.paymentStatus}</Badge>
            )}
          </div>
        </div>

        {/* 2-Column Info Layout */}
        <div className="vdm-content-grid">
          {/* Left Column: Tour & Financial Info */}
          <div className="vdm-main-pane">
            {/* Tour Meta Card */}
            <div className="vdm-card">
              <h4 className="vdm-card-title">
                <Calendar size={16} />
                <span>Tur və Marşrut</span>
              </h4>
              <div className="vdm-tour-name">{booking.tourTitle || 'Tur'}</div>
              
              <div className="vdm-meta-grid">
                <div className="vdm-meta-item">
                  <span className="vdm-meta-key">Başlama Tarixi:</span>
                  <strong>
                    {booking.tourStartDate 
                      ? new Date(booking.tourStartDate).toLocaleDateString('az-AZ', { day: '2-digit', month: 'long', year: 'numeric' })
                      : '—'}
                  </strong>
                </div>

                <div className="vdm-meta-item">
                  <span className="vdm-meta-key">Toplanış Yeri:</span>
                  <strong>{booking.tour?.meetingPointAddress || (booking as any).meetingPointAddress || 'Təyin edilməyib'}</strong>
                </div>

                <div className="vdm-meta-item">
                  <span className="vdm-meta-key">Nəqliyyat / Sürücü:</span>
                  <strong>
                    {booking.tour?.busPlateNumber || (booking as any).busPlateNumber || '—'}
                    {(booking.tour?.driverPhone || (booking as any).driverPhone) &&
                      ` (${booking.tour?.driverPhone || (booking as any).driverPhone})`}
                  </strong>
                </div>

                <div className="vdm-meta-item">
                  <span className="vdm-meta-key">Sifariş Tarixi:</span>
                  <strong>{new Date(booking.createdAt).toLocaleDateString('az-AZ')}</strong>
                </div>
              </div>
            </div>

            {/* Financial Status Card */}
            <div className="vdm-card">
              <h4 className="vdm-card-title">
                <CreditCard size={16} />
                <span>Maliyyə və Ödəniş Vəziyyəti</span>
              </h4>

              <div className="vdm-finance-strip">
                <div className="vdm-finance-box">
                  <span className="vdm-fin-label">Ümumi Məbləğ</span>
                  <span className="vdm-fin-val">{total} AZN</span>
                </div>
                <div className="vdm-finance-box vdm-finance-paid">
                  <span className="vdm-fin-label">Ödənilən</span>
                  <span className="vdm-fin-val">{paid} AZN</span>
                </div>
                <div className={`vdm-finance-box ${remaining > 0 ? 'vdm-finance-due' : 'vdm-finance-clear'}`}>
                  <span className="vdm-fin-label">Qalıq Borc</span>
                  <span className="vdm-fin-val">{remaining} AZN</span>
                </div>
              </div>

              <div className="vdm-payment-meta-row">
                <div className="vdm-payment-meta-item">
                  <span className="vdm-meta-key">Ödəniş Növü:</span>
                  <strong>
                    {booking.paymentType === 'DEPOSIT'
                      ? 'Depozit (30%)'
                      : booking.paymentType === 'INSTALLMENT'
                      ? `Taksit${booking.installmentMonths ? ` (${booking.installmentMonths} ay)` : ''}`
                      : booking.paymentType === 'BALANCE'
                      ? 'Qalıq Ödənişi'
                      : '100% Tam Ödəniş'}
                  </strong>
                </div>
                {booking.depositPaidAt && (
                  <div className="vdm-payment-meta-item">
                    <span className="vdm-meta-key">Depozit Ödənilib:</span>
                    <strong>{new Date(booking.depositPaidAt).toLocaleString('az-AZ')}</strong>
                  </div>
                )}
                {booking.balancePaidAt && (
                  <div className="vdm-payment-meta-item">
                    <span className="vdm-meta-key">Qalıq Ödənilib:</span>
                    <strong>{new Date(booking.balancePaidAt).toLocaleString('az-AZ')}</strong>
                  </div>
                )}
              </div>

              {Array.isArray((booking as any).transactions) && (booking as any).transactions.length > 0 && (
                <div className="vdm-transactions-section">
                  <div className="vdm-transactions-title">Ödəniş Tarixçəsi</div>
                  <div className="vdm-transactions-list">
                    {(booking as any).transactions.map((tx: any, idx: number) => (
                      <div key={tx.id || idx} className="vdm-transaction-item">
                        <div>
                          <strong>
                            {tx.amount} {tx.currency || booking.currency || 'AZN'}
                          </strong>
                          <span className="vdm-tx-sub">
                            {tx.paymentType || tx.type || tx.paymentMethod || 'Ödəniş'}
                            {tx.createdAt && ` · ${new Date(tx.createdAt).toLocaleString('az-AZ')}`}
                          </span>
                        </div>
                        <Badge
                          variant={
                            tx.status === 'PAID'
                              ? 'success'
                              : tx.status === 'FAILED'
                              ? 'error'
                              : 'warning'
                          }
                          pill
                        >
                          {tx.status === 'PAID'
                            ? 'Ödənilib'
                            : tx.status === 'PARTIALLY_PAID'
                            ? 'Qismən Ödənilib'
                            : tx.status === 'PENDING'
                            ? 'Gözləmədə'
                            : tx.status === 'FAILED'
                            ? 'Uğursuz'
                            : tx.status === 'REFUNDED'
                            ? 'Geri qaytarılıb'
                            : tx.status}
                        </Badge>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isPartiallyPaid && remaining > 0 && (
                <div className="vdm-balance-alert-box">
                  <div className="vdm-balance-alert-text">
                    <AlertTriangle size={18} className="vdm-alert-icon-warn" />
                    <div>
                      <strong>30% Depozit Qaydası:</strong>
                      <span> Qalan {remaining} AZN məbləğ tur başlamazdan əvvəl ödənilməlidir.</span>
                      {booking.depositDueDate && (
                        <div className="vdm-deposit-due-note">
                          Son ödəniş tarixi: {new Date(booking.depositDueDate).toLocaleDateString('az-AZ')}
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSendReminder}
                    isLoading={sendingReminder}
                    className="vdm-whatsapp-btn"
                  >
                    <Send size={14} />
                    <span>{reminderSuccess ? 'Göndərildi' : 'WhatsApp ilə Link Göndər'}</span>
                  </Button>
                </div>
              )}
            </div>

            {/* Passengers Table Card */}
            <div className="vdm-card">
              <h4 className="vdm-card-title">
                <User size={16} />
                <span>Sərnişin Heyəti ({booking.passengers?.length || 1} nəfər)</span>
              </h4>

              <div className="vdm-passengers-table-wrap">
                <table className="vdm-passengers-table">
                  <thead>
                    <tr>
                      <th>Yer №</th>
                      <th>Ad, Soyad</th>
                      <th>Əlaqə</th>
                      <th>FİN Kod</th>
                      <th>Minik</th>
                      <th>Nəzarət</th>
                    </tr>
                  </thead>
                  <tbody>
                    {booking.passengers?.map((p: any, idx: number) => (
                      <tr key={idx}>
                        <td>
                          <span className="vdm-seat-pill">№{p.seatNumber}</span>
                        </td>
                        <td>
                          <strong>{p.fullName}</strong>
                        </td>
                        <td>
                          <a href={`tel:${p.phone || booking.contactNumber}`} className="vdm-phone-link">
                            <Phone size={12} />
                            <span>{p.phone || booking.contactNumber || '—'}</span>
                          </a>
                        </td>
                        <td>
                          <span className="vdm-mono-xs">{p.finCode || (booking as any).passengerPassport || '—'}</span>
                        </td>
                        <td>
                          <Badge variant={p.isCheckedIn ? 'success' : 'neutral'} pill>
                            {p.isCheckedIn ? 'Mindirilib' : 'Gözləyir'}
                          </Badge>
                        </td>
                        <td>
                          <Button
                            variant={p.isCheckedIn ? 'ghost' : 'secondary'}
                            size="sm"
                            isLoading={togglingSeat === p.seatNumber}
                            onClick={() => handleToggleCheckIn(p.seatNumber)}
                            className="vdm-toggle-btn"
                          >
                            {p.isCheckedIn ? 'Ləğv Et' : 'Mindir'}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: QR Code & Quick Actions */}
          <div className="vdm-side-pane">
            <div className="vdm-qr-card">
              <h4>Bilet QR Kodu</h4>
              <div className="vdm-qr-frame">
                <div className="vdm-qr-local-box">
                  <QrCode size={64} strokeWidth={1.5} />
                  <span className="vdm-qr-local-code">{booking.qrToken || booking.bookingNumber}</span>
                </div>
              </div>
              <span className="vdm-qr-token">{booking.bookingNumber}</span>
              <p className="vdm-qr-hint">
                Avtobusa minik zamanı oxudularaq dərhal qeydiyyata alınır.
              </p>

              <div className="vdm-actions-stack">
                <Button variant="outline" size="sm" onClick={handlePrint} className="vdm-full-btn">
                  <Printer size={15} />
                  <span>Vauçeri Çap Et</span>
                </Button>

                <Link
                  to={`/bookings/${booking.id}`}
                  className="vdm-fullpage-link"
                  onClick={onClose}
                >
                  <ExternalLink size={14} />
                  <span>Tam Detal Səhifəsini Aç</span>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="vdm-footer">
          <Button variant="secondary" onClick={onClose}>
            Bağla
          </Button>
        </div>
      </div>
    </Modal>
  );
};
