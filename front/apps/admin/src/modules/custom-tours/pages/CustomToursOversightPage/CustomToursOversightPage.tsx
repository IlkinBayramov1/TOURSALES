import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Spinner, resolveMediaUrl } from '@toursales/ui';
import {
  AlertCircle,
  Briefcase,
  Calendar,
  ExternalLink,
  Eye,
  MessageSquare,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  CustomTourBidItem,
  CustomTourRequestItem,
  customToursAdminApi,
} from '../../customToursAdminApi';
import {
  ChatMessageItem,
  conversationsAdminApi,
} from '../../../conversations/conversationsAdminApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import {
  formatAzDate,
  formatAzDateTime,
  formatCurrency,
  getApiErrorMessage,
} from '../../../../shared/utils/errorUtils';
import './CustomToursOversightPage.css';

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'Hamısı' },
  { value: 'OPEN_FOR_BIDS', label: 'OPEN_FOR_BIDS (Təkliflərə Açıq)' },
  { value: 'BIDS_REVIEW', label: 'BIDS_REVIEW (Təkliflərə Baxış)' },
  { value: 'ACCEPTED', label: 'ACCEPTED (Qəbul Edilib)' },
  { value: 'PAID_CONFIRMED', label: 'PAID_CONFIRMED (Ödənilib)' },
  { value: 'CANCELLED', label: 'CANCELLED (Ləğv Edilib)' },
  { value: 'EXPIRED', label: 'EXPIRED (Müddəti Bitib)' },
];

const STATUS_LABELS: Record<string, string> = {
  OPEN_FOR_BIDS: 'Təkliflərə Açıq',
  BIDS_REVIEW: 'Təkliflərə Baxış',
  ACCEPTED: 'Qəbul Edilib',
  PAID_CONFIRMED: 'Ödənilib',
  COMPLETED: 'Tamamlanıb',
  CANCELLED: 'Ləğv Edilib',
  EXPIRED: 'Müddəti Bitib',
};

const BID_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Gözləmədə',
  SHORTLISTED: 'Seçilmiş',
  ACCEPTED: 'Qəbul Edilib',
  REJECTED: 'Rədd Edilib',
  EXPIRED: 'Müddəti Bitib',
};

function getStatusBadgeVariant(status: string): 'success' | 'warning' | 'error' | 'info' | 'neutral' {
  switch (String(status || '').toUpperCase()) {
    case 'PAID_CONFIRMED':
    case 'COMPLETED':
    case 'ACCEPTED':
      return 'success';
    case 'OPEN_FOR_BIDS':
    case 'BIDS_REVIEW':
    case 'SHORTLISTED':
      return 'info';
    case 'PENDING':
      return 'warning';
    case 'CANCELLED':
    case 'REJECTED':
    case 'EXPIRED':
      return 'error';
    default:
      return 'neutral';
  }
}

function parseListField(val?: string | string[] | null): string[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.map(String);
  try {
    const parsed = JSON.parse(val);
    if (Array.isArray(parsed)) return parsed.map(String);
  } catch {
    // plain text fallback
  }
  return val
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function formatItinerary(itinerary?: string | Array<Record<string, unknown>>): string {
  if (!itinerary) return 'Proqram qeyd edilməyib.';
  if (typeof itinerary === 'string') {
    try {
      const parsed = JSON.parse(itinerary);
      if (Array.isArray(parsed)) {
        return parsed
          .map((day: any, idx: number) => {
            const title = day.title || day.dayTitle || `Gün ${day.day || idx + 1}`;
            const desc = day.description || day.activities || day.details || JSON.stringify(day);
            return `${title}: ${typeof desc === 'string' ? desc : JSON.stringify(desc)}`;
          })
          .join('\n\n');
      }
      return JSON.stringify(parsed, null, 2);
    } catch {
      return itinerary;
    }
  }
  if (Array.isArray(itinerary)) {
    return itinerary
      .map((day: any, idx: number) => `Gün ${day.day || idx + 1}: ${day.title || ''} — ${day.description || ''}`)
      .join('\n\n');
  }
  return String(itinerary);
}

export const CustomToursOversightPage: React.FC = () => {
  const toast = useAdminToast();
  const [requests, setRequests] = useState<CustomTourRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Detail drawer state
  const [selectedRequest, setSelectedRequest] = useState<CustomTourRequestItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Status update state
  const [nextStatus, setNextStatus] = useState<string>('OPEN_FOR_BIDS');
  const [statusReason, setStatusReason] = useState<string>('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Linked conversations preview state
  const [expandedConvId, setExpandedConvId] = useState<string | null>(null);
  const [convMessages, setConvMessages] = useState<Record<string, ChatMessageItem[]>>({});
  const [loadingConvId, setLoadingConvId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadRequests = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await customToursAdminApi.getCustomTours({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: debouncedSearch || undefined,
      });
      setRequests(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Fərdi tur sorğuları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const openRequestDetail = async (item: CustomTourRequestItem) => {
    setSelectedRequest(item);
    setNextStatus(item.status || 'OPEN_FOR_BIDS');
    setStatusReason('');
    setExpandedConvId(null);
    setDetailLoading(true);
    try {
      const full = await customToursAdminApi.getCustomTourById(item.id);
      setSelectedRequest(full);
      setNextStatus(full.status || 'OPEN_FOR_BIDS');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Sorğu detalları yüklənmədi.'));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleUpdateStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRequest || updatingStatus) return;
    try {
      setUpdatingStatus(true);
      await customToursAdminApi.updateCustomTourStatus(
        selectedRequest.id,
        nextStatus,
        statusReason
      );
      toast.success(`Sorğu statusu "${STATUS_LABELS[nextStatus] || nextStatus}" olaraq yeniləndi.`);
      setStatusReason('');
      const refreshed = await customToursAdminApi.getCustomTourById(selectedRequest.id);
      setSelectedRequest(refreshed);
      loadRequests();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Status yenilənmədi.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleToggleMessages = async (conversationId: string) => {
    if (expandedConvId === conversationId) {
      setExpandedConvId(null);
      return;
    }
    setExpandedConvId(conversationId);

    try {
      setLoadingConvId(conversationId);
      const msgs = await conversationsAdminApi.getConversationMessages(conversationId);
      setConvMessages((prev) => ({ ...prev, [conversationId]: msgs }));
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Mesajlar yüklənmədi.'));
    } finally {
      setLoadingConvId(null);
    }
  };

  const filteredRequests = requests.filter((r) => {
    if (statusFilter !== 'ALL' && String(r.status).toUpperCase() !== statusFilter) {
      return false;
    }
    if (!debouncedSearch) return true;
    const q = debouncedSearch.toLowerCase();
    const destText = parseListField(r.destinations).join(' ').toLowerCase();
    return (
      (r.requestNumber || '').toLowerCase().includes(q) ||
      (r.title || '').toLowerCase().includes(q) ||
      (r.user?.name || '').toLowerCase().includes(q) ||
      (r.user?.email || '').toLowerCase().includes(q) ||
      (r.user?.phoneNumber || '').toLowerCase().includes(q) ||
      destText.includes(q)
    );
  });

  return (
    <div className="custom-tours-page">
      <div className="custom-tours-header">
        <div>
          <h1>Fərdi Turlar & Tenderlər Nəzarəti</h1>
          <p>Müştəri fərdi tur sorğuları, agentlik təklifləri (bids) və tender icra statusları</p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadRequests} disabled={loading}>
          <RefreshCw size={14} strokeWidth={1.75} />
          Yenilə
        </Button>
      </div>

      {error && (
        <div className="custom-tours-error-banner">
          <span className="custom-tours-error-text">
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadRequests}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <div className="custom-tours-toolbar">
        <div className="custom-tours-search">
          <Search size={16} className="custom-tours-search-icon" />
          <input
            type="text"
            placeholder="Sorğu №, müştəri adı, email, telefon və ya istiqamət..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="custom-tours-filters">
          <select
            className="custom-tours-filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Tender status filtri"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="admin-data-table-card">
        <div className="admin-table-wrapper">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th>Sorğu № / Başlıq</th>
                <th>Müştəri</th>
                <th>İstiqamətlər</th>
                <th>Sərnişin</th>
                <th>Tarixlər</th>
                <th>Büdcə</th>
                <th>Təkliflər</th>
                <th>Rezervasiya</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} className="admin-table-loading-cell">
                    <Spinner size="md" />
                    <div style={{ marginTop: '0.5rem' }}>Sorğular yüklənir...</div>
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={10} className="admin-table-empty-cell">
                    <Briefcase size={34} />
                    <p style={{ marginTop: '0.5rem' }}>Uyğun fərdi tur sorğusu tapılmadı.</p>
                  </td>
                </tr>
              ) : (
                filteredRequests.map((req) => {
                  const destinations = parseListField(req.destinations);
                  const bidsCount = req.bidsCount ?? req._count?.bids ?? req.bids?.length ?? 0;
                  const currency = req.currency || 'AZN';
                  const hasBooking = Boolean(req.booking);

                  return (
                    <tr
                      key={req.id}
                      className="custom-tours-row-clickable"
                      onClick={() => openRequestDetail(req)}
                    >
                      <td>
                        <div className="custom-tours-code">{req.requestNumber}</div>
                        <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                          {req.title}
                        </div>
                        <div className="custom-tours-subtext">{req.type}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a' }}>
                          {req.user?.id || req.userId ? (
                            <Link
                              to={`/users/${req.user?.id || req.userId}`}
                              className="ct-entity-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {req.user?.name || 'Müştəri'}
                            </Link>
                          ) : (
                            req.user?.name || 'Müştəri'
                          )}
                        </div>
                        <div className="custom-tours-subtext">{req.user?.email || '-'}</div>
                        <div className="custom-tours-subtext">{req.user?.phoneNumber || '-'}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500, color: '#0f172a' }}>
                          {destinations.length > 0 ? destinations.join(', ') : '-'}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{req.totalPassengers} nəfər</div>
                        <div className="custom-tours-subtext">
                          {req.adultsCount} böyük, {req.childrenCount} uşaq
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>
                          {formatAzDate(req.startDate)} — {formatAzDate(req.endDate)}
                        </div>
                        <div className="custom-tours-subtext">{req.durationDays} gün</div>
                      </td>
                      <td>
                        {req.budgetMin != null || req.budgetMax != null ? (
                          <strong>
                            {req.budgetMin != null ? Number(req.budgetMin).toLocaleString('az-AZ') : '0'} –{' '}
                            {req.budgetMax != null ? Number(req.budgetMax).toLocaleString('az-AZ') : '∞'}{' '}
                            {currency}
                          </strong>
                        ) : (
                          <span className="custom-tours-subtext">Qeyd edilməyib</span>
                        )}
                      </td>
                      <td>
                        <Badge variant={bidsCount > 0 ? 'info' : 'neutral'}>
                          {bidsCount} təklif
                        </Badge>
                      </td>
                      <td>
                        {hasBooking ? (
                          <div>
                            <Badge variant="success">Tamamlanıb</Badge>
                            <div className="custom-tours-subtext">
                              {req.booking?.bookingNumber}
                            </div>
                          </div>
                        ) : (
                          <Badge variant="neutral">Yoxdur</Badge>
                        )}
                      </td>
                      <td>
                        <Badge variant={getStatusBadgeVariant(req.status)}>
                          {STATUS_LABELS[req.status] || req.status}
                        </Badge>
                      </td>
                      <td>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openRequestDetail(req);
                          }}
                        >
                          <Eye size={14} />
                          Bax
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Drawer */}
      {selectedRequest && (
        <div
          className="ct-modal-backdrop"
          onClick={() => setSelectedRequest(null)}
          role="dialog"
          aria-modal="true"
        >
          <div className="ct-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="ct-drawer-header">
              <div className="ct-drawer-title-group">
                <div className="ct-drawer-title-row">
                  <span className="custom-tours-code">{selectedRequest.requestNumber}</span>
                  <Badge variant={getStatusBadgeVariant(selectedRequest.status)}>
                    {STATUS_LABELS[selectedRequest.status] || selectedRequest.status}
                  </Badge>
                </div>
                <h2 style={{ marginTop: 4 }}>{selectedRequest.title}</h2>
                <span className="custom-tours-subtext">
                  Yaradılıb: {formatAzDateTime(selectedRequest.createdAt)} • Bitmə vaxtı:{' '}
                  {formatAzDateTime(selectedRequest.expiresAt)}
                </span>
              </div>

              <button
                type="button"
                className="ct-drawer-close"
                onClick={() => setSelectedRequest(null)}
                aria-label="Bağla"
              >
                <X size={18} />
              </button>
            </div>

            <div className="ct-drawer-body">
              {detailLoading ? (
                <div className="ct-drawer-loading">
                  <Spinner size="md" />
                  <span>Sorğu detalları yüklənir...</span>
                </div>
              ) : (
                <>
                  {/* Admin Status Control */}
                  <div className="ct-section">
                    <div className="ct-section-header">
                      <span>Admin Status İdarəetməsi</span>
                    </div>
                    <div className="ct-section-body">
                      <form className="ct-status-form" onSubmit={handleUpdateStatus}>
                        <div className="ct-form-field">
                          <label htmlFor="ct-status-select">Yeni Status</label>
                          <select
                            id="ct-status-select"
                            value={nextStatus}
                            onChange={(e) => setNextStatus(e.target.value)}
                          >
                            {STATUS_OPTIONS.filter((o) => o.value !== 'ALL').map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="ct-form-field" style={{ flex: 2 }}>
                          <label htmlFor="ct-status-reason">Səbəb / Qeyd (opsional)</label>
                          <input
                            id="ct-status-reason"
                            type="text"
                            placeholder="Status dəyişikliyi səbəbini qeyd edin..."
                            value={statusReason}
                            onChange={(e) => setStatusReason(e.target.value)}
                          />
                        </div>
                        <Button type="submit" size="sm" disabled={updatingStatus}>
                          {updatingStatus ? 'Yenilənir...' : 'Statusu Yenilə'}
                        </Button>
                      </form>
                    </div>
                  </div>

                  {/* Customer & Request Info */}
                  <div className="ct-section">
                    <div className="ct-section-header">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Users size={15} />
                        Müştəri & Sorğu Məlumatları
                      </span>
                    </div>
                    <div className="ct-section-body">
                      <div className="ct-info-grid">
                        <div className="ct-info-item">
                          <span className="ct-info-label">Müştəri Adı</span>
                          <span className="ct-info-value">
                            {selectedRequest.user?.id || selectedRequest.userId ? (
                              <Link
                                to={`/users/${selectedRequest.user?.id || selectedRequest.userId}`}
                                className="ct-entity-link"
                              >
                                {selectedRequest.user?.name || '-'}
                              </Link>
                            ) : (
                              selectedRequest.user?.name || '-'
                            )}
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Email</span>
                          <span className="ct-info-value">{selectedRequest.user?.email || '-'}</span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Telefon</span>
                          <span className="ct-info-value">
                            {selectedRequest.user?.phoneNumber || '-'}
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">İstiqamətlər</span>
                          <span className="ct-info-value">
                            {parseListField(selectedRequest.destinations).join(', ') || '-'}
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Tarix Aralığı</span>
                          <span className="ct-info-value">
                            {formatAzDate(selectedRequest.startDate)} —{' '}
                            {formatAzDate(selectedRequest.endDate)} ({selectedRequest.durationDays} gün)
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Sərnişinlər</span>
                          <span className="ct-info-value">
                            {selectedRequest.totalPassengers} nəfər ({selectedRequest.adultsCount}{' '}
                            böyük, {selectedRequest.childrenCount} uşaq)
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Nəqliyyat / Otel / Qidalanma</span>
                          <span className="ct-info-value">
                            {[
                              selectedRequest.vehicleType,
                              selectedRequest.hotelPreference,
                              selectedRequest.mealPreference,
                            ]
                              .filter(Boolean)
                              .join(' • ') || '-'}
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Bələdçi</span>
                          <span className="ct-info-value">
                            {selectedRequest.guideRequired
                              ? `Tələb olunur (${selectedRequest.guideLanguage || 'AZ'})`
                              : 'Tələb olunmur'}
                          </span>
                        </div>
                        <div className="ct-info-item">
                          <span className="ct-info-label">Büdcə</span>
                          <span className="ct-info-value">
                            {selectedRequest.budgetMin != null || selectedRequest.budgetMax != null
                              ? `${selectedRequest.budgetMin ?? 0} – ${selectedRequest.budgetMax ?? '∞'} ${selectedRequest.currency || 'AZN'}`
                              : 'Qeyd edilməyib'}
                          </span>
                        </div>
                      </div>

                      {parseListField((selectedRequest as any).attractions).length > 0 && (
                        <div style={{ marginTop: '0.875rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
                          <span className="ct-info-label">Görüləcək Məkanlar</span>
                          <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: '#334155' }}>
                            {parseListField((selectedRequest as any).attractions).join(', ')}
                          </p>
                        </div>
                      )}

                      {selectedRequest.specialNotes && (
                        <div style={{ marginTop: '0.875rem', paddingTop: '0.75rem', borderTop: '1px solid #e2e8f0' }}>
                          <span className="ct-info-label">Xüsusi Qeydlər</span>
                          <p style={{ margin: '0.25rem 0 0', fontSize: '0.875rem', color: '#334155' }}>
                            {selectedRequest.specialNotes}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Booking Status */}
                  <div className="ct-section">
                    <div className="ct-section-header">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Calendar size={15} />
                        Rezervasiya Statusu
                      </span>
                    </div>
                    <div className="ct-section-body">
                      {selectedRequest.booking ? (
                        <div className="ct-info-grid">
                          <div className="ct-info-item">
                            <span className="ct-info-label">Rezervasiya №</span>
                            <span className="ct-info-value custom-tours-code">
                              {selectedRequest.booking.bookingNumber}
                            </span>
                          </div>
                          <div className="ct-info-item">
                            <span className="ct-info-label">Status</span>
                            <span className="ct-info-value">
                              <Badge variant={getStatusBadgeVariant(selectedRequest.booking.status)}>
                                {selectedRequest.booking.status}
                              </Badge>
                            </span>
                          </div>
                          <div className="ct-info-item">
                            <span className="ct-info-label">Ödəniş Statusu</span>
                            <span className="ct-info-value">
                              {selectedRequest.booking.paymentStatus || '-'}
                            </span>
                          </div>
                          <div className="ct-info-item">
                            <span className="ct-info-label">Ümumi / Ödənilmiş</span>
                            <span className="ct-info-value">
                              {formatCurrency(
                                selectedRequest.booking.totalAmount,
                                selectedRequest.currency || 'AZN'
                              )}{' '}
                              /{' '}
                              {formatCurrency(
                                selectedRequest.booking.paidAmount,
                                selectedRequest.currency || 'AZN'
                              )}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <span className="custom-tours-subtext">
                          Bu sorğu üzrə hələlik tamamlanmış rezervasiya yoxdur.
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Vendor Bids */}
                  <div className="ct-section">
                    <div className="ct-section-header">
                      <span>Agentlik Təklifləri ({selectedRequest.bids?.length ?? 0})</span>
                    </div>
                    <div className="ct-section-body">
                      {!selectedRequest.bids || selectedRequest.bids.length === 0 ? (
                        <span className="custom-tours-subtext">
                          Hələlik heç bir agentlik təklif göndərməyib.
                        </span>
                      ) : (
                        <div className="ct-bids-list">
                          {selectedRequest.bids.map((bid: CustomTourBidItem) => {
                            const isAccepted =
                              bid.status === 'ACCEPTED' ||
                              bid.id === selectedRequest.acceptedBidId;
                            return (
                              <div
                                key={bid.id}
                                className={`ct-bid-card ${isAccepted ? 'accepted' : ''}`}
                              >
                                <div className="ct-bid-top">
                                  <div>
                                    <div className="ct-bid-company">
                                      {bid.company?.id || bid.companyId ? (
                                        <Link
                                          to={`/companies/${bid.company?.id || bid.companyId}`}
                                          className="ct-entity-link"
                                        >
                                          {bid.company?.name || 'Agentlik'}
                                          <ExternalLink size={13} className="ct-entity-link-icon" />
                                        </Link>
                                      ) : (
                                        bid.company?.name || 'Agentlik'
                                      )}
                                    </div>
                                    <div className="custom-tours-subtext">
                                      {bid.bidNumber} • Göndərilib: {formatAzDateTime(bid.createdAt)}
                                    </div>
                                  </div>
                                  <div style={{ textAlign: 'right' }}>
                                    <div className="ct-bid-price">
                                      {formatCurrency(
                                        bid.offeredPrice,
                                        selectedRequest.currency || 'AZN'
                                      )}
                                    </div>
                                    {bid.pricePerPerson != null && (
                                      <div className="custom-tours-subtext">
                                        {formatCurrency(
                                          bid.pricePerPerson,
                                          selectedRequest.currency || 'AZN'
                                        )}{' '}
                                        / nəfər
                                      </div>
                                    )}
                                    <div style={{ marginTop: 4 }}>
                                      <Badge variant={getStatusBadgeVariant(bid.status)}>
                                        {BID_STATUS_LABELS[bid.status] || bid.status}
                                      </Badge>
                                    </div>
                                  </div>
                                </div>

                                {(bid.vehicleDetails || bid.hotelDetails) && (
                                  <div className="custom-tours-subtext" style={{ color: '#334155' }}>
                                    {bid.vehicleDetails && <span>Nəqliyyat: {bid.vehicleDetails} </span>}
                                    {bid.hotelDetails && <span>• Otel: {bid.hotelDetails}</span>}
                                  </div>
                                )}

                                <div className="ct-bid-itinerary">
                                  {formatItinerary(bid.itineraryProgram)}
                                </div>

                                {bid.vendorNotes && (
                                  <div className="custom-tours-subtext">
                                    <strong>Qeyd:</strong> {bid.vendorNotes}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Linked Internal Conversations */}
                  <div className="ct-section">
                    <div className="ct-section-header">
                      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <MessageSquare size={15} />
                        Əlaqəli Daxili Yazışmalar ({selectedRequest.conversations?.length ?? 0})
                      </span>
                    </div>
                    <div className="ct-section-body">
                      {!selectedRequest.conversations ||
                      selectedRequest.conversations.length === 0 ? (
                        <span className="custom-tours-subtext">
                          Bu fərdi tur sorğusu ilə əlaqəli söhbət tapılmadı.
                        </span>
                      ) : (
                        <div className="ct-conv-list">
                          {selectedRequest.conversations.map((conv) => {
                            const isExpanded = expandedConvId === conv.id;
                            const isLoadingMsgs = loadingConvId === conv.id;
                            const msgs = convMessages[conv.id] || [];

                            return (
                              <div key={conv.id} className="ct-conv-item">
                                <div className="ct-conv-row">
                                  <div>
                                    <div style={{ fontWeight: 600, color: '#0f172a' }}>
                                      {conv.user?.id ? (
                                        <Link
                                          to={`/users/${conv.user.id}`}
                                          className="ct-entity-link"
                                        >
                                          {conv.user?.name || 'Müştəri'}
                                        </Link>
                                      ) : (
                                        conv.user?.name || 'Müştəri'
                                      )}{' '}
                                      ↔{' '}
                                      {conv.company?.id ? (
                                        <Link
                                          to={`/companies/${conv.company.id}`}
                                          className="ct-entity-link"
                                        >
                                          {conv.company?.name || 'Agentlik'}
                                          <ExternalLink size={13} className="ct-entity-link-icon" />
                                        </Link>
                                      ) : (
                                        conv.company?.name || 'Agentlik'
                                      )}
                                    </div>
                                    <div className="custom-tours-subtext">
                                      {conv.id} • {conv.status} • Son mesaj:{' '}
                                      {formatAzDateTime(conv.lastMessageAt)}
                                    </div>
                                    {conv.lastMessageText && (
                                      <div className="custom-tours-subtext" style={{ color: '#334155' }}>
                                        “{conv.lastMessageText}”
                                      </div>
                                    )}
                                  </div>

                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => handleToggleMessages(conv.id)}
                                  >
                                    <MessageSquare size={14} />
                                    {isExpanded ? 'Gizlət' : 'Mesajlara Bax'}
                                  </Button>
                                </div>

                                {isExpanded && (
                                  <div className="ct-messages-preview">
                                    {isLoadingMsgs ? (
                                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0.5rem' }}>
                                        <Spinner size="sm" />
                                        <span className="custom-tours-subtext">Mesajlar yüklənir...</span>
                                      </div>
                                    ) : msgs.length === 0 ? (
                                      <span className="custom-tours-subtext">Mesaj tapılmadı.</span>
                                    ) : (
                                      msgs.map((msg) => {
                                        const roleClass =
                                          msg.senderRole === 'VENDOR'
                                            ? 'vendor'
                                            : msg.senderRole === 'ADMIN'
                                            ? 'admin'
                                            : 'user';
                                        let parsedAtts: Array<{ url: string; name?: string; type?: string }> = [];
                                        if (Array.isArray(msg.attachments)) {
                                          parsedAtts = msg.attachments;
                                        } else if (typeof msg.attachments === 'string' && msg.attachments.trim()) {
                                          try {
                                            const parsed = JSON.parse(msg.attachments);
                                            if (Array.isArray(parsed)) parsedAtts = parsed;
                                          } catch {
                                            parsedAtts = [];
                                          }
                                        }
                                        return (
                                          <div key={msg.id} className={`ct-msg-bubble ${roleClass}`}>
                                            <div className="ct-msg-meta">
                                              <span>
                                                {msg.senderRole === 'VENDOR'
                                                  ? conv.company?.name || 'Agentlik'
                                                  : msg.senderRole === 'ADMIN'
                                                  ? 'SuperAdmin'
                                                  : conv.user?.name || 'Müştəri'}{' '}
                                                ({msg.senderRole})
                                              </span>
                                              <span>{formatAzDateTime(msg.createdAt)}</span>
                                            </div>
                                            {msg.content && <div>{msg.content}</div>}
                                            {parsedAtts.length > 0 && (
                                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
                                                {parsedAtts.map((att, aIdx) => {
                                                  const url = resolveMediaUrl(att.url);
                                                  const isImg =
                                                    att.type?.startsWith('image/') ||
                                                    /\.(jpg|jpeg|png|webp|gif)$/i.test(att.url || att.name || '');
                                                  return isImg ? (
                                                    <a key={aIdx} href={url} target="_blank" rel="noopener noreferrer">
                                                      <img
                                                        src={url}
                                                        alt={att.name || 'Şəkil'}
                                                        style={{
                                                          maxWidth: 160,
                                                          maxHeight: 110,
                                                          borderRadius: 6,
                                                          objectFit: 'cover',
                                                          border: '1px solid #cbd5e1',
                                                        }}
                                                      />
                                                    </a>
                                                  ) : (
                                                    <a
                                                      key={aIdx}
                                                      href={url}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      style={{
                                                        fontSize: '0.75rem',
                                                        color: '#2563eb',
                                                        textDecoration: 'underline',
                                                      }}
                                                    >
                                                      {att.name || 'Faylı yüklə'}
                                                    </a>
                                                  );
                                                })}
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
