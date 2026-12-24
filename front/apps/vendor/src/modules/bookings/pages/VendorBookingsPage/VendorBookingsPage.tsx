import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Compass,
  Download,
  Eye,
  Filter,
  RotateCcw,
  Search,
  Send,
  Ticket,
  Wallet,
} from 'lucide-react';
import { Badge, Button } from '@toursales/ui';
import { Booking } from '@toursales/types';
import { Column, DataTable } from '@/shared/components';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import { useVendorToast } from '@/shared/context/VendorToastContext';
import { tourManageApi } from '../../../tour-manage/api/tourManageApi';
import { guideApi } from '../../../guide-portal/guideApi';
import { BookingListParams, BookingStats, vendorBookingApi } from '../../api/vendorBookingApi';
import './VendorBookingsPage.css';

interface TourFilterOption {
  id: string;
  title: string;
  startDate?: string;
}

const DEFAULT_STATS: BookingStats = {
  last7DaysCount: 0,
  last7DaysAmount: 0,
  totalRemainingDebt: 0,
  debtorBookingsCount: 0,
  upcoming7DaysToursCount: 0,
  upcoming7DaysPassengersCount: 0,
};

const getRemainingAmount = (b: Booking): number => {
  if (b.remainingAmount !== undefined && b.remainingAmount !== null) {
    return Number(b.remainingAmount);
  }
  const total = Number(b.totalAmount || b.totalPrice || 0);
  const paid = Number(b.paidAmount || 0);
  return Math.max(0, Math.round((total - paid) * 100) / 100);
};

const getPaymentTypeLabel = (b: Booking): string => {
  if (b.paymentType === 'DEPOSIT') return 'Depozit (30%)';
  if (b.paymentType === 'INSTALLMENT') {
    return `Taksit${b.installmentMonths ? ` (${b.installmentMonths} ay)` : ''}`;
  }
  if (b.paymentType === 'BALANCE') return 'Qalıq Ödənişi';
  return 'Tam Ödəniş';
};

const getBookingStatusMeta = (
  status?: string
): { label: string; variant: 'success' | 'warning' | 'error' | 'info' | 'neutral' } => {
  switch (status) {
    case 'CONFIRMED':
      return { label: 'Təsdiqlənib', variant: 'success' };
    case 'PENDING':
      return { label: 'Ödəniş Gözləyən', variant: 'warning' };
    case 'PARTIALLY_PAID':
      return { label: 'Qismən Ödənilib', variant: 'warning' };
    case 'CANCELLED':
      return { label: 'Ləğv edilib', variant: 'error' };
    case 'REFUNDED':
      return { label: 'Geri qaytarılıb', variant: 'neutral' };
    case 'COMPLETED':
      return { label: 'Tamamlanıb', variant: 'info' };
    case 'CHECKED_IN':
      return { label: 'Minikdən keçib', variant: 'success' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
};

const getPaymentStatusMeta = (
  paymentStatus?: string
): { label: string; variant: 'success' | 'warning' | 'error' | 'neutral' } => {
  switch (paymentStatus) {
    case 'PAID':
      return { label: 'Tam ödənilib', variant: 'success' };
    case 'PARTIALLY_PAID':
      return { label: 'Qismən ödənilib', variant: 'warning' };
    case 'PENDING':
      return { label: 'Ödəniş Gözləyən', variant: 'warning' };
    case 'OVERDUE':
      return { label: 'Gecikmiş ödəniş', variant: 'error' };
    case 'FAILED':
      return { label: 'Uğursuz', variant: 'error' };
    case 'REFUNDED':
      return { label: 'Geri qaytarılıb', variant: 'neutral' };
    default:
      return { label: paymentStatus || '—', variant: 'neutral' };
  }
};

export const VendorBookingsPage: React.FC = () => {
  const navigate = useNavigate();
  const toast = useVendorToast();
  const { activeAgencyRole } = useVendorAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const isGuide = activeAgencyRole === 'GUIDE';
  const canExportAndManageBalance = ['OWNER', 'MANAGER', 'ACCOUNTANT'].includes(activeAgencyRole);

  const urlSearch = searchParams.get('search') || '';
  const urlTourId = searchParams.get('tourId') || '';

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tours, setTours] = useState<TourFilterOption[]>([]);
  const [stats, setStats] = useState<BookingStats>(DEFAULT_STATS);

  const [searchInput, setSearchInput] = useState<string>(urlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState<string>(urlSearch);
  const [selectedTourId, setSelectedTourId] = useState<string>(urlTourId);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [dateType, setDateType] = useState<'booking' | 'trip'>('booking');

  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);
  const [reminderSuccessId, setReminderSuccessId] = useState<string | null>(null);

  // Sync URL ?search= parameter (e.g. triggered from VendorHeader search bar)
  useEffect(() => {
    setSearchInput(urlSearch);
    setDebouncedSearch(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    if (urlTourId) {
      setSelectedTourId(urlTourId);
    }
  }, [urlTourId]);

  // Debounce local typing
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Load tours for dropdown based on active role
  useEffect(() => {
    let active = true;
    const loadTours = async () => {
      try {
        if (isGuide) {
          const guideTours = await guideApi.getGuideTours();
          if (active) {
            setTours(
              (guideTours || []).map((t) => ({
                id: t.id,
                title: t.title,
                startDate: t.startDate,
              }))
            );
          }
        } else {
          const toursRes = await tourManageApi.getMyTours();
          if (active && toursRes.data) {
            setTours(
              toursRes.data.map((t) => ({
                id: t.id,
                title: t.title,
                startDate: t.startDate,
              }))
            );
          }
        }
      } catch (err) {
        console.error('Turların yüklənməsi xətası:', err);
      }
    };
    loadTours();
    return () => {
      active = false;
    };
  }, [isGuide]);

  const buildFilterParams = useCallback((): BookingListParams => {
    const params: BookingListParams = {};
    if (selectedTourId) params.tourId = selectedTourId;
    if (statusFilter !== 'ALL') params.status = statusFilter;
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    if (dateFrom || dateTo) params.dateType = dateType;
    return params;
  }, [selectedTourId, statusFilter, debouncedSearch, dateFrom, dateTo, dateType]);

  const fetchBookingsAndStats = useCallback(async () => {
    try {
      setLoading(true);
      const params = buildFilterParams();

      if (isGuide) {
        // GUIDE must NEVER call /bookings/vendor/stats (403 Forbidden)
        const listRes = await vendorBookingApi.getBookings(params);
        setBookings(listRes.data || []);
      } else {
        const [listRes, statsRes] = await Promise.all([
          vendorBookingApi.getBookings(params),
          vendorBookingApi.getStats().catch(() => null),
        ]);
        setBookings(listRes.data || []);
        if (statsRes?.data) {
          setStats({
            last7DaysCount: Number(statsRes.data.last7DaysCount ?? statsRes.data.totalBookings ?? 0),
            last7DaysAmount: Number(statsRes.data.last7DaysAmount ?? statsRes.data.totalRevenue ?? 0),
            totalRemainingDebt: Number(statsRes.data.totalRemainingDebt ?? 0),
            debtorBookingsCount: Number(statsRes.data.debtorBookingsCount ?? 0),
            upcoming7DaysToursCount: Number(statsRes.data.upcoming7DaysToursCount ?? 0),
            upcoming7DaysPassengersCount: Number(statsRes.data.upcoming7DaysPassengersCount ?? 0),
          });
        }
      }
    } catch (err) {
      console.error('Sifarişlərin yüklənməsi xətası:', err);
      toast.error('Sifarişlər yüklənərkən xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  }, [buildFilterParams, isGuide, toast]);

  useEffect(() => {
    fetchBookingsAndStats();
  }, [fetchBookingsAndStats]);

  // Derived 3 summary cards for GUIDE from their own filtered booking list (zero total revenue exposed)
  const guideDerivedStats = useMemo(() => {
    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysLater = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    let last7DaysCount = 0;
    let totalRemainingDebt = 0;
    let debtorBookingsCount = 0;
    const upcomingTourIds = new Set<string>();
    let upcoming7DaysPassengersCount = 0;

    for (const b of bookings) {
      const isCancelled = ['CANCELLED', 'REFUNDED', 'EXPIRED'].includes(b.status);
      if (!isCancelled && b.createdAt) {
        const created = new Date(b.createdAt);
        if (!Number.isNaN(created.getTime()) && created >= sevenDaysAgo) {
          last7DaysCount += 1;
        }
      }

      if (!isCancelled && b.status !== 'PENDING') {
        const remaining = getRemainingAmount(b);
        if (remaining > 0 || b.hasRemainingDebt) {
          totalRemainingDebt += remaining;
          debtorBookingsCount += 1;
        }
      }

      if (!isCancelled && b.tourStartDate) {
        const start = new Date(b.tourStartDate);
        if (!Number.isNaN(start.getTime()) && start >= startOfToday && start <= sevenDaysLater) {
          upcomingTourIds.add(b.tourId);
          upcoming7DaysPassengersCount += b.passengers?.length || b.seats || 1;
        }
      }
    }

    return {
      last7DaysCount,
      totalRemainingDebt: Math.round(totalRemainingDebt * 100) / 100,
      debtorBookingsCount,
      upcoming7DaysToursCount: upcomingTourIds.size,
      upcoming7DaysPassengersCount,
    };
  }, [bookings]);

  const handleExportBookings = async () => {
    if (!canExportAndManageBalance) return;
    try {
      setExporting(true);
      await vendorBookingApi.exportBookingsExcel(buildFilterParams());
      toast.success('Sifarişlər Excel faylı kimi ixrac edildi.');
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Excel ixracı zamanı xəta baş verdi.');
    } finally {
      setExporting(false);
    }
  };

  const handleSendBalanceReminder = async (booking: Booking) => {
    if (!canExportAndManageBalance) return;
    try {
      setSendingReminderId(booking.id);
      await vendorBookingApi.sendBalanceReminderWhatsApp(booking.id);
      setReminderSuccessId(booking.id);
      toast.success('Qalıq ödəniş linki WhatsApp ilə göndərildi.');
      window.setTimeout(() => setReminderSuccessId(null), 3000);
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.response?.data?.message || 'Qalıq bildirişi göndərilə bilmədi.');
    } finally {
      setSendingReminderId(null);
    }
  };

  const hasActiveFilters =
    Boolean(selectedTourId) ||
    statusFilter !== 'ALL' ||
    Boolean(searchInput.trim()) ||
    Boolean(dateFrom) ||
    Boolean(dateTo);

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedTourId('');
    setStatusFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setDateType('booking');
    if (searchParams.toString()) {
      setSearchParams({});
    }
  };

  const bookingColumns: Column<Booking>[] = [
    {
      key: 'customer',
      header: 'Müştəri',
      render: (b: Booking) => {
        const primaryName =
          `${b.passengerName || ''} ${b.passengerSurname || ''}`.trim() ||
          b.passengers?.[0]?.fullName ||
          'Müştəri';
        const phone = b.contactNumber || b.passengers?.[0]?.phone || '';
        const passengerCount = b.passengers?.length || b.seats || 1;

        return (
          <div className="vbp-customer-cell">
            <Link to={`/bookings/${b.id}`} className="vbp-customer-link">
              {primaryName}
            </Link>
            <div className="vbp-customer-meta">
              <span className="vbp-ticket-code">№{b.bookingNumber}</span>
              <span>•</span>
              <span>{passengerCount} sərnişin</span>
            </div>
            {(phone || b.contactEmail) && (
              <div className="vbp-customer-contact">
                {phone || b.contactEmail}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'tourAndDate',
      header: 'Tur və tarix',
      render: (b: Booking) => {
        const isDomestic = b.tourType !== 'FOREIGN';
        const seatsFromPassengers =
          b.passengers?.map((p) => ({ seatNumber: p.seatNumber, isCheckedIn: p.isCheckedIn })) || [];
        const fallbackSeats = b.busSeatNumber
          ? b.busSeatNumber
              .split(',')
              .map((s) => s.trim().replace(/^№/, ''))
              .filter(Boolean)
              .map((s) => ({ seatNumber: Number(s) || s, isCheckedIn: b.isCheckedIn }))
          : [];
        const seatBadges = seatsFromPassengers.length > 0 ? seatsFromPassengers : fallbackSeats;

        return (
          <div className="vbp-tour-cell">
            <strong className="vendor-booking-title">{b.tourTitle || 'Tur'}</strong>
            <div className="vbp-tour-date">
              {b.tourStartDate
                ? new Date(b.tourStartDate).toLocaleDateString('az-AZ', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : 'Tarix təyin edilməyib'}
            </div>
            {b.packageName && (
              <div className="vbp-package-badge-row">
                <Badge variant="primary" pill className="vbp-package-badge">
                  Paket: {b.packageName}
                </Badge>
              </div>
            )}
            {isDomestic && seatBadges.length > 0 && (
              <div className="vendor-seat-tags">
                {seatBadges.slice(0, 6).map((s, idx) => (
                  <span
                    key={idx}
                    className={`vendor-seat-pill ${s.isCheckedIn ? 'checked' : ''}`}
                    title={s.isCheckedIn ? 'Minib' : 'Gözləyir'}
                  >
                    №{s.seatNumber}
                  </span>
                ))}
                {seatBadges.length > 6 && (
                  <span className="vendor-seat-pill">+{seatBadges.length - 6}</span>
                )}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'payment',
      header: 'Ödəniş',
      render: (b: Booking) => {
        const isMasked = isGuide || Boolean(b.isFinancialMasked);
        const remaining = getRemainingAmount(b);

        if (isMasked) {
          return (
            <div className="vbp-payment-masked">
              <Badge variant={remaining > 0 ? 'warning' : 'success'} pill>
                {remaining > 0 ? `Borc: ${remaining} ${b.currency || 'AZN'}` : 'Borc yoxdur'}
              </Badge>
            </div>
          );
        }

        const total = Number(b.totalAmount || b.totalPrice || 0);
        const paid = Number(b.paidAmount || 0);

        return (
          <div className="vbp-payment-cell">
            <strong className="vbp-amount-pair">
              {paid} / {total} {b.currency || 'AZN'}
            </strong>
            <div className="vbp-payment-type-note">{getPaymentTypeLabel(b)}</div>
            {remaining > 0 && !['CANCELLED', 'REFUNDED'].includes(b.status) && (
              <Badge variant="warning" pill className="vbp-debt-badge">
                Qalıq: {remaining} {b.currency || 'AZN'}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (b: Booking) => {
        const isMasked = isGuide || Boolean(b.isFinancialMasked);
        const remaining = getRemainingAmount(b);
        const bookingMeta = getBookingStatusMeta(b.status);
        const paymentMeta = getPaymentStatusMeta(b.paymentStatus);

        return (
          <div className="vbp-payment-stack">
            <Badge variant={bookingMeta.variant} pill>
              {bookingMeta.label}
            </Badge>
            {b.paymentStatus && paymentMeta.label !== bookingMeta.label && (
              <Badge variant={paymentMeta.variant} pill>
                {paymentMeta.label}
              </Badge>
            )}
            {!isMasked && b.depositDueDate && remaining > 0 && !['CANCELLED', 'REFUNDED'].includes(b.status) && (
              <span className="vbp-due-date">
                Son: {new Date(b.depositDueDate).toLocaleDateString('az-AZ')}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Əməliyyatlar',
      render: (b: Booking) => {
        const remaining = getRemainingAmount(b);
        const showBalanceLinkBtn =
          canExportAndManageBalance &&
          !b.isFinancialMasked &&
          remaining > 0 &&
          !['CANCELLED', 'REFUNDED'].includes(b.status);

        return (
          <div className="vbp-actions-row">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigate(`/bookings/${b.id}`)}
              title="Sifariş detalına keç"
            >
              <Eye size={14} />
              <span>Ətraflı</span>
            </Button>
            {showBalanceLinkBtn && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleSendBalanceReminder(b)}
                isLoading={sendingReminderId === b.id}
                title="Müştəriyə WhatsApp ilə Qalıq Ödəniş linki göndər"
                className="vendor-whatsapp-reminder-btn"
              >
                <Send size={13} />
                <span>{reminderSuccessId === b.id ? 'Göndərildi!' : 'Qalıq Linki'}</span>
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const card1Count = isGuide ? guideDerivedStats.last7DaysCount : stats.last7DaysCount;
  const card2Debt = isGuide ? guideDerivedStats.totalRemainingDebt : stats.totalRemainingDebt;
  const card2Count = isGuide ? guideDerivedStats.debtorBookingsCount : stats.debtorBookingsCount;
  const card3Tours = isGuide ? guideDerivedStats.upcoming7DaysToursCount : stats.upcoming7DaysToursCount;
  const card3Passengers = isGuide
    ? guideDerivedStats.upcoming7DaysPassengersCount
    : stats.upcoming7DaysPassengersCount;

  return (
    <div className="vendor-bookings-page">
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Sifarişlər</h1>
          <p className="vendor-page-subtitle">
            {isGuide
              ? 'Sizə təhkim olunmuş turların rezervasiyaları və qalıq borc nəzarəti'
              : 'Bütün rezervasiyalar, ödəniş statusları, qalıq borclar və sifariş idarəetməsi'}
          </p>
        </div>

        {canExportAndManageBalance && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportBookings}
            isLoading={exporting}
          >
            <Download size={16} />
            <span>Excel İxrac</span>
          </Button>
        )}
      </div>

      {/* 3 Summary Cards */}
      <div className="vendor-bookings-kpi-grid">
        <div className="vendor-booking-kpi-card">
          <div className="vendor-kpi-icon-wrap primary">
            <Ticket size={22} />
          </div>
          <div className="vendor-kpi-info">
            <span className="vendor-kpi-label">Son 7 günün sifarişləri</span>
            <strong className="vendor-kpi-val">{card1Count} sifariş</strong>
            <small className="vendor-kpi-sub">
              {isGuide
                ? 'Öz turlarınız üzrə aktiv qeydlər'
                : `${stats.last7DaysAmount} AZN cəmi məbləğ`}
            </small>
          </div>
        </div>

        <div className="vendor-booking-kpi-card">
          <div className="vendor-kpi-icon-wrap warning">
            <Wallet size={22} />
          </div>
          <div className="vendor-kpi-info">
            <span className="vendor-kpi-label">Qalıq borc</span>
            <strong className="vendor-kpi-val">{card2Debt} ₼</strong>
            <small className="vendor-kpi-sub">{card2Count} borclu sifariş</small>
          </div>
        </div>

        <div className="vendor-booking-kpi-card">
          <div className="vendor-kpi-icon-wrap info">
            <Calendar size={22} />
          </div>
          <div className="vendor-kpi-info">
            <span className="vendor-kpi-label">Yaxın 7 günün səfərləri</span>
            <strong className="vendor-kpi-val">{card3Tours} tur</strong>
            <small className="vendor-kpi-sub">{card3Passengers} sərnişin</small>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="vendor-bookings-filters-panel">
        <div className="vbp-filter-row">
          <div className="vbp-search-box">
            <Search size={16} className="vbp-search-icon" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Bilet №, müştəri adı, telefon və ya e-poçt..."
              className="vbp-filter-input"
            />
          </div>

          <div className="vbp-select-box">
            <Compass size={15} className="vbp-field-icon" />
            <select
              aria-label="Tur filtri"
              className="vbp-filter-select"
              value={selectedTourId}
              onChange={(e) => setSelectedTourId(e.target.value)}
            >
              <option value="">Bütün turlar</option>
              {tours.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                  {t.startDate ? ` (${new Date(t.startDate).toLocaleDateString('az-AZ')})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="vbp-date-group">
            <select
              aria-label="Tarix növü"
              className="vbp-date-type-select"
              value={dateType}
              onChange={(e) => setDateType(e.target.value as 'booking' | 'trip')}
            >
              <option value="booking">Sifariş tarixi</option>
              <option value="trip">Səfər tarixi</option>
            </select>
            <input
              type="date"
              aria-label="Başlanğıc tarixi"
              className="vbp-date-input"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
            />
            <span className="vbp-date-sep">—</span>
            <input
              type="date"
              aria-label="Son tarix"
              className="vbp-date-input"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
            />
          </div>
        </div>

        <div className="vbp-status-row">
          <div className="vendor-status-filter-pills" role="group" aria-label="Status filtri">
            <button
              type="button"
              className={`vendor-filter-pill ${statusFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => setStatusFilter('ALL')}
            >
              Hamısı
            </button>
            <button
              type="button"
              className={`vendor-filter-pill ${statusFilter === 'CONFIRMED' ? 'active' : ''}`}
              onClick={() => setStatusFilter('CONFIRMED')}
            >
              Təsdiqlənib
            </button>
            <button
              type="button"
              className={`vendor-filter-pill ${statusFilter === 'PENDING' ? 'active' : ''}`}
              onClick={() => setStatusFilter('PENDING')}
            >
              Ödəniş Gözləyən
            </button>
            <button
              type="button"
              className={`vendor-filter-pill ${statusFilter === 'PARTIALLY_PAID' ? 'active' : ''}`}
              onClick={() => setStatusFilter('PARTIALLY_PAID')}
            >
              Qismən Ödənilib
            </button>
            <button
              type="button"
              className={`vendor-filter-pill ${statusFilter === 'CANCELLED' ? 'active' : ''}`}
              onClick={() => setStatusFilter('CANCELLED')}
            >
              Ləğv edilib
            </button>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              className="vbp-reset-filters-btn"
              onClick={handleResetFilters}
            >
              <RotateCcw size={14} />
              <span>Filtrləri Sıfırla</span>
            </button>
          )}
        </div>
      </div>

      {/* Bookings Table */}
      <div className="vendor-bookings-content">
        <DataTable<Booking>
          columns={bookingColumns}
          data={bookings}
          isLoading={loading}
          pageSize={15}
          emptyMessage="Seçilmiş filtrlərə uyğun sifariş tapılmadı."
          headerActions={
            <div className="vbp-table-meta-bar">
              <Filter size={14} />
              <span>
                Cəmi göstərilən: <strong>{bookings.length}</strong> sifariş
              </span>
            </div>
          }
        />
      </div>
    </div>
  );
};
