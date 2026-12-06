import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Button } from '@toursales/ui';
import { AlertCircle, PauseCircle, PlayCircle, RefreshCw } from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { AdminBookingItem, AdminTourItem, moderationApi } from '../../moderationApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDate, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './ModerationPage.css';

export const ModerationPage: React.FC = () => {
  const toast = useAdminToast();
  const [activeTab, setActiveTab] = useState<'tours' | 'bookings'>('tours');
  const [tours, setTours] = useState<AdminTourItem[]>([]);
  const [bookings, setBookings] = useState<AdminBookingItem[]>([]);
  const [bookingStatusFilter, setBookingStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [toursData, bookingsData] = await Promise.all([
        moderationApi.getTours(),
        moderationApi.getBookings(),
      ]);
      setTours(toursData);
      setBookings(bookingsData);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Moderasiya məlumatları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleToggleTourStatus = async (tour: AdminTourItem) => {
    const isCurrentlyActive = String(tour.status || '').toLowerCase() === 'active';
    const nextStatus = isCurrentlyActive ? 'Inactive' : 'Active';
    try {
      setTogglingId(tour.id);
      await moderationApi.updateTourStatus(tour.id, nextStatus);
      toast.success(`"${tour.title}" statusu ${nextStatus === 'Active' ? 'Aktiv' : 'Deaktiv'} olaraq yeniləndi.`);
      loadData();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Tur statusu yenilənmədi.'));
    } finally {
      setTogglingId(null);
    }
  };

  const filteredBookings =
    bookingStatusFilter === 'ALL'
      ? bookings
      : bookings.filter(
          (b) => String(b.status || '').toLowerCase() === bookingStatusFilter.toLowerCase()
        );

  return (
    <div className="moderation-page">
      <div className="moderation-header">
        <div>
          <h1>Turlar & Rezervasiya Moderasiyası</h1>
          <p>Bütün turların vitrin statusuna nəzarət və qlobal rezervasiya əməliyyatları</p>
        </div>

        {activeTab === 'bookings' && (
          <select
            className="moderation-filter-select"
            value={bookingStatusFilter}
            onChange={(e) => setBookingStatusFilter(e.target.value)}
            aria-label="Rezervasiya status filtri"
          >
            <option value="ALL">Bütün Statuslar</option>
            <option value="Confirmed">Təsdiqlənib</option>
            <option value="Pending">Gözləmədə</option>
            <option value="Cancelled">Ləğv Edilib</option>
            <option value="Completed">Tamamlanıb</option>
          </select>
        )}
      </div>

      {error && (
        <div className="moderation-error-banner">
          <span className="moderation-error-text">
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadData}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <div className="moderation-tabs">
        <button
          type="button"
          className={`moderation-tab-btn ${activeTab === 'tours' ? 'active' : ''}`}
          onClick={() => setActiveTab('tours')}
        >
          Bütün Turlar ({tours.length})
        </button>
        <button
          type="button"
          className={`moderation-tab-btn ${activeTab === 'bookings' ? 'active' : ''}`}
          onClick={() => setActiveTab('bookings')}
        >
          Qlobal Rezervasiyalar ({bookings.length})
        </button>
      </div>

      {activeTab === 'tours' && (
        <DataTable
          data={tours}
          isLoading={loading}
          searchPlaceholder="Tur adı, şəhər və ya agentlik ilə axtarın..."
          searchField={(t: AdminTourItem) =>
            `${t.title} ${t.destination || t.city || ''} ${t.company?.name || t.companyName || ''}`
          }
          emptyMessage="Platformada tur tapılmadı."
          columns={[
            {
              header: 'Tur',
              accessor: (t: AdminTourItem) => (
                <div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{t.title}</div>
                  <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                    {t.destination || t.city || '-'}
                  </div>
                </div>
              ),
            },
            {
              header: 'Agentlik',
              accessor: (t: AdminTourItem) => t.company?.name || t.companyName || '-',
            },
            {
              header: 'Qiymət',
              accessor: (t: AdminTourItem) => (
                <strong>{formatCurrency(t.price, t.currency || 'AZN')}</strong>
              ),
            },
            {
              header: 'Status',
              accessor: (t: AdminTourItem) => {
                const active = String(t.status || '').toLowerCase() === 'active';
                return <Badge variant={active ? 'success' : 'neutral'}>{active ? 'Aktiv' : 'Deaktiv'}</Badge>;
              },
            },
            {
              header: 'Əməliyyat',
              accessor: (t: AdminTourItem) => {
                const active = String(t.status || '').toLowerCase() === 'active';
                return (
                  <Button
                    variant={active ? 'secondary' : 'primary'}
                    size="sm"
                    isLoading={togglingId === t.id}
                    onClick={() => handleToggleTourStatus(t)}
                  >
                    {active ? <PauseCircle size={14} strokeWidth={1.75} /> : <PlayCircle size={14} strokeWidth={1.75} />}
                    <span>{active ? 'Deaktiv Et' : 'Aktiv Et'}</span>
                  </Button>
                );
              },
            },
          ]}
        />
      )}

      {activeTab === 'bookings' && (
        <DataTable
          data={filteredBookings}
          isLoading={loading}
          searchPlaceholder="Rezervasiya kodu, müştəri, oturacaq və ya tur adı ilə axtarın..."
          searchField={(b: AdminBookingItem) =>
            `${b.bookingCode || b.bookingNumber || b.id} ${b.passengerName || ''} ${b.passengerSurname || ''} ${b.contactEmail || ''} ${b.contactNumber || ''} ${b.user?.name || ''} ${b.user?.email || ''} ${b.tour?.title || ''} ${b.busSeatNumber || ''}`
          }
          emptyMessage="Seçilmiş filtr üzrə rezervasiya tapılmadı."
          columns={[
            {
              header: 'Kod',
              accessor: (b: AdminBookingItem) => (
                <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--brand-primary)' }}>
                  {b.bookingCode || b.bookingNumber || `#${String(b.id).slice(0, 8)}`}
                </span>
              ),
            },
            {
              header: 'Müştəri',
              accessor: (b: AdminBookingItem) => {
                const fullName =
                  [b.passengerName, b.passengerSurname].filter(Boolean).join(' ').trim() ||
                  b.user?.name ||
                  'Müştəri';
                const contact = b.contactEmail || b.user?.email || b.contactNumber || '-';
                return (
                  <div>
                    <div style={{ fontWeight: 600 }}>{fullName}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{contact}</div>
                    {b.contactEmail && b.contactNumber && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{b.contactNumber}</div>
                    )}
                  </div>
                );
              },
            },
            {
              header: 'Tur',
              accessor: (b: AdminBookingItem) => b.tour?.title || '-',
            },
            {
              header: 'Sərnişin',
              accessor: (b: AdminBookingItem) => b.seats ?? b.guestsCount ?? b.passengerCount ?? 1,
            },
            {
              header: 'Oturacaqlar',
              accessor: (b: AdminBookingItem) => {
                const seatsList = b.busSeatNumber
                  ? String(b.busSeatNumber)
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [];
                if (seatsList.length === 0) {
                  return <span style={{ color: 'var(--text-secondary)' }}>—</span>;
                }
                return (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                    {seatsList.map((seat) => (
                      <Badge key={seat} variant="neutral">
                        #{seat.replace(/^#/, '')}
                      </Badge>
                    ))}
                  </div>
                );
              },
            },
            {
              header: 'Məbləğ',
              accessor: (b: AdminBookingItem) => (
                <strong>{formatCurrency(b.totalPrice, b.currency || 'AZN')}</strong>
              ),
            },
            {
              header: 'Ödəniş',
              accessor: (b: AdminBookingItem) => {
                const ps = String(b.paymentStatus || 'PENDING').toUpperCase();
                const psVariant =
                  ps === 'PAID' || ps === 'COMPLETED'
                    ? 'success'
                    : ps === 'PARTIAL' || ps === 'PARTIALLY_PAID'
                    ? 'warning'
                    : ps === 'FAILED' || ps === 'REFUNDED'
                    ? 'error'
                    : 'neutral';
                const psLabel =
                  ps === 'PAID' || ps === 'COMPLETED'
                    ? 'Ödənilib'
                    : ps === 'PARTIAL' || ps === 'PARTIALLY_PAID'
                    ? 'Qismən Ödənilib'
                    : ps === 'FAILED'
                    ? 'Uğursuz'
                    : ps === 'REFUNDED'
                    ? 'Geri Qaytarılıb'
                    : 'Gözləmədə';
                const pt = String(b.paymentType || 'FULL').toUpperCase();
                const ptLabel = pt === 'DEPOSIT' ? 'Depozit' : pt === 'FULL' ? 'Tam' : pt;
                const currency = b.currency || 'AZN';
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', flexWrap: 'wrap' }}>
                      <Badge variant={psVariant}>{psLabel}</Badge>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        ({ptLabel})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      Ödənilib: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(b.paidAmount, currency)}</strong>
                      {b.remainingAmount > 0 && (
                        <> · Qalıq: <strong style={{ color: 'var(--warning-600, #d97706)' }}>{formatCurrency(b.remainingAmount, currency)}</strong></>
                      )}
                    </div>
                  </div>
                );
              },
            },
            {
              header: 'Tarix',
              accessor: (b: AdminBookingItem) => formatAzDate(b.createdAt),
            },
            {
              header: 'Status',
              accessor: (b: AdminBookingItem) => {
                const st = String(b.status || '').toLowerCase();
                const variant =
                  st === 'confirmed' || st === 'completed' || st === 'paid'
                    ? 'success'
                    : st === 'pending'
                    ? 'warning'
                    : 'error';
                return <Badge variant={variant}>{b.status}</Badge>;
              },
            },
          ]}
        />
      )}
    </div>
  );
};
