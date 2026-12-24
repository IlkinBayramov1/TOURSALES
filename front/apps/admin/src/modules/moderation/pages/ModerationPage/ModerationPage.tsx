import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, extractImageList, resolveMediaUrl } from '@toursales/ui';
import { resolveVehicleSpec } from '@toursales/types';
import { AlertCircle, Eye, PauseCircle, Plane, PlayCircle, RefreshCw } from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import {
  AdminBookingItem,
  AdminTourItem,
  formatAdminTourDestination,
  formatTourPriceRange,
  getTourPriceRange,
  getTourSearchText,
  moderationApi,
  resolveAdminVehicleLabel,
} from '../../moderationApi';
import { AdminBookingDetailModal } from '../../components/AdminBookingDetailModal/AdminBookingDetailModal';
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

  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<AdminBookingItem | null>(null);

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
      : bookings.filter((b) => {
          const st = String(b.status || '').toUpperCase();
          const ps = String(b.paymentStatus || '').toUpperCase();
          if (bookingStatusFilter === 'PARTIALLY_PAID') {
            return st === 'PARTIALLY_PAID' || ps === 'PARTIALLY_PAID' || ps === 'PARTIAL';
          }
          return st === bookingStatusFilter.toUpperCase();
        });

  return (
    <div className="moderation-page">
      <div className="moderation-header">
        <div>
          <h1>Turlar & Rezervasiya Moderasiyası</h1>
          <p>Bütün turların detallı təhlili, oturacaq planları, sərnişin siyahısı və qlobal rezervasiya nəzarəti</p>
        </div>

        {activeTab === 'bookings' && (
          <select
            className="moderation-filter-select"
            value={bookingStatusFilter}
            onChange={(e) => setBookingStatusFilter(e.target.value)}
            aria-label="Rezervasiya status filtri"
          >
            <option value="ALL">Bütün Statuslar</option>
            <option value="CONFIRMED">Təsdiqlənib</option>
            <option value="PARTIALLY_PAID">Qismən (30% Depozit)</option>
            <option value="PENDING">Gözləmədə</option>
            <option value="CANCELLED">Ləğv Edilib</option>
            <option value="EXPIRED">Müddəti Bitib</option>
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
          searchPlaceholder="Tur adı, rayon, marşrut, kod və ya agentlik ilə axtarın..."
          searchField={(t: AdminTourItem) => getTourSearchText(t)}
          emptyMessage="Platformada tur tapılmadı."
          columns={[
            {
              header: 'Tur',
              accessor: (t: AdminTourItem) => {
                const thumb = resolveMediaUrl(extractImageList(t.images)[0] || '');
                const routeText = formatAdminTourDestination(t, 3);
                const fullRouteTitle = formatAdminTourDestination(t);
                const outboundAirline = t.flightDetails?.outbound?.airline?.trim();
                return (
                  <div className="mod-tour-cell">
                    {thumb ? (
                      <img src={thumb} alt={t.title} className="mod-tour-thumb" />
                    ) : (
                      <div className="mod-tour-thumb placeholder">Tur</div>
                    )}
                    <div>
                      <Link to={`/moderation/tours/${t.id}`} className="mod-tour-link">
                        {t.title}
                      </Link>
                      <div className="mod-tour-sub" title={fullRouteTitle}>
                        <span>
                          {t.type === 'FOREIGN' ? 'Xarici' : 'Daxili'} · {routeText}
                        </span>
                        {t.type === 'FOREIGN' && outboundAirline && (
                          <span className="mod-flight-pill" title={`Gediş aviaşirkəti: ${outboundAirline}`}>
                            <Plane size={11} strokeWidth={2} />
                            <span>{outboundAirline}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              },
            },
            {
              header: 'Agentlik',
              accessor: (t: AdminTourItem) =>
                t.company?.id ? (
                  <Link to={`/companies/${t.company.id}`} className="mod-entity-link">
                    {t.company.name}
                  </Link>
                ) : (
                  t.companyName || '-'
                ),
            },
            {
              header: 'Tarix',
              accessor: (t: AdminTourItem) => (
                <div style={{ fontSize: '0.8125rem' }}>
                  <div>{formatAzDate(t.startDate)}</div>
                  {t.durationDays && (
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{t.durationDays} gün</div>
                  )}
                </div>
              ),
            },
            {
              header: 'Tutum & Satış',
              accessor: (t: AdminTourItem) => {
                const sold = t.soldSeats ?? 0;
                const holdCount = t.vendorHoldCount ?? t.vendorHoldSeats?.length ?? 0;
                const busCap = t.busCapacity ?? t.capacity ?? t.maxParticipants ?? 0;
                const sellable =
                  t.sellableCapacity ??
                  (t.busCapacity !== undefined && t.busCapacity !== null
                    ? Math.max(0, Number(t.busCapacity) - holdCount)
                    : (t.capacity ?? t.maxParticipants ?? 0));
                const isForeignFlightOnly =
                  t.type === 'FOREIGN' &&
                  Boolean(t.flightIncluded) &&
                  !t.transportType &&
                  !t.busType &&
                  !t.vehicleLabel;
                const vehicleSpec = resolveVehicleSpec(t.transportType || t.busType, busCap || sellable);
                const vehicleLabel = isForeignFlightOnly
                  ? 'Aviabilet / Uçuş'
                  : resolveAdminVehicleLabel(
                      t.vehicleLabel,
                      vehicleSpec,
                      busCap,
                      sellable,
                      true
                    );
                return (
                  <div style={{ fontSize: '0.8125rem', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                    <strong>{sold} / {sellable}</strong>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary, #64748b)' }}>
                      {vehicleLabel}
                    </div>
                    {holdCount > 0 && (
                      <div style={{ fontSize: '0.72rem', color: '#b45309' }}>
                        +{holdCount} bloklu yer
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              header: 'Qiymət',
              accessor: (t: AdminTourItem) => {
                const priceInfo = getTourPriceRange(t);
                if (priceInfo.isPackages) {
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
                      <strong>{formatTourPriceRange(priceInfo.min, priceInfo.max, t.currency || 'AZN')}</strong>
                      <Badge variant="info" size="sm">
                        {priceInfo.packageCount} paket
                      </Badge>
                    </div>
                  );
                }
                return <strong>{formatCurrency(t.dynamicPrice ?? t.price, t.currency || 'AZN')}</strong>;
              },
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Link to={`/moderation/tours/${t.id}`} className="mod-detail-btn">
                      <Eye size={14} strokeWidth={1.75} />
                      <span>Detal</span>
                    </Link>
                    <Button
                      variant={active ? 'secondary' : 'primary'}
                      size="sm"
                      isLoading={togglingId === t.id}
                      onClick={() => handleToggleTourStatus(t)}
                    >
                      {active ? <PauseCircle size={14} strokeWidth={1.75} /> : <PlayCircle size={14} strokeWidth={1.75} />}
                      <span>{active ? 'Deaktiv' : 'Aktiv'}</span>
                    </Button>
                  </div>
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
          searchPlaceholder="Kod, alıcı, sərnişin adları, FİN, oturacaq, tur və ya agentlik..."
          searchField={(b: AdminBookingItem) => {
            const passengerSearch = (b.passengers || [])
              .map((p) => `${p.fullName} ${p.finCode || ''} ${p.phone || ''}`)
              .join(' ');
            return `${b.bookingCode || b.bookingNumber || b.id} ${b.passengerName || ''} ${b.passengerSurname || ''} ${b.passengerPassport || ''} ${b.contactEmail || ''} ${b.contactNumber || ''} ${b.user?.name || ''} ${b.user?.email || ''} ${passengerSearch} ${b.tour?.title || ''} ${b.packageName || ''} ${b.company?.name || ''} ${b.busSeatNumber || ''}`;
          }}
          emptyMessage="Seçilmiş filtr üzrə rezervasiya tapılmadı."
          columns={[
            {
              header: 'Kod',
              accessor: (b: AdminBookingItem) => (
                <button
                  type="button"
                  className="mod-code-btn"
                  onClick={() => {
                    setSelectedBooking(b);
                    setSelectedBookingId(b.id);
                  }}
                >
                  {b.bookingCode || b.bookingNumber || `#${String(b.id).slice(0, 8)}`}
                </button>
              ),
            },
            {
              header: 'Alıcı & Sərnişinlər',
              accessor: (b: AdminBookingItem) => {
                const fullName =
                  [b.passengerName, b.passengerSurname].filter(Boolean).join(' ').trim() ||
                  b.user?.name ||
                  'Müştəri';
                const contact = b.contactEmail || b.user?.email || b.contactNumber || '-';
                const passNames = (b.passengers || []).map((p) => p.fullName).filter(Boolean);
                return (
                  <div>
                    <div style={{ fontWeight: 600 }}>
                      {b.user?.id ? (
                        <Link to={`/users/${b.user.id}`} className="mod-entity-link">
                          {fullName}
                        </Link>
                      ) : (
                        fullName
                      )}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{contact}</div>
                    {b.contactEmail && b.contactNumber && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{b.contactNumber}</div>
                    )}
                    {passNames.length > 0 && (
                      <div className="mod-passengers-inline">
                        Sərnişinlər ({passNames.length}): {passNames.join(', ')}
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              header: 'Tur & Agentlik',
              accessor: (b: AdminBookingItem) => (
                <div>
                  {b.tour?.id ? (
                    <Link to={`/moderation/tours/${b.tour.id}`} className="mod-tour-link">
                      {b.tour.title || 'Tur'}
                    </Link>
                  ) : (
                    <span>{b.tour?.title || '-'}</span>
                  )}
                  {b.packageName && (
                    <div style={{ marginTop: '0.2rem' }}>
                      <Badge variant="info" size="sm">{b.packageName}</Badge>
                    </div>
                  )}
                  {b.company?.id && (
                    <div>
                      <Link to={`/companies/${b.company.id}`} className="mod-company-sub">
                        {b.company.name}
                      </Link>
                    </div>
                  )}
                </div>
              ),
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
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {b.seats ?? b.guestsCount ?? b.passengerCount ?? 1} yer
                    </span>
                    {seatsList.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem' }}>
                        {seatsList.map((seat) => (
                          <Badge key={seat} variant="neutral">
                            #{seat.replace(/^#/, '')}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              header: 'Məbləğ & Ödəniş',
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
                    <strong>{formatCurrency(b.totalPrice, currency)}</strong>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                      <Badge variant={psVariant}>{psLabel}</Badge>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        ({ptLabel})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                      Ödənilib: <strong style={{ color: 'var(--text-primary)' }}>{formatCurrency(b.paidAmount, currency)}</strong>
                      {b.remainingAmount > 0 && (
                        <> · Qalıq: <strong style={{ color: '#d97706' }}>{formatCurrency(b.remainingAmount, currency)}</strong></>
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
                  st === 'confirmed' || st === 'completed'
                    ? 'success'
                    : st === 'cancelled' || st === 'failed'
                      ? 'error'
                      : 'warning';
                const label =
                  st === 'confirmed'
                    ? 'Təsdiqlənib'
                    : st === 'completed'
                      ? 'Tamamlanıb'
                      : st === 'cancelled'
                        ? 'Ləğv edilib'
                        : st === 'partially_paid'
                          ? 'Depozit'
                          : st === 'expired'
                            ? 'Müddəti bitib'
                            : 'Gözləmədə';
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <Badge variant={variant}>{label}</Badge>
                    <span style={{ fontSize: '0.72rem', color: b.isCheckedIn ? '#059669' : '#64748b' }}>
                      {b.isCheckedIn ? 'Minik: Bəli' : 'Minik: Gözləyir'}
                    </span>
                  </div>
                );
              },
            },
            {
              header: 'Əməliyyat',
              accessor: (b: AdminBookingItem) => (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedBooking(b);
                    setSelectedBookingId(b.id);
                  }}
                >
                  <Eye size={14} strokeWidth={1.75} />
                  <span>Detal</span>
                </Button>
              ),
            },
          ]}
        />
      )}

      <AdminBookingDetailModal
        isOpen={!!selectedBookingId}
        bookingId={selectedBookingId}
        initialBooking={selectedBooking}
        onClose={() => {
          setSelectedBookingId(null);
          setSelectedBooking(null);
        }}
      />
    </div>
  );
};
