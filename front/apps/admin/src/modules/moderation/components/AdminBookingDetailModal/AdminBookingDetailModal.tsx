import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Modal, Spinner } from '@toursales/ui';
import {
  Building2,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Mail,
  MapPin,
  Package,
  Phone,
  QrCode,
  User,
  Users,
} from 'lucide-react';
import { AdminBookingItem, moderationApi, parseStringArray } from '../../moderationApi';
import { adminAxiosClient } from '../../../../shared/api/adminAxiosClient';
import { formatAzDate, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './AdminBookingDetailModal.css';

interface AdminBookingDetailModalProps {
  isOpen: boolean;
  bookingId: string | null;
  initialBooking?: AdminBookingItem | null;
  onClose: () => void;
}

const getStatusBadgeProps = (status?: string): { variant: 'success' | 'warning' | 'error' | 'neutral'; label: string } => {
  const s = String(status || '').toUpperCase();
  if (s === 'CONFIRMED' || s === 'COMPLETED') return { variant: 'success', label: s === 'COMPLETED' ? 'Tamamlanıb' : 'Təsdiqlənib' };
  if (s === 'PARTIALLY_PAID') return { variant: 'warning', label: 'Qismən (Depozit)' };
  if (s === 'CANCELLED') return { variant: 'error', label: 'Ləğv edilib' };
  if (s === 'EXPIRED') return { variant: 'neutral', label: 'Müddəti bitib' };
  return { variant: 'warning', label: 'Gözləmədə' };
};

const getPaymentBadgeProps = (ps?: string): { variant: 'success' | 'warning' | 'error' | 'neutral'; label: string } => {
  const p = String(ps || 'PENDING').toUpperCase();
  if (p === 'PAID' || p === 'COMPLETED') return { variant: 'success', label: 'Tam ödənilib' };
  if (p === 'PARTIAL' || p === 'PARTIALLY_PAID') return { variant: 'warning', label: '30% Depozit / Qismən' };
  if (p === 'FAILED' || p === 'OVERDUE') return { variant: 'error', label: p === 'OVERDUE' ? 'Gecikmiş' : 'Uğursuz' };
  if (p === 'REFUNDED') return { variant: 'error', label: 'Geri qaytarılıb' };
  return { variant: 'neutral', label: 'Gözləmədə' };
};

export const AdminBookingDetailModal: React.FC<AdminBookingDetailModalProps> = ({
  isOpen,
  bookingId,
  initialBooking = null,
  onClose,
}) => {
  const [booking, setBooking] = useState<AdminBookingItem | null>(initialBooking);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !bookingId) return;
    setBooking(initialBooking || null);
    setError(null);
    let active = true;
    setLoading(true);
    moderationApi
      .getBookingDetail(bookingId)
      .then((res) => {
        if (active) setBooking(res);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Rezervasiya detalları yüklənmədi.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, bookingId]);

  if (!isOpen) return null;

  const current = booking || initialBooking;
  const currency = current?.currency || 'AZN';
  const total = Number(current?.totalPrice ?? current?.totalAmount ?? 0);
  const paid = Number(current?.paidAmount ?? 0);
  const remaining = Number(current?.remainingAmount ?? Math.max(0, total - paid));

  const statusMeta = getStatusBadgeProps(current?.status);
  const payMeta = getPaymentBadgeProps(current?.paymentStatus);
  const packageInclusions = parseStringArray(current?.packageInclusions);
  const hasPackageUnitPrice =
    current?.packageUnitPrice !== undefined &&
    current?.packageUnitPrice !== null &&
    Number.isFinite(Number(current.packageUnitPrice));

  const passengers =
    current?.passengers && current.passengers.length > 0
      ? current.passengers
      : current
        ? [
            {
              seatNumber: 1,
              fullName:
                [current.passengerName, current.passengerSurname].filter(Boolean).join(' ').trim() ||
                current.user?.name ||
                'Müştəri',
              phone: current.contactNumber || '',
              finCode: current.passengerPassport || '',
              isCheckedIn: Boolean(current.isCheckedIn),
            },
          ]
        : [];

  const handleCopy = () => {
    if (!current?.id) return;
    navigator.clipboard.writeText(current.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleOpenDocument = async (docPath: string) => {
    if (!current?.id) return;
    try {
      const fileName = docPath.split('/').pop() || docPath;
      const res = await adminAxiosClient.get(`/bookings/${current.id}/documents/${encodeURIComponent(fileName)}`, {
        responseType: 'blob',
      });
      const blobUrl = URL.createObjectURL(res.data);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch {
      setError('Sənədi açmaq mümkün olmadı.');
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Rezervasiya Detalı: ${current?.bookingCode || current?.id || ''}`}
      size="lg"
    >
      <div className="admin-booking-modal">
        {loading && !current ? (
          <div className="abm-loading">
            <Spinner size="md" />
            <span>Rezervasiya məlumatları yüklənir...</span>
          </div>
        ) : !current ? (
          <div className="abm-error">{error || 'Rezervasiya tapılmadı.'}</div>
        ) : (
          <>
            {error && <div className="abm-error">{error}</div>}

            {/* Top Header Banner */}
            <div className="abm-top-banner">
              <div className="abm-code-wrap">
                <span className="abm-code-label">Rezervasiya Kodu:</span>
                <strong className="abm-code-val">{current.bookingCode || current.id}</strong>
                <button type="button" className="abm-copy-btn" onClick={handleCopy} title="Kopyala">
                  {copied ? <Check size={14} color="#059669" /> : <Copy size={14} />}
                </button>
                <span className="abm-channel-pill">
                  {current.bookingChannel === 'MANUAL' ? 'Operator Qeydi' : 'Platforma'}
                </span>
              </div>

              <div className="abm-badges-row">
                <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                <Badge variant={payMeta.variant}>{payMeta.label}</Badge>
                <Badge variant={current.isCheckedIn ? 'success' : 'neutral'}>
                  {current.isCheckedIn ? 'Minikdən keçib' : 'Minik gözləyir'}
                </Badge>
              </div>
            </div>

            {/* Main Info Grid */}
            <div className="abm-cards-grid">
              {/* Buyer / Account Card */}
              <div className="abm-card">
                <h4 className="abm-card-title">
                  <User size={15} /> Alıcı & Əlaqə Şəxsi
                </h4>
                <div className="abm-kv-list">
                  <div className="abm-kv">
                    <span>Sifarişçinin Adı:</span>
                    <strong>
                      {[current.passengerName, current.passengerSurname].filter(Boolean).join(' ').trim() ||
                        current.user?.name ||
                        '—'}
                    </strong>
                  </div>
                  <div className="abm-kv">
                    <span>E-poçt:</span>
                    <strong>
                      <Mail size={12} /> {current.contactEmail || current.user?.email || '—'}
                    </strong>
                  </div>
                  <div className="abm-kv">
                    <span>Telefon:</span>
                    <strong>
                      <Phone size={12} /> {current.contactNumber || current.user?.phoneNumber || '—'}
                    </strong>
                  </div>
                  <div className="abm-kv">
                    <span>FİN / Pasport:</span>
                    <strong className="mono">{current.passengerPassport || '—'}</strong>
                  </div>
                  <div className="abm-kv">
                    <span>Sistem Hesabı:</span>
                    {current.user?.id ? (
                      <Link to={`/users/${current.user.id}`} className="abm-link" onClick={onClose}>
                        <span>{current.user.name || current.user.email}</span>
                        <ExternalLink size={12} />
                      </Link>
                    ) : (
                      <span className="abm-muted">Qonaq sifarişi (qeydiyyatsız)</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Tour & Operator Logistics Card */}
              <div className="abm-card">
                <h4 className="abm-card-title">
                  <Bus size={15} /> Tur, Agentlik & Logistika
                </h4>
                <div className="abm-kv-list">
                  <div className="abm-kv">
                    <span>Tur:</span>
                    {current.tour?.id ? (
                      <Link to={`/moderation/tours/${current.tour.id}`} className="abm-link" onClick={onClose}>
                        <span>{current.tour.title || 'Tur'}</span>
                        <ExternalLink size={12} />
                      </Link>
                    ) : (
                      <strong>{current.tour?.title || '—'}</strong>
                    )}
                  </div>
                  {current.packageName && (
                    <div className="abm-kv">
                      <span>Seçilmiş Paket:</span>
                      <strong>
                        <Badge variant="info" size="sm">{current.packageName}</Badge>
                        {hasPackageUnitPrice && (
                          <span>({formatCurrency(current.packageUnitPrice, currency)} / nəfər)</span>
                        )}
                      </strong>
                    </div>
                  )}
                  <div className="abm-kv">
                    <span>Turizm Agentliyi:</span>
                    {current.company?.id ? (
                      <Link to={`/companies/${current.company.id}`} className="abm-link" onClick={onClose}>
                        <Building2 size={12} />
                        <span>{current.company.name || current.company.legalName}</span>
                        <ExternalLink size={12} />
                      </Link>
                    ) : (
                      <strong>—</strong>
                    )}
                  </div>
                  <div className="abm-kv">
                    <span>Tur Tarixi:</span>
                    <strong>
                      <Calendar size={12} /> {formatAzDate(current.tour?.startDate)}
                      {current.tour?.endDate ? ` — ${formatAzDate(current.tour.endDate)}` : ''}
                    </strong>
                  </div>
                  <div className="abm-kv">
                    <span>Toplanış Yeri:</span>
                    <strong>
                      <MapPin size={12} /> {current.tour?.meetingPointAddress || '—'}
                    </strong>
                  </div>
                  <div className="abm-kv">
                    <span>Nəqliyyat / Sürücü:</span>
                    <strong>
                      {current.tour?.busPlateNumber || '—'}
                      {current.tour?.driverName ? ` · ${current.tour.driverName}` : ''}
                      {current.tour?.driverPhone ? ` (${current.tour.driverPhone})` : ''}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Selected Package Snapshot */}
            {current.packageName && (
              <div className="abm-card abm-package-card">
                <div className="abm-card-head-row">
                  <h4 className="abm-card-title" style={{ marginBottom: 0 }}>
                    <Package size={15} /> Seçilmiş Paket Snapshot
                  </h4>
                  <div className="abm-package-meta">
                    <Badge variant="info" size="sm">{current.packageName}</Badge>
                    {hasPackageUnitPrice && (
                      <strong className="abm-package-unit-price">
                        {formatCurrency(current.packageUnitPrice, currency)} / nəfər
                      </strong>
                    )}
                  </div>
                </div>
                {packageInclusions.length > 0 ? (
                  <ul className="abm-package-inclusions">
                    {packageInclusions.map((item, idx) => (
                      <li key={idx}>
                        <CheckCircle2 size={13} color="#059669" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="abm-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
                    Bu paket üzrə daxil olan xidmətlər snapshot-ı qeyd edilməyib.
                  </p>
                )}
              </div>
            )}

            {/* Financial & Payment Breakdown */}
            <div className="abm-card">
              <div className="abm-card-head-row">
                <h4 className="abm-card-title" style={{ marginBottom: 0 }}>
                  <CreditCard size={15} /> Maliyyə və Ödəniş Təfərrüatları
                </h4>
                {current.qrToken && (
                  <span className="abm-qr-pill">
                    <QrCode size={13} /> QR: {current.qrToken}
                  </span>
                )}
              </div>

              <div className="abm-finance-strip">
                <div className="abm-fin-box">
                  <span>Ümumi Məbləğ</span>
                  <strong>{formatCurrency(total, currency)}</strong>
                </div>
                <div className="abm-fin-box paid">
                  <span>Ödənilmiş</span>
                  <strong>{formatCurrency(paid, currency)}</strong>
                </div>
                <div className={`abm-fin-box ${remaining > 0 ? 'due' : ''}`}>
                  <span>Qalıq Borc</span>
                  <strong>{formatCurrency(remaining, currency)}</strong>
                </div>
                <div className="abm-fin-box">
                  <span>Ödəniş Metodu</span>
                  <strong>
                    {current.paymentType === 'DEPOSIT'
                      ? '30% Depozit'
                      : current.paymentType === 'INSTALLMENT'
                        ? `Taksit (${current.installmentMonths || 1} ay)`
                        : 'Tam Ödəniş'}
                    {current.installmentCardType ? ` · ${current.installmentCardType}` : ''}
                  </strong>
                </div>
              </div>

              {(current.depositDueDate || current.depositPaidAt || current.balancePaidAt || current.checkedInAt) && (
                <div className="abm-dates-row">
                  <span>Sifariş: {formatAzDate(current.createdAt)}</span>
                  {current.depositPaidAt && <span>Depozit ödənilib: {formatAzDate(current.depositPaidAt)}</span>}
                  {current.depositDueDate && remaining > 0 && (
                    <span className="abm-due-text">Son qalıq tarixi: {formatAzDate(current.depositDueDate)}</span>
                  )}
                  {current.balancePaidAt && <span>Qalıq ödənilib: {formatAzDate(current.balancePaidAt)}</span>}
                  {current.checkedInAt && <span>Minik: {formatAzDate(current.checkedInAt)}</span>}
                </div>
              )}

              {current.transactions && current.transactions.length > 0 && (
                <div className="abm-tx-list">
                  <div className="abm-sub-heading">Tranzaksiya Tarixçəsi ({current.transactions.length})</div>
                  {current.transactions.map((tx) => (
                    <div key={tx.id} className="abm-tx-row">
                      <div>
                        <strong className="mono">{tx.id}</strong>
                        <span className="abm-tx-desc"> · {tx.description || tx.type}</span>
                        <div className="abm-tx-date">{formatAzDate(tx.createdAt)}</div>
                      </div>
                      <div className="abm-tx-right">
                        <strong>{formatCurrency(tx.amount, currency)}</strong>
                        <Badge variant={tx.status === 'Completed' || tx.status === 'PAID' ? 'success' : 'neutral'}>
                          {tx.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Full Passengers Roster */}
            <div className="abm-card">
              <h4 className="abm-card-title">
                <Users size={15} /> Rezervasiyadakı Bütün Sərnişinlər ({passengers.length} nəfər · {current.seats} yer)
              </h4>
              <div className="abm-table-wrap">
                <table className="abm-passengers-table">
                  <thead>
                    <tr>
                      <th>Yer №</th>
                      <th>Ad, Soyad</th>
                      <th>Əlaqə Telefonu</th>
                      <th>FİN / Pasport</th>
                      <th>Minik Statusu</th>
                    </tr>
                  </thead>
                  <tbody>
                    {passengers.map((p, idx) => (
                      <tr key={`${p.seatNumber}-${idx}`}>
                        <td>
                          <span className="abm-seat-pill">№{p.seatNumber}</span>
                        </td>
                        <td>
                          <strong>{p.fullName}</strong>
                        </td>
                        <td>{p.phone || current.contactNumber || '—'}</td>
                        <td className="mono">{p.finCode || current.passengerPassport || '—'}</td>
                        <td>
                          <Badge variant={p.isCheckedIn ? 'success' : 'neutral'}>
                            {p.isCheckedIn ? 'Mindirilib' : 'Gözləyir'}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Uploaded Documents */}
            {current.documents && current.documents.length > 0 && (
              <div className="abm-card">
                <h4 className="abm-card-title">
                  <FileText size={15} /> Yüklənmiş Sənədlər ({current.documents.length})
                </h4>
                <div className="abm-docs-list">
                  {current.documents.map((doc, idx) => (
                    <button
                      type="button"
                      key={`${doc}-${idx}`}
                      className="abm-doc-btn"
                      onClick={() => handleOpenDocument(doc)}
                    >
                      <FileText size={14} />
                      <span>{doc.split('/').pop() || `Sənəd #${idx + 1}`}</span>
                      <ExternalLink size={12} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="abm-footer">
          <Button variant="secondary" onClick={onClose}>
            Bağla
          </Button>
        </div>
      </div>
    </Modal>
  );
};
