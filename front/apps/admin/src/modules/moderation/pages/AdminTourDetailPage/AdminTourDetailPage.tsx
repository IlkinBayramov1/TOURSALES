import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Spinner, TourRouteMap, extractImageList, resolveMediaUrl } from '@toursales/ui';
import {
  buildForeignChronologicalTimeline,
  buildTourMapPoints,
  formatFlightDuration,
  getAzRegionLabel,
  getFlightDirectionLabel,
  getTourRouteRegionLabels,
  groupSeatsIntoLayoutRows,
  resolveVasContactUrl,
  resolveVehicleSpec,
  type ChronologicalTimelineEvent,
  type FlightSegment,
  type VehicleSeatLayout,
} from '@toursales/types';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  ExternalLink,
  Eye,
  Hotel,
  Lock,
  MapPin,
  Package,
  PauseCircle,
  Plane,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Star,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AdminBookingItem,
  AdminSeatCell,
  AdminTourDetailResponse,
  formatAdminTourDestination,
  formatTourPriceRange,
  getTourPriceRange,
  moderationApi,
  resolveAdminVehicleLabel,
} from '../../moderationApi';
import { AdminBookingDetailModal } from '../../components/AdminBookingDetailModal/AdminBookingDetailModal';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDate, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './AdminTourDetailPage.css';

type DetailTab = 'overview' | 'program' | 'bookings' | 'seats';

function formatFlightDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  return formatAzDate(trimmed);
}

function hasFlightSegmentData(seg?: FlightSegment | null): seg is FlightSegment {
  if (!seg) return false;
  return Boolean(
    seg.airline ||
      seg.flightNumber ||
      seg.departureDate ||
      seg.departureTime ||
      seg.arrivalTime ||
      (seg.durationMinutes && seg.durationMinutes > 0)
  );
}

export const AdminTourDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const toast = useAdminToast();
  const [detail, setDetail] = useState<AdminTourDetailResponse | null>(null);
  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);

  const [selectedBooking, setSelectedBooking] = useState<AdminBookingItem | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [pinnedSeat, setPinnedSeat] = useState<AdminSeatCell | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<AdminSeatCell | null>(null);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      setPinnedSeat(null);
      setHoveredSeat(null);
      const data = await moderationApi.getTourDetail(id);
      setDetail(data);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Tur detalları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleToggleStatus = async () => {
    if (!detail?.tour) return;
    const isCurrentlyActive = String(detail.tour.status || '').toLowerCase() === 'active';
    const nextStatus = isCurrentlyActive ? 'Inactive' : 'Active';
    try {
      setToggling(true);
      await moderationApi.updateTourStatus(detail.tour.id, nextStatus);
      toast.success(`"${detail.tour.title}" statusu yeniləndi.`);
      await loadDetail();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Status yenilənmədi.'));
    } finally {
      setToggling(false);
    }
  };

  if (loading) {
    return (
      <div className="atd-center-state">
        <Spinner size="lg" />
        <span>Tur məlumatları yüklənir...</span>
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="atd-error-state">
        <AlertCircle size={24} />
        <p>{error || 'Tur tapılmadı.'}</p>
        <div className="atd-error-actions">
          <Link to="/moderation" className="atd-back-btn">
            <ArrowLeft size={16} /> Siyahıya qayıt
          </Link>
          <Button variant="secondary" size="sm" onClick={loadDetail}>
            <RefreshCw size={14} /> Yenidən yoxla
          </Button>
        </div>
      </div>
    );
  }

  const { tour, bookings, manifest, seatMatrix, stats } = detail;
  const currency = tour.currency || 'AZN';
  const isActive = String(tour.status || '').toLowerCase() === 'active';
  const images = extractImageList(tour.images).map((img) => resolveMediaUrl(img)).filter(Boolean);
  const priceInfo = getTourPriceRange(tour);
  const headerRouteText = formatAdminTourDestination(tour);
  const rawCapacityHint =
    tour.busCapacity ?? seatMatrix?.busCapacity ?? tour.capacity ?? tour.maxParticipants;
  const spec = resolveVehicleSpec(tour.transportType || tour.busType, rawCapacityHint);
  const tourLayout: VehicleSeatLayout = tour.seatLayout || spec.seatLayout;
  const busCap = rawCapacityHint ?? spec.defaultCapacity;
  const matrixHoldCount =
    seatMatrix?.seats && seatMatrix.seats.length > 0
      ? seatMatrix.seats.filter((s) => Boolean(s.isVendorHold || (s.status as string) === 'VENDOR_HOLD')).length
      : undefined;
  const vendorHoldCount =
    seatMatrix?.vendorHoldCount ??
    tour.vendorHoldCount ??
    matrixHoldCount ??
    tour.vendorHoldSeats?.length ??
    0;
  const sellable =
    seatMatrix?.sellableCapacity ??
    tour.sellableCapacity ??
    Math.max(0, busCap - vendorHoldCount);
  const availableSeatsCount =
    seatMatrix?.availableSeats ??
    tour.availableSeats ??
    Math.max(0, sellable - (tour.soldSeats ?? 0));
  const tourVehicleName = resolveAdminVehicleLabel(
    tour.vehicleLabel,
    spec,
    busCap,
    sellable,
    true
  );
  const vendorHoldReasonMap = new Map(
    (tour.vendorHoldSeats || []).map((h) => [h.seatNumber, h.reason || 'Xidməti Yer'])
  );

  const matrixBusCap = seatMatrix?.busCapacity ?? seatMatrix?.totalSeats ?? busCap;
  const schematicSpec = resolveVehicleSpec(
    seatMatrix?.transportType || tour.transportType || tour.busType || seatMatrix?.busType,
    matrixBusCap
  );
  const schematicLayout: VehicleSeatLayout = seatMatrix?.seatLayout || tourLayout || schematicSpec.seatLayout;
  const schematicVehicleLabel = resolveAdminVehicleLabel(
    seatMatrix?.vehicleLabel || tour.vehicleLabel,
    schematicSpec,
    matrixBusCap,
    sellable,
    true
  );
  const schematicRows = seatMatrix?.seats ? groupSeatsIntoLayoutRows(seatMatrix.seats, schematicLayout) : [];
  const activeSeat = hoveredSeat || pinnedSeat;

  const resolveSeatMeta = (seat: AdminSeatCell) => {
    const isVendorHold = Boolean(seat.isVendorHold || (seat.status as string) === 'VENDOR_HOLD');
    const isBooked = seat.status === 'BOOKED' && !isVendorHold;
    const isLocked = seat.status === 'LOCKED' && !isVendorHold;
    const holdReason = seat.holdReason || vendorHoldReasonMap.get(seat.seatNumber) || null;
    const statusKey: 'AVAILABLE' | 'BOOKED' | 'VENDOR_HOLD' | 'LOCKED' = isVendorHold
      ? 'VENDOR_HOLD'
      : isBooked
        ? 'BOOKED'
        : isLocked
          ? 'LOCKED'
          : 'AVAILABLE';
    const cssClass = isVendorHold ? 'hold' : isBooked ? 'booked' : isLocked ? 'locked' : 'avail';
    const tooltip = isBooked
      ? seat.occupant
        ? `№${seat.seatNumber} · Satılıb — ${seat.occupant.fullName} (${seat.occupant.bookingId})${seat.occupant.phone ? ` · ${seat.occupant.phone}` : ''}`
        : `№${seat.seatNumber} · Satılıb`
      : isVendorHold
        ? `№${seat.seatNumber} · Xidməti / Bloklu yer — ${holdReason || 'Xidməti Yer'}`
        : isLocked
          ? `№${seat.seatNumber} · Müvəqqəti kilidli${holdReason ? ` (${holdReason})` : ''}`
          : `№${seat.seatNumber} · Boş yer (Satışa açıq)`;
    return { isVendorHold, isBooked, isLocked, holdReason, statusKey, cssClass, tooltip };
  };

  const handleSeatClick = (seat: AdminSeatCell) => {
    const meta = resolveSeatMeta(seat);
    if (meta.isBooked && seat.occupant?.bookingId) {
      setPinnedSeat(seat);
      const match = bookings.find((b) => b.id === seat.occupant?.bookingId) || null;
      setSelectedBooking(match);
      setSelectedBookingId(seat.occupant.bookingId);
      return;
    }
    setPinnedSeat((prev) => (prev?.seatNumber === seat.seatNumber ? null : seat));
  };
  const isForeign = tour.type === 'FOREIGN';
  const meetingPointText = (tour.meetingPoint || tour.meetingPointAddress || '').trim();
  const hasExplicitBus = Boolean(
    tour.transportType || tour.busType || tour.driverName || tour.busPlateNumber
  );
  const foreignCountries = isForeign
    ? getTourRouteRegionLabels({
        type: tour.type,
        destinationCountry: tour.destinationCountry,
        region: tour.region,
        additionalCountries: tour.additionalCountries,
        allCountries: tour.allCountries,
      })
    : [];
  const primaryCountry = foreignCountries[0] || tour.destinationCountry || tour.region || '';
  const additionalCountries = foreignCountries.slice(1);
  const flightDetails = tour.flightDetails;
  const hasOutboundFlight = hasFlightSegmentData(flightDetails?.outbound);
  const hasReturnFlight = hasFlightSegmentData(flightDetails?.return);
  const additionalFlights = (flightDetails?.additionalFlights || []).filter(hasFlightSegmentData);
  const hasAnyStructuredFlight =
    hasOutboundFlight || hasReturnFlight || additionalFlights.length > 0;
  const hotelOptions = tour.hotelOptions || [];
  const intercityTransfers = tour.intercityTransfers || [];
  const vasContactUrl = resolveVasContactUrl();
  const chronologicalTimeline: ChronologicalTimelineEvent[] = isForeign
    ? buildForeignChronologicalTimeline({
        startDate: tour.startDate,
        flightIncluded: tour.flightIncluded,
        flightDetails: tour.flightDetails,
        intercityTransfers: tour.intercityTransfers,
        itinerary: (tour.itinerary || []).map((step, idx) => {
          if (typeof step === 'object' && step !== null) {
            const rawDay = step.day !== undefined && step.day !== null ? Number(step.day) : idx + 1;
            return {
              id: step.id ? String(step.id) : `itin-${idx}`,
              day: Number.isFinite(rawDay) && rawDay > 0 ? rawDay : idx + 1,
              time: step.time ? String(step.time) : undefined,
              title: step.title ? String(step.title) : undefined,
              description: step.description
                ? String(step.description)
                : step.activities
                  ? String(step.activities)
                  : undefined,
            };
          }
          return {
            id: `itin-${idx}`,
            day: idx + 1,
            title: String(step),
          };
        }),
      })
    : [];

  const renderFlightSegmentCard = (
    seg: FlightSegment,
    kind: 'outbound' | 'return' | 'additional'
  ) => {
    const dirLabel =
      kind === 'outbound'
        ? 'Gediş Bileti'
        : kind === 'return'
          ? 'Dönüş Bileti'
          : getFlightDirectionLabel(seg.direction);
    const hasDifferentArrivalDate = Boolean(
      seg.arrivalDate && seg.arrivalDate !== seg.departureDate
    );
    const badgeVariant =
      kind === 'outbound' ? 'info' : kind === 'return' ? 'success' : 'warning';

    return (
      <div key={seg.id || `${kind}-${seg.direction}-${seg.departureTime}`} className="atd-flight-card">
        <div className="atd-flight-card-head">
          <div className="atd-flight-dir-wrap">
            <Badge variant={badgeVariant} size="sm">
              {dirLabel}
            </Badge>
            {kind === 'additional' && seg.label && (
              <span className="atd-flight-custom-label">{seg.label}</span>
            )}
          </div>
          {seg.durationMinutes > 0 && (
            <span className="atd-flight-duration">
              <Clock size={12} />
              <span>{formatFlightDuration(seg.durationMinutes)}</span>
            </span>
          )}
        </div>

        <div className="atd-flight-airline-row">
          <Plane size={14} className="atd-flight-icon" />
          <strong>{seg.airline || 'Aviaşirkət qeyd edilməyib'}</strong>
          {seg.flightNumber && <span className="atd-flight-number mono">{seg.flightNumber}</span>}
        </div>

        <div className="atd-flight-times-grid">
          <div className="atd-flight-time-box">
            <span className="atd-flight-time-label">Çıxma tarixi və saatı</span>
            <strong className="atd-flight-time-val">
              {formatFlightDate(seg.departureDate)}
              {seg.departureTime ? ` · ${seg.departureTime}` : ''}
            </strong>
          </div>
          <div className="atd-flight-time-box">
            <span className="atd-flight-time-label">Çatma saatı</span>
            <strong className="atd-flight-time-val">
              {seg.arrivalTime || '—'}
              {hasDifferentArrivalDate && (
                <span className="atd-flight-next-day">
                  ({formatFlightDate(seg.arrivalDate)})
                </span>
              )}
            </strong>
          </div>
        </div>

        {seg.notes && <div className="atd-flight-notes">{seg.notes}</div>}
      </div>
    );
  };

  const routeMapPoints = buildTourMapPoints({
    meetingPoint: tour.meetingPoint || tour.meetingPointAddress,
    meetingLat: tour.meetingLat ?? tour.meetingPointLat,
    meetingLng: tour.meetingLng ?? tour.meetingPointLng,
    regions: tour.regions,
    routeStops: tour.routeStops,
  });
  const exclusionsCard = (
    <div className="atd-card">
      <h3 className="atd-card-title">
        <XCircle size={16} color="#dc2626" /> Qiymətə Daxil Deyil ({tour.exclusions?.length || 0})
      </h3>
      {tour.exclusions && tour.exclusions.length > 0 ? (
        <ul className="atd-bullet-list no">
          {tour.exclusions.map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="atd-empty-inline">Məlumat əlavə edilməyib.</p>
      )}
    </div>
  );

  const hotelOptionsCard =
    isForeign && hotelOptions.length > 0 ? (
      <div className="atd-card">
        <h3 className="atd-card-title">
          <Hotel size={16} color="#0284c7" /> Hotellər & Qiymətlər ({hotelOptions.length})
        </h3>
        <div className="atd-hotels-grid">
          {hotelOptions.map((hotel, idx) => (
            <div key={hotel.id || `hotel-${idx}`} className="atd-hotel-card">
              <div className="atd-hotel-head">
                <div className="atd-hotel-title-wrap">
                  <strong className="atd-hotel-name">{hotel.hotelName || `Otel #${idx + 1}`}</strong>
                  {hotel.hotelCategory && (
                    <Badge variant="warning" size="sm">
                      <Star size={11} /> {hotel.hotelCategory}
                    </Badge>
                  )}
                </div>
                <strong className="atd-hotel-price">{formatCurrency(hotel.price, currency)}</strong>
              </div>
              {hotel.mealPlan && (
                <div className="atd-hotel-meal">
                  <span>Qidalanma:</span>
                  <strong>{hotel.mealPlan}</strong>
                </div>
              )}
              {hotel.notes && <div className="atd-hotel-notes">{hotel.notes}</div>}
            </div>
          ))}
        </div>
      </div>
    ) : null;

  const intercityTransfersCard =
    isForeign && intercityTransfers.length > 0 ? (
      <div className="atd-card">
        <h3 className="atd-card-title">
          <Bus size={16} color="#059669" /> Şəhərlərarası Transferlər ({intercityTransfers.length})
        </h3>
        <div className="atd-transfers-list">
          {intercityTransfers.map((tr, idx) => (
            <div key={tr.id || `transfer-${idx}`} className="atd-transfer-row">
              <div className="atd-transfer-main">
                <div className="atd-transfer-route">
                  <MapPin size={14} className="atd-transfer-pin" />
                  <strong>{tr.fromLocation || '—'}</strong>
                  <ArrowRight size={14} className="atd-transfer-arrow" />
                  <strong>{tr.toLocation || '—'}</strong>
                </div>
                {tr.transportType && (
                  <Badge variant="success" size="sm">
                    {tr.transportType}
                  </Badge>
                )}
              </div>
              <div className="atd-transfer-meta">
                <span>
                  <Calendar size={12} /> {formatFlightDate(tr.transferDate)}
                </span>
                {tr.transferTime && (
                  <span>
                    <Clock size={12} /> {tr.transferTime}
                  </span>
                )}
              </div>
              {tr.notes && <div className="atd-transfer-notes">{tr.notes}</div>}
            </div>
          ))}
        </div>
      </div>
    ) : null;

  const chronologicalTimelineCard =
    isForeign && chronologicalTimeline.length > 0 ? (
      <div className="atd-card">
        <h3 className="atd-card-title">
          <Clock size={16} color="#2563eb" /> Xronoloji Səyahət Ardıcıllığı ({chronologicalTimeline.length})
        </h3>
        <div className="atd-timeline-list">
          {chronologicalTimeline.map((ev) => {
            const kindLabel =
              ev.kind === 'FLIGHT' ? 'Uçuş' : ev.kind === 'TRANSFER' ? 'Transfer' : 'Proqram';
            const kindVariant =
              ev.kind === 'FLIGHT' ? 'info' : ev.kind === 'TRANSFER' ? 'success' : 'neutral';
            return (
              <div key={ev.id} className={`atd-timeline-item kind-${ev.kind.toLowerCase()}`}>
                <div className="atd-timeline-datetime">
                  <span className="atd-timeline-date">
                    {ev.dateYmd ? formatFlightDate(ev.dateYmd) : 'Tarix yoxdur'}
                  </span>
                  {ev.timeHHmm && <span className="atd-timeline-time">{ev.timeHHmm}</span>}
                </div>
                <div className="atd-timeline-body">
                  <div className="atd-timeline-badges">
                    <Badge variant={kindVariant} size="sm">
                      {ev.kind === 'FLIGHT' ? (
                        <Plane size={11} />
                      ) : ev.kind === 'TRANSFER' ? (
                        <Bus size={11} />
                      ) : (
                        <Compass size={11} />
                      )}
                      <span>{kindLabel}</span>
                    </Badge>
                    {ev.badgeText && <span className="atd-timeline-subbadge">{ev.badgeText}</span>}
                    {ev.durationText && (
                      <span className="atd-timeline-duration">
                        <Clock size={11} /> {ev.durationText}
                      </span>
                    )}
                  </div>
                  <div className="atd-timeline-title">{ev.title}</div>
                  {ev.subtitle && <div className="atd-timeline-subtitle">{ev.subtitle}</div>}
                  {ev.notes && <div className="atd-timeline-notes">{ev.notes}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    ) : null;

  return (
    <div className="admin-tour-detail-page">
      {/* Header */}
      <div className="atd-header">
        <div className="atd-header-left">
          <Link to="/moderation" className="atd-back-link">
            <ArrowLeft size={16} />
            <span>Turlar & Rezervasiya</span>
          </Link>
          <div className="atd-title-row">
            <Badge variant={tour.type === 'FOREIGN' ? 'info' : 'success'}>
              {tour.type === 'FOREIGN' ? 'Xarici Tur' : 'Daxili Tur'}
            </Badge>
            <h1>{tour.title}</h1>
            <Badge variant={isActive ? 'success' : 'neutral'}>{isActive ? 'Aktiv' : 'Deaktiv'}</Badge>
          </div>
          <div className="atd-subtitle">
            <span>Kod: <strong className="mono">{tour.id}</strong></span>
            <span>·</span>
            <span>İstiqamət: <strong>{headerRouteText}</strong></span>
            <span>·</span>
            <span>Tarix: <strong>{formatAzDate(tour.startDate)}</strong>{tour.endDate ? ` — ${formatAzDate(tour.endDate)}` : ''}</span>
          </div>
        </div>

        <div className="atd-header-actions">
          <Button
            variant={isActive ? 'secondary' : 'primary'}
            isLoading={toggling}
            onClick={handleToggleStatus}
          >
            {isActive ? <PauseCircle size={16} /> : <PlayCircle size={16} />}
            <span>{isActive ? 'Turu Deaktiv Et' : 'Turu Aktiv Et'}</span>
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="atd-kpi-grid">
        <div className="atd-kpi-card">
          <div className="atd-kpi-label">Tutum & Oturacaqlar</div>
          <div className="atd-kpi-val">
            {tour.soldSeats ?? 0} / {sellable} satılıb
          </div>
          <div className="atd-kpi-sub">
            Boş: <strong>{availableSeatsCount}</strong> · Ümumi avtobus: {busCap}
            {vendorHoldCount > 0 && ` · Xidməti: ${vendorHoldCount}`}
          </div>
        </div>

        <div className="atd-kpi-card">
          <div className="atd-kpi-label">Qiymət & Ödəniş Şərtləri</div>
          <div className="atd-kpi-val">
            {priceInfo.isPackages
              ? formatTourPriceRange(priceInfo.min, priceInfo.max, currency)
              : formatCurrency(tour.price, currency)}
          </div>
          <div className="atd-kpi-sub">
            {priceInfo.isPackages ? (
              <>
                <strong>{priceInfo.packageCount} paket</strong> ·{' '}
              </>
            ) : tour.dynamicPrice && tour.dynamicPrice !== tour.price ? (
              `Dinamik: ${formatCurrency(tour.dynamicPrice, currency)} · `
            ) : null}
            {tour.allowDeposit ? `Depozit: ${tour.depositPercentage ?? 30}%` : 'Yalnız tam ödəniş'}
            {tour.allowInstallments ? ` · Taksit (${tour.maxInstallmentMonths || 12} ay)` : ''}
          </div>
        </div>

        <div className="atd-kpi-card">
          <div className="atd-kpi-label">Rezervasiyalar & Minik</div>
          <div className="atd-kpi-val">{stats.totalBookingsCount} sifariş</div>
          <div className="atd-kpi-sub">
            Təsdiqli: <strong>{stats.confirmedCount}</strong> · Gözləyən: {stats.pendingCount} · Ləğv: {stats.cancelledCount} · Minik: <strong>{stats.checkedInPassengers}/{stats.totalConfirmedPassengers}</strong>
          </div>
        </div>

        <div className="atd-kpi-card highlight">
          <div className="atd-kpi-label">Maliyyə Dövrüyyəsi</div>
          <div className="atd-kpi-val">{formatCurrency(stats.totalRevenue, currency)}</div>
          <div className="atd-kpi-sub">
            Ödənilib: <strong>{formatCurrency(stats.paidTotal, currency)}</strong> · Qalıq: <strong>{formatCurrency(stats.remainingTotal, currency)}</strong>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="atd-tabs">
        <button
          type="button"
          className={`atd-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          Ümumi İcmal & Logistika
        </button>
        <button
          type="button"
          className={`atd-tab-btn ${activeTab === 'program' ? 'active' : ''}`}
          onClick={() => setActiveTab('program')}
        >
          Proqram, Xidmətlər & Otel
        </button>
        <button
          type="button"
          className={`atd-tab-btn ${activeTab === 'bookings' ? 'active' : ''}`}
          onClick={() => setActiveTab('bookings')}
        >
          Rezervasiyalar ({bookings.length}) & Manifest ({manifest.length})
        </button>
        <button
          type="button"
          className={`atd-tab-btn ${activeTab === 'seats' ? 'active' : ''}`}
          onClick={() => setActiveTab('seats')}
        >
          Oturacaq Planı ({seatMatrix || tour.busCapacity ? (vendorHoldCount > 0 ? `${sellable} / ${matrixBusCap}` : matrixBusCap) : 0} yer)
        </button>
      </div>

      {/* Tab 1: Overview & Logistics */}
      {activeTab === 'overview' && (
        <div className="atd-tab-content">
          {images.length > 0 && (
            <div className="atd-card">
              <h3 className="atd-card-title">Tur Şəkilləri ({images.length})</h3>
              <div className="atd-gallery-grid">
                {images.map((src, i) => (
                  <img
                    key={`${src}-${i}`}
                    src={src}
                    alt={`${tour.title} ${i + 1}`}
                    className="atd-gallery-img"
                  />
                ))}
              </div>
            </div>
          )}

          <div className="atd-two-col">
            <div className="atd-card">
              <h3 className="atd-card-title">
                <Building2 size={16} /> Turizm Agentliyi
              </h3>
              <div className="atd-kv-list">
                <div className="atd-kv">
                  <span>Şirkət:</span>
                  {tour.company?.id ? (
                    <Link to={`/companies/${tour.company.id}`} className="atd-link">
                      {tour.company.name || tour.company.legalName} <ExternalLink size={12} />
                    </Link>
                  ) : (
                    <strong>{tour.companyName || '—'}</strong>
                  )}
                </div>
                <div className="atd-kv"><span>VÖEN:</span><strong className="mono">{tour.company?.voen || '—'}</strong></div>
                <div className="atd-kv"><span>Telefon:</span><strong>{tour.company?.phoneNumber || '—'}</strong></div>
                <div className="atd-kv"><span>E-poçt:</span><strong>{tour.company?.email || '—'}</strong></div>
                <div className="atd-kv"><span>Şəhər / Reytinq:</span><strong>{tour.company?.city || '—'} · ⭐ {tour.company?.rating ?? 0}</strong></div>
              </div>
            </div>

            <div className="atd-card">
              <h3 className="atd-card-title">
                {isForeign && !hasExplicitBus ? <Plane size={16} /> : <Bus size={16} />}
                <span>
                  {isForeign ? 'Nəqliyyat, Bələdçi & Ölkələr' : 'Nəqliyyat, Bələdçi & Toplanış'}
                </span>
              </h3>
              <div className="atd-kv-list">
                {isForeign && (
                  <div className="atd-kv atd-kv-countries">
                    <span>İstiqamət Ölkələri:</span>
                    <div className="atd-country-pills">
                      {primaryCountry ? (
                        <span className="atd-country-pill primary" title="Əsas ölkə">
                          <span className="atd-country-role">Əsas:</span> {primaryCountry}
                        </span>
                      ) : (
                        <strong>—</strong>
                      )}
                      {additionalCountries.map((country) => (
                        <span key={country} className="atd-country-pill extra" title="Əlavə ölkə">
                          <span className="atd-country-role">Əlavə:</span> {country}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="atd-kv">
                  <span>Nəqliyyat növü:</span>
                  {tour.flightIncluded && !hasExplicitBus ? (
                    <strong className="atd-kv-vehicle">
                      <Badge variant="info" size="sm">
                        <Plane size={12} /> Aviabilet / Uçuş
                      </Badge>
                    </strong>
                  ) : (
                    <strong className="atd-kv-vehicle">
                      <span>{tourVehicleName}</span>
                      <Badge variant="info" size="sm">
                        {tourLayout.code}
                      </Badge>
                      {tour.flightIncluded && (
                        <Badge variant="info" size="sm">
                          <Plane size={12} /> Aviabilet / Uçuş
                        </Badge>
                      )}
                    </strong>
                  )}
                </div>

                {vendorHoldCount > 0 && (!isForeign || hasExplicitBus || Boolean(seatMatrix)) && (
                  <div className="atd-kv">
                    <span>Oturacaq Tutumu:</span>
                    <strong className="atd-kv-vehicle">
                      <span>{sellable} satış / {busCap} fiziki</span>
                      <Badge variant="warning" size="sm">
                        +{vendorHoldCount} bloklu
                      </Badge>
                    </strong>
                  </div>
                )}

                <div className="atd-kv">
                  <span>Təyin Edilmiş Bələdçi:</span>
                  <strong>
                    {tour.guide?.name || 'Təyin edilməyib'}
                    {tour.guide?.phoneNumber ? ` (${tour.guide.phoneNumber})` : ''}
                  </strong>
                </div>

                {(!isForeign || hasExplicitBus) && (
                  <>
                    <div className="atd-kv">
                      <span>Sürücü:</span>
                      <strong>
                        {tour.driverName || '—'}
                        {tour.driverPhone ? ` (${tour.driverPhone})` : ''}
                      </strong>
                    </div>
                    <div className="atd-kv">
                      <span>Avtobus Nömrəsi:</span>
                      <strong className="mono">{tour.busPlateNumber || '—'}</strong>
                    </div>
                  </>
                )}

                {(!isForeign || Boolean(meetingPointText)) && (
                  <div className="atd-kv">
                    <span>Toplanış Məntəqəsi:</span>
                    <strong>
                      <MapPin size={12} /> {meetingPointText || '—'}
                    </strong>
                  </div>
                )}

                {(!isForeign || Boolean(tour.departureNotes)) && (
                  <div className="atd-kv">
                    <span>Çıxış Qeydləri:</span>
                    <strong>{tour.departureNotes || '—'}</strong>
                  </div>
                )}

                {isForeign && (
                  <div className="atd-kv">
                    <span>Pasport / Viza:</span>
                    <strong>
                      <span>{tour.passportVisaRequired ? 'Tələb olunur' : 'Tələb olunmur'}</span>
                      {tour.passportVisaRequired && (
                        <a
                          href={vasContactUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="atd-vas-link"
                        >
                          VAS Contact <ExternalLink size={11} />
                        </a>
                      )}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          </div>

          {(hasAnyStructuredFlight || (isForeign && tour.flightIncluded)) && (
            <div className="atd-card">
              <h3 className="atd-card-title">
                <Plane size={16} color="#2563eb" /> Uçuş Detalları (Gediş, Dönüş & Əlavə Reyslər)
              </h3>
              {hasAnyStructuredFlight ? (
                <div className="atd-flights-section">
                  {(hasOutboundFlight || hasReturnFlight) && (
                    <div className="atd-flights-grid">
                      {hasOutboundFlight &&
                        flightDetails?.outbound &&
                        renderFlightSegmentCard(flightDetails.outbound, 'outbound')}
                      {hasReturnFlight &&
                        flightDetails?.return &&
                        renderFlightSegmentCard(flightDetails.return, 'return')}
                    </div>
                  )}

                  {additionalFlights.length > 0 && (
                    <div className="atd-additional-flights">
                      <div className="atd-flights-subhead">
                        Əlavə / Alternativ Uçuşlar ({additionalFlights.length})
                      </div>
                      <div className="atd-flights-grid">
                        {additionalFlights.map((seg) => renderFlightSegmentCard(seg, 'additional'))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <p className="atd-empty-inline">
                  Uçuş bu tura daxildir, lakin detallı reys cədvəli əlavə edilməyib.
                </p>
              )}
            </div>
          )}

          {hotelOptionsCard}
          {intercityTransfersCard}
          {chronologicalTimelineCard}

          {routeMapPoints.length > 0 && (
            <TourRouteMap
              points={routeMapPoints}
              fallbackAddress={tour.meetingPoint || tour.meetingPointAddress}
              height={260}
              showCoordinates={true}
              className="atd-route-map"
            />
          )}

          {tour.description && (
            <div className="atd-card">
              <h3 className="atd-card-title">
                <Compass size={16} /> Tur Haqqında Təsvir
              </h3>
              <p className="atd-desc-text">{tour.description}</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Program, Inclusions & Hotel */}
      {activeTab === 'program' && (
        <div className="atd-tab-content">
          <div className="atd-card">
            <h3 className="atd-card-title">
              <Hotel size={16} /> Yerləşmə, Nəqliyyat & Sənəd Tələbləri
            </h3>
            <div className="atd-meta-pills">
              <div className="atd-meta-box">
                <span>Otel:</span>
                <strong>
                  {tour.hotelName
                    ? `${tour.hotelName}${tour.hotelCategory ? ` (${tour.hotelCategory})` : ''}`
                    : hotelOptions.length > 0
                      ? `${hotelOptions.length} otel seçimi`
                      : 'Qeyd edilməyib'}
                </strong>
              </div>
              <div className="atd-meta-box">
                <span><Plane size={13} /> Uçuş Daxildirmi:</span>
                <strong>{tour.flightIncluded ? 'Bəli' : 'Xeyr (Quru/Avtobus)'}</strong>
              </div>
              <div className="atd-meta-box">
                <span><ShieldCheck size={13} /> Pasport / Viza:</span>
                <strong className="atd-visa-val-row">
                  <span>{tour.passportVisaRequired ? 'Tələb olunur' : 'Tələb olunmur'}</span>
                  {tour.passportVisaRequired && (
                    <a
                      href={vasContactUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="atd-vas-link"
                    >
                      VAS Contact <ExternalLink size={11} />
                    </a>
                  )}
                </strong>
              </div>
              <div className="atd-meta-box">
                <span><Calendar size={13} /> Müddət:</span>
                <strong>{tour.durationDays || 1} gün</strong>
              </div>
              {tour.mealPlan && (
                <div className="atd-meta-box">
                  <span>Qidalanma:</span>
                  <strong>{tour.mealPlan}</strong>
                </div>
              )}
            </div>
          </div>

          {hotelOptionsCard}
          {intercityTransfersCard}
          {chronologicalTimelineCard}

          {hasAnyStructuredFlight && (
            <div className="atd-card">
              <h3 className="atd-card-title">
                <Plane size={16} color="#2563eb" /> Uçuş Detalları (Gediş, Dönüş & Əlavə Reyslər)
              </h3>
              <div className="atd-flights-compact-list">
                {[
                  ...(hasOutboundFlight && flightDetails?.outbound
                    ? [{ seg: flightDetails.outbound, kind: 'outbound' as const }]
                    : []),
                  ...(hasReturnFlight && flightDetails?.return
                    ? [{ seg: flightDetails.return, kind: 'return' as const }]
                    : []),
                  ...additionalFlights.map((seg) => ({ seg, kind: 'additional' as const })),
                ].map(({ seg, kind }) => {
                  const dirLabel =
                    kind === 'outbound'
                      ? 'Gediş Bileti'
                      : kind === 'return'
                        ? 'Dönüş Bileti'
                        : getFlightDirectionLabel(seg.direction);
                  const hasDiffArrival = Boolean(
                    seg.arrivalDate && seg.arrivalDate !== seg.departureDate
                  );
                  return (
                    <div
                      key={seg.id || `${kind}-${seg.direction}-${seg.departureTime}`}
                      className="atd-flight-compact-row"
                    >
                      <div className="atd-flight-compact-left">
                        <Badge
                          variant={kind === 'outbound' ? 'info' : kind === 'return' ? 'success' : 'warning'}
                          size="sm"
                        >
                          {dirLabel}
                        </Badge>
                        {kind === 'additional' && seg.label && (
                          <span className="atd-flight-custom-label">{seg.label}</span>
                        )}
                        <strong>{seg.airline || '—'}</strong>
                        {seg.flightNumber && (
                          <span className="atd-flight-number mono">{seg.flightNumber}</span>
                        )}
                      </div>
                      <div className="atd-flight-compact-right">
                        <span>
                          {formatFlightDate(seg.departureDate)}
                          {seg.departureTime ? ` ${seg.departureTime}` : ''}
                          {' → '}
                          {seg.arrivalTime || '—'}
                          {hasDiffArrival ? ` (${formatFlightDate(seg.arrivalDate)})` : ''}
                        </span>
                        {seg.durationMinutes > 0 && (
                          <span className="atd-flight-duration">
                            <Clock size={12} />
                            <span>{formatFlightDuration(seg.durationMinutes)}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {priceInfo.isPackages ? (
            <>
              <div className="atd-card">
                <h3 className="atd-card-title">
                  <Package size={16} color="#1d4ed8" /> Tur Paketləri & Daxil Olan Xidmətlər ({priceInfo.packages.length})
                </h3>
                <div className="atd-packages-grid">
                  {priceInfo.packages.map((pkg, idx) => {
                    const effectivePrice = pkg.dynamicPrice ?? pkg.price;
                    const hasDynamicDiff =
                      pkg.dynamicPrice !== undefined &&
                      pkg.dynamicPrice !== null &&
                      pkg.dynamicPrice !== pkg.price;
                    return (
                      <div key={pkg.id || `${pkg.name}-${idx}`} className="atd-package-card">
                        <div className="atd-package-head">
                          <div className="atd-package-name">{pkg.name || `Paket ${idx + 1}`}</div>
                          <div className="atd-package-price-wrap">
                            <strong className="atd-package-price">
                              {formatCurrency(effectivePrice, currency)}
                            </strong>
                            {hasDynamicDiff && (
                              <span className="atd-package-base-price">
                                {formatCurrency(pkg.price, currency)}
                              </span>
                            )}
                          </div>
                        </div>
                        {pkg.inclusions && pkg.inclusions.length > 0 ? (
                          <ul className="atd-bullet-list ok">
                            {pkg.inclusions.map((item, i) => (
                              <li key={i}>{item}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="atd-empty-inline">Xidmət siyahısı əlavə edilməyib.</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {exclusionsCard}
            </>
          ) : (
            <div className="atd-two-col">
              <div className="atd-card">
                <h3 className="atd-card-title">
                  <CheckCircle2 size={16} color="#059669" /> Qiymətə Daxildir ({tour.inclusions?.length || 0})
                </h3>
                {tour.inclusions && tour.inclusions.length > 0 ? (
                  <ul className="atd-bullet-list ok">
                    {tour.inclusions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="atd-empty-inline">Məlumat əlavə edilməyib.</p>
                )}
              </div>

              {exclusionsCard}
            </div>
          )}

          <div className="atd-card">
            <h3 className="atd-card-title">Günlük Marşrut Proqramı ({tour.itinerary?.length || 0})</h3>
            {tour.itinerary && tour.itinerary.length > 0 ? (
              <div className="atd-itinerary-list">
                {tour.itinerary.map((step: any, idx: number) => {
                  const isObj = typeof step === 'object' && step !== null;
                  const stepTime = isObj && step.time ? String(step.time).trim() : '';
                  const stepRegionName = isObj
                    ? String(step.regionName || (step.regionCode ? getAzRegionLabel(step.regionCode) : '')).trim()
                    : '';
                  const stepDay =
                    isObj && step.day !== undefined && step.day !== null && String(step.day).trim() !== ''
                      ? String(step.day).trim()
                      : '';
                  const dayLabel = stepDay
                    ? /^\d+$/.test(stepDay)
                      ? `Gün ${stepDay}`
                      : stepDay
                    : `Gün ${idx + 1}`;
                  const rawTitle = isObj ? String(step.title || '').trim() : '';
                  const heading = isObj ? rawTitle || dayLabel : `Mərhələ ${idx + 1}`;
                  const desc = isObj ? String(step.description || step.activities || '').trim() : String(step);
                  const showDayBadge = Boolean(isObj && stepDay && rawTitle);

                  return (
                    <div key={isObj && step.id ? step.id : idx} className="atd-itinerary-step">
                      <div className="atd-step-num">{idx + 1}</div>
                      <div className="atd-step-body">
                        {(showDayBadge || stepTime || stepRegionName) && (
                          <div className="atd-step-meta">
                            {showDayBadge && <span className="atd-step-day-badge">{dayLabel}</span>}
                            {stepTime && (
                              <span className="atd-step-time">
                                <Clock size={12} />
                                <span>{stepTime}</span>
                              </span>
                            )}
                            {stepRegionName && (
                              <span className="atd-step-region-badge">
                                <MapPin size={12} />
                                <span>{stepRegionName}</span>
                              </span>
                            )}
                          </div>
                        )}
                        <div className="atd-step-title">{heading}</div>
                        {desc && <div className="atd-step-desc">{desc}</div>}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="atd-empty-inline">Proqram daxil edilməyib.</p>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Reservations & Manifest */}
      {activeTab === 'bookings' && (
        <div className="atd-tab-content">
          {/* A) All Bookings for this Tour */}
          <div className="atd-card">
            <h3 className="atd-card-title">
              <CreditCard size={16} /> Turun Bütün Rezervasiyaları ({bookings.length})
            </h3>
            {bookings.length === 0 ? (
              <p className="atd-empty-inline">Bu tur üçün hələ rezervasiya yoxdur.</p>
            ) : (
              <div className="atd-table-wrap">
                <table className="atd-table">
                  <thead>
                    <tr>
                      <th>Kod</th>
                      <th>Alıcı & Sərnişin Adları</th>
                      <th>Oturacaqlar</th>
                      <th>Məbləğ / Ödənilmiş</th>
                      <th>Status</th>
                      <th>Tarix</th>
                      <th style={{ textAlign: 'right' }}>Detal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => {
                      const buyerName =
                        [b.passengerName, b.passengerSurname].filter(Boolean).join(' ').trim() ||
                        b.user?.name ||
                        'Müştəri';
                      const passNames = (b.passengers || []).map((p) => p.fullName).filter(Boolean);
                      const seatsList = b.busSeatNumber
                        ? b.busSeatNumber.split(',').map((s) => s.trim()).filter(Boolean)
                        : [];
                      const st = String(b.status || '').toUpperCase();

                      return (
                        <tr key={b.id}>
                          <td className="mono" style={{ fontWeight: 700, color: '#1d4ed8' }}>{b.id}</td>
                          <td>
                            <div style={{ fontWeight: 700 }}>
                              {b.user?.id ? (
                                <Link to={`/users/${b.user.id}`} className="atd-link">{buyerName}</Link>
                              ) : (
                                buyerName
                              )}
                            </div>
                            <div className="atd-sub-line">{b.contactNumber || b.contactEmail || '—'}</div>
                            {passNames.length > 0 && (
                              <div className="atd-pass-names">
                                Sərnişinlər: {passNames.join(', ')}
                              </div>
                            )}
                          </td>
                          <td>
                            {seatsList.length > 0 ? (
                              <div className="atd-seat-chips">
                                {seatsList.map((s) => (
                                  <span key={s} className="atd-seat-chip">#{s}</span>
                                ))}
                              </div>
                            ) : (
                              <span>{b.seats} yer</span>
                            )}
                          </td>
                          <td>
                            <strong>{formatCurrency(b.totalPrice, currency)}</strong>
                            {b.packageName && (
                              <div style={{ marginTop: '0.2rem' }}>
                                <Badge variant="info" size="sm">{b.packageName}</Badge>
                              </div>
                            )}
                            <div className="atd-sub-line">
                              Ödənilib: {formatCurrency(b.paidAmount, currency)}
                              {b.remainingAmount > 0 ? ` · Qalıq: ${formatCurrency(b.remainingAmount, currency)}` : ''}
                            </div>
                          </td>
                          <td>
                            <Badge
                              variant={
                                st === 'CONFIRMED'
                                  ? 'success'
                                  : st === 'CANCELLED'
                                    ? 'error'
                                    : st === 'PARTIALLY_PAID'
                                      ? 'warning'
                                      : 'neutral'
                              }
                            >
                              {st}
                            </Badge>
                          </td>
                          <td>{formatAzDate(b.createdAt)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                setSelectedBooking(b);
                                setSelectedBookingId(b.id);
                              }}
                            >
                              <Eye size={14} /> Bax
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* B) Passenger Manifest (Seat-by-Seat) */}
          <div className="atd-card">
            <h3 className="atd-card-title">
              <Users size={16} /> Sərnişin & Xidməti Yer Manifesti ({manifest.length})
            </h3>
            {manifest.length === 0 ? (
              <p className="atd-empty-inline">Manifest boşdur.</p>
            ) : (
              <div className="atd-table-wrap">
                <table className="atd-table">
                  <thead>
                    <tr>
                      <th>Yer №</th>
                      <th>Sərnişin / Qeyd</th>
                      <th>Telefon</th>
                      <th>FİN / Pasport</th>
                      <th>Rezervasiya</th>
                      <th>Minik</th>
                    </tr>
                  </thead>
                  <tbody>
                    {manifest.map((row, idx) => (
                      <tr key={`${row.seatNumber}-${row.bookingId || 'hold'}-${idx}`}>
                        <td>
                          <span className={`atd-seat-chip ${row.isVendorHold ? 'hold' : ''}`}>
                            №{row.seatNumber}
                          </span>
                        </td>
                        <td>
                          <strong>{row.fullName}</strong>
                        </td>
                        <td>{row.phone || '—'}</td>
                        <td className="mono">{row.finCode || '—'}</td>
                        <td>
                          {row.isVendorHold ? (
                            <Badge variant="warning">Xidməti Yer</Badge>
                          ) : row.bookingId ? (
                            <button
                              type="button"
                              className="atd-inline-link-btn mono"
                              onClick={() => {
                                const match = bookings.find((b) => b.id === row.bookingId) || null;
                                setSelectedBooking(match);
                                setSelectedBookingId(row.bookingId || null);
                              }}
                            >
                              {row.bookingId}
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>
                          {row.isVendorHold ? (
                            <span className="atd-muted">Operator</span>
                          ) : (
                            <Badge variant={row.isCheckedIn ? 'success' : 'neutral'}>
                              {row.isCheckedIn ? 'Mindirilib' : 'Gözləyir'}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Bus Seat Matrix */}
      {activeTab === 'seats' && (
        <div className="atd-tab-content">
          <div className="atd-card">
            <div className="atd-seat-legend-row">
              <div className="atd-seat-heading-wrap">
                <h3 className="atd-card-title" style={{ marginBottom: 0 }}>
                  <User size={16} /> Oturacaq Planı ({seatMatrix ? matrixBusCap : (tour.busCapacity ?? 0)} yer · Boş: {availableSeatsCount})
                </h3>
                <Badge variant="info" size="sm">
                  {schematicLayout.code} · {schematicLayout.label}
                </Badge>
                {vendorHoldCount > 0 && (
                  <span className="atd-seat-capacity-note">
                    {sellable} satış / {matrixBusCap} fiziki · +{vendorHoldCount} bloklu
                  </span>
                )}
              </div>
              <div className="atd-legend">
                <span><i className="dot avail" /> Boş</span>
                <span><i className="dot booked" /> Satılıb</span>
                <span><i className="dot hold" /> Xidməti Yer</span>
                <span><i className="dot locked" /> Kilidli</span>
              </div>
            </div>

            {seatMatrix && seatMatrix.seats.length > 0 ? (
              <div className="atd-seat-layout-split">
                {/* Visual Bus Schematic */}
                <div className="atd-bus-schematic-wrap">
                  <div className="atd-bus-chassis">
                    <div className="atd-bus-front">
                      <div className="atd-bus-windshield">
                        <Bus size={14} />
                        <span>{schematicVehicleLabel}</span>
                        <span className="atd-bus-layout-pill">{schematicLayout.code}</span>
                      </div>
                      <div className="atd-bus-driver-row">
                        <div className="atd-bus-driver-seat" title="Driver / Sürücü kabinəsi">
                          <User size={13} />
                          <span>Driver{tour.driverName ? ` · ${tour.driverName}` : ''}</span>
                        </div>
                        <div className="atd-bus-door-badge">Ön Qapı</div>
                      </div>
                    </div>

                    <div className="atd-bus-interior">
                      <div
                        className="atd-bus-aisle-guide"
                        style={{
                          gridTemplateColumns: `minmax(0, ${schematicLayout.leftCols}fr) 44px minmax(0, ${schematicLayout.rightCols}fr)`,
                        }}
                      >
                        <span>Sol</span>
                        <span className="atd-aisle-pill">Dəhliz</span>
                        <span>Sağ</span>
                      </div>

                      <div className="atd-bus-rows">
                        {schematicRows.map((row) => {
                          const renderBusSeat = (s: AdminSeatCell) => {
                            const meta = resolveSeatMeta(s);
                            const isSelected = activeSeat?.seatNumber === s.seatNumber;
                            const shortLabel = meta.isBooked
                              ? s.occupant?.fullName || 'Satılıb'
                              : meta.isVendorHold
                                ? meta.holdReason || 'Xidməti'
                                : meta.isLocked
                                  ? 'Kilidli'
                                  : 'Boş';

                            return (
                              <button
                                type="button"
                                key={s.seatNumber}
                                className={`atd-bus-seat ${meta.cssClass} ${isSelected ? 'selected' : ''}`}
                                title={meta.tooltip}
                                onMouseEnter={() => setHoveredSeat(s)}
                                onMouseLeave={() =>
                                  setHoveredSeat((prev) => (prev?.seatNumber === s.seatNumber ? null : prev))
                                }
                                onClick={() => handleSeatClick(s)}
                              >
                                <div className="atd-bus-seat-top">
                                  <span className="atd-bus-seat-num">№{s.seatNumber}</span>
                                  {meta.isBooked ? (
                                    <Users size={11} />
                                  ) : meta.isVendorHold ? (
                                    <ShieldCheck size={11} />
                                  ) : meta.isLocked ? (
                                    <Lock size={11} />
                                  ) : (
                                    <CheckCircle2 size={11} />
                                  )}
                                </div>
                                <span className="atd-bus-seat-label">{shortLabel}</span>
                                {s.occupant?.isCheckedIn && (
                                  <span className="atd-bus-seat-checkin" title="Mindirilib" />
                                )}
                              </button>
                            );
                          };

                          return (
                            <div
                              key={row.rowNumber}
                              className="atd-bus-row"
                              style={{
                                gridTemplateColumns: `minmax(0, ${schematicLayout.leftCols}fr) 44px minmax(0, ${schematicLayout.rightCols}fr)`,
                              }}
                            >
                              <div
                                className="atd-bus-side left"
                                style={{ gridTemplateColumns: `repeat(${schematicLayout.leftCols}, minmax(0, 1fr))` }}
                              >
                                {row.leftSeats.map(renderBusSeat)}
                              </div>

                              <div className="atd-bus-aisle-cell" aria-hidden="true">
                                <span className="atd-bus-row-num">{row.rowNumber}</span>
                              </div>

                              <div
                                className="atd-bus-side right"
                                style={{ gridTemplateColumns: `repeat(${schematicLayout.rightCols}, minmax(0, 1fr))` }}
                              >
                                {row.rightSeats.map(renderBusSeat)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="atd-bus-rear">
                      <span>
                        Arxa Salon · {vendorHoldCount > 0 ? `${sellable} satış / ${matrixBusCap} fiziki` : `${matrixBusCap} yer`} ({schematicLayout.code})
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right Panel: Inspector + Existing Flat Seat Grid */}
                <div className="atd-seat-side-panel">
                  <div className="atd-seat-inspector">
                    {activeSeat ? (
                      (() => {
                        const meta = resolveSeatMeta(activeSeat);
                        return (
                          <div className="atd-seat-inspector-body">
                            <div className="atd-seat-inspector-head">
                              <div className="atd-seat-inspector-title">
                                <span className={`atd-seat-chip ${meta.isVendorHold ? 'hold' : ''}`}>
                                  №{activeSeat.seatNumber}
                                </span>
                                <Badge
                                  variant={
                                    meta.statusKey === 'BOOKED'
                                      ? 'info'
                                      : meta.statusKey === 'VENDOR_HOLD'
                                        ? 'warning'
                                        : meta.statusKey === 'LOCKED'
                                          ? 'neutral'
                                          : 'success'
                                  }
                                  size="sm"
                                >
                                  {meta.statusKey === 'BOOKED'
                                    ? 'Satılıb (BOOKED)'
                                    : meta.statusKey === 'VENDOR_HOLD'
                                      ? 'Xidməti Yer (VENDOR_HOLD)'
                                      : meta.statusKey === 'LOCKED'
                                        ? 'Kilidli (LOCKED)'
                                        : 'Boş (AVAILABLE)'}
                                </Badge>
                              </div>
                              {pinnedSeat && !hoveredSeat && (
                                <button
                                  type="button"
                                  className="atd-inspector-clear"
                                  onClick={() => setPinnedSeat(null)}
                                  title="Seçimi təmizlə"
                                >
                                  <X size={14} />
                                </button>
                              )}
                            </div>

                            {meta.isBooked && activeSeat.occupant ? (
                              <div className="atd-seat-inspector-details">
                                <div className="atd-inspector-kv">
                                  <span>Sərnişin:</span>
                                  <strong>{activeSeat.occupant.fullName}</strong>
                                </div>
                                <div className="atd-inspector-kv">
                                  <span>Rezervasiya:</span>
                                  <strong className="mono">{activeSeat.occupant.bookingId}</strong>
                                </div>
                                {activeSeat.occupant.phone && (
                                  <div className="atd-inspector-kv">
                                    <span>Telefon:</span>
                                    <strong>{activeSeat.occupant.phone}</strong>
                                  </div>
                                )}
                                {activeSeat.occupant.finCode && (
                                  <div className="atd-inspector-kv">
                                    <span>FİN / Pasport:</span>
                                    <strong className="mono">{activeSeat.occupant.finCode}</strong>
                                  </div>
                                )}
                                <div className="atd-inspector-kv">
                                  <span>Minik / Ödəniş:</span>
                                  <strong>
                                    {activeSeat.occupant.isCheckedIn ? 'Mindirilib' : 'Gözləyir'} ·{' '}
                                    {activeSeat.occupant.paymentStatus || activeSeat.occupant.bookingStatus}
                                  </strong>
                                </div>
                                <div className="atd-inspector-actions">
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => {
                                      const match =
                                        bookings.find((b) => b.id === activeSeat.occupant?.bookingId) || null;
                                      setSelectedBooking(match);
                                      setSelectedBookingId(activeSeat.occupant!.bookingId);
                                    }}
                                  >
                                    <Eye size={13} /> Rezervasiya Detalı
                                  </Button>
                                </div>
                              </div>
                            ) : meta.isVendorHold ? (
                              <div className="atd-seat-inspector-details">
                                <div className="atd-inspector-kv">
                                  <span>Bloklama Səbəbi:</span>
                                  <strong>{meta.holdReason || 'Xidməti Yer'}</strong>
                                </div>
                                <p className="atd-inspector-note">
                                  Bu yer agentlik tərəfindən xidməti və ya əməliyyat məqsədi ilə bloklanıb.
                                </p>
                              </div>
                            ) : meta.isLocked ? (
                              <p className="atd-inspector-note">
                                {meta.holdReason || 'Bu yer müştəri səbətində müvəqqəti kilidlənib.'}
                              </p>
                            ) : (
                              <p className="atd-inspector-note">
                                Bu oturacaq satışa açıqdır (AVAILABLE).
                              </p>
                            )}
                          </div>
                        );
                      })()
                    ) : (
                      <div className="atd-seat-inspector-empty">
                        Oturacaq üzərinə gəlin və ya klikləyin: sərnişin məlumatı, rezervasiya kodu və ya xidməti bloklama səbəbi burada göstəriləcək.
                      </div>
                    )}
                  </div>

                  <div className="atd-seats-grid">
                    {seatMatrix.seats.map((s) => {
                      const meta = resolveSeatMeta(s);
                      const isSelected = activeSeat?.seatNumber === s.seatNumber;
                      return (
                        <button
                          type="button"
                          key={s.seatNumber}
                          className={`atd-seat-cell ${meta.cssClass} ${isSelected ? 'selected' : ''}`}
                          onMouseEnter={() => setHoveredSeat(s)}
                          onMouseLeave={() =>
                            setHoveredSeat((prev) => (prev?.seatNumber === s.seatNumber ? null : prev))
                          }
                          onClick={() => handleSeatClick(s)}
                          title={meta.tooltip}
                        >
                          <span className="seat-num">№{s.seatNumber}</span>
                          <span className="seat-name">
                            {meta.isBooked
                              ? s.occupant?.fullName || 'Satılıb'
                              : meta.isVendorHold
                                ? meta.holdReason || 'Xidməti'
                                : meta.isLocked
                                  ? 'Kilidli'
                                  : 'Boş'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <p className="atd-empty-inline">Bu tur üçün oturacaq matrisi mövcud deyil.</p>
            )}
          </div>
        </div>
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
