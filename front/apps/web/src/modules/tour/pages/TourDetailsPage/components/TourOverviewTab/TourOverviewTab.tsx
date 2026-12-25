'use client';

import React, { useMemo } from 'react';
import { Link } from '@/shared/navigation';
import {
  Clock,
  Globe,
  Bus,
  Users,
  ShieldCheck,
  Building,
  PlaneTakeoff,
  PlaneLanding,
  Plane,
  MapPin,
  ArrowRight,
  Hotel,
  Star,
  Utensils,
  Navigation,
  CalendarDays,
  ExternalLink,
  FileCheck2,
} from 'lucide-react';
import {
  Tour,
  FlightSegment,
  ChronologicalTimelineEvent,
  buildTourMapPoints,
  formatTourRouteText,
  getTourRouteRegionLabels,
  formatVehicleDisplayName,
  resolveVehicleSpec,
  formatFlightDuration,
  getFlightDirectionLabel,
  buildForeignChronologicalTimeline,
  resolveVasContactUrl,
} from '@toursales/types';
import { Card, Badge, TourRouteMap } from '@toursales/ui';
import { formatDate } from '@/shared/utils/formatters';
import { useCurrency } from '@/shared/context/CurrencyContext';
import {
  getHotelOptionPrice,
  getSortedHotelOptions,
  isForeignHotelSelectionTour,
} from '@/modules/tour/utils/packageHelpers';
import './TourOverviewTab.css';

interface TourOverviewTabProps {
  tour: Tour;
}

const formatFlightDateLabel = (dateStr?: string): string => {
  if (!dateStr) return '—';
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    return formatDate(`${match[1]}-${match[2]}-${match[3]}T12:00:00`) || trimmed;
  }
  return formatDate(trimmed) || trimmed;
};

const FlightSegmentCard: React.FC<{
  segment: FlightSegment;
  heading: string;
  icon: React.ReactNode;
  directionBadge?: string;
}> = ({ segment, heading, icon, directionBadge }) => {
  const hasDifferentArrivalDate = Boolean(
    segment.arrivalDate && segment.arrivalDate !== segment.departureDate
  );

  return (
    <div className="web-flight-segment-card">
      <div className="web-flight-segment-top">
        <div className="web-flight-segment-title-group">
          <span className="web-flight-segment-icon">{icon}</span>
          <div>
            <div className="web-flight-segment-heading-row">
              <strong className="web-flight-segment-heading">{heading}</strong>
              {directionBadge && (
                <span className="web-flight-direction-badge">{directionBadge}</span>
              )}
              {segment.label?.trim() && (
                <span className="web-flight-custom-label">{segment.label.trim()}</span>
              )}
            </div>
            <div className="web-flight-airline-row">
              <span className="web-flight-airline-name">{segment.airline}</span>
              {segment.flightNumber?.trim() && (
                <span className="web-flight-number-pill">{segment.flightNumber.trim()}</span>
              )}
            </div>
          </div>
        </div>
        {segment.durationMinutes > 0 && (
          <span className="web-flight-duration-pill">
            <Clock size={12} />
            <span>{formatFlightDuration(segment.durationMinutes)}</span>
          </span>
        )}
      </div>

      <div className="web-flight-schedule-row">
        <div className="web-flight-time-block">
          <span className="web-flight-time-label">Çıxma</span>
          <strong className="web-flight-time-value">{segment.departureTime || '—'}</strong>
          <span className="web-flight-date-value">{formatFlightDateLabel(segment.departureDate)}</span>
        </div>

        <div className="web-flight-route-arrow" aria-hidden="true">
          <span className="web-flight-arrow-line" />
          <ArrowRight size={15} />
          <span className="web-flight-arrow-line" />
        </div>

        <div className="web-flight-time-block web-flight-time-block-end">
          <span className="web-flight-time-label">Çatma</span>
          <strong className="web-flight-time-value">{segment.arrivalTime || '—'}</strong>
          <span className="web-flight-date-value">
            {hasDifferentArrivalDate
              ? formatFlightDateLabel(segment.arrivalDate)
              : formatFlightDateLabel(segment.departureDate)}
          </span>
        </div>
      </div>

      {segment.notes?.trim() && (
        <p className="web-flight-segment-notes">{segment.notes.trim()}</p>
      )}
    </div>
  );
};

export const TourOverviewTab: React.FC<TourOverviewTabProps> = ({ tour }) => {
  const { formatPrice } = useCurrency();
  const isDomestic = tour.type === 'DOMESTIC';
  const isForeign = tour.type === 'FOREIGN' || tour.category === 'FOREIGN';

  const routePoints = useMemo(() => {
    if (!isDomestic) return [];
    return buildTourMapPoints({
      meetingPoint: tour.meetingPoint || tour.meetingPointAddress,
      meetingLat: tour.meetingLat ?? tour.meetingPointLat,
      meetingLng: tour.meetingLng ?? tour.meetingPointLng,
      regions: tour.regions?.length ? tour.regions : (tour.region ? [tour.region] : undefined),
      routeStops: tour.routeStops,
    });
  }, [isDomestic, tour]);

  const routeText = useMemo(
    () => formatTourRouteText(tour.type ? tour : { ...tour, type: tour.category }),
    [tour]
  );

  const foreignCountries = useMemo(
    () =>
      isForeign
        ? getTourRouteRegionLabels(tour.type ? tour : { ...tour, type: 'FOREIGN' })
        : [],
    [isForeign, tour]
  );
  const isForeignHotelsMode = isForeignHotelSelectionTour(tour);
  const sortedHotelOptions = useMemo(() => getSortedHotelOptions(tour), [tour]);
  const intercityTransfers = useMemo(
    () => (Array.isArray(tour.intercityTransfers) ? tour.intercityTransfers : []),
    [tour.intercityTransfers]
  );
  const showForeignSummary =
    isForeign &&
    (Boolean(tour.additionalCountries?.length) ||
      foreignCountries.length > 0 ||
      Boolean(tour.hotelName?.trim()) ||
      sortedHotelOptions.length > 0);

  const hasFlight = Boolean(tour.flightIncluded || tour.hasFlight);
  const hasAnyFlightSegment = Boolean(
    tour.flightDetails &&
      (tour.flightDetails.outbound?.airline ||
        tour.flightDetails.return?.airline ||
        (Array.isArray(tour.flightDetails.additionalFlights) &&
          tour.flightDetails.additionalFlights.length > 0))
  );
  const chronologicalTimeline = useMemo<ChronologicalTimelineEvent[]>(() => {
    if (!isForeign || (!(hasFlight && hasAnyFlightSegment) && intercityTransfers.length === 0)) {
      return [];
    }
    return buildForeignChronologicalTimeline({
      startDate: tour.startDate,
      flightIncluded: hasFlight,
      flightDetails: tour.flightDetails,
      intercityTransfers,
      itinerary: tour.itinerary,
    });
  }, [
    isForeign,
    hasFlight,
    hasAnyFlightSegment,
    intercityTransfers,
    tour.startDate,
    tour.flightDetails,
    tour.itinerary,
  ]);
  const vasContactUrl = resolveVasContactUrl();
  const outboundFlight = tour.flightDetails?.outbound;
  const flightTransportLabel = outboundFlight?.airline?.trim()
    ? outboundFlight.durationMinutes > 0
      ? `${outboundFlight.airline.trim()} (${formatFlightDuration(outboundFlight.durationMinutes)})`
      : outboundFlight.airline.trim()
    : 'Birbaşa / Tranzit Uçuş (Aviabilet)';
  const isGenericTransport =
    !tour.transportType || ['bus', 'flight'].includes(tour.transportType.trim().toLowerCase());
  const rawTransport = !isGenericTransport
    ? tour.transportType
    : tour.busCapacity
    ? undefined
    : tour.busType;
  const vendorHoldCount =
    tour.vendorHoldCount ?? (Array.isArray(tour.vendorHoldSeats) ? tour.vendorHoldSeats.length : 0);
  const vehicleSpec = resolveVehicleSpec(
    rawTransport,
    tour.busCapacity || tour.capacity || tour.maxParticipants
  );
  const rawCapacity = tour.capacity ?? tour.maxParticipants;
  const totalBusSeats =
    tour.busCapacity && tour.busCapacity > 0
      ? tour.busCapacity
      : rawCapacity !== undefined
      ? rawCapacity + vendorHoldCount
      : vehicleSpec.defaultCapacity;
  const sellableCapacity =
    tour.busCapacity && tour.busCapacity > 0
      ? Math.max(0, tour.busCapacity - vendorHoldCount)
      : (rawCapacity ?? Math.max(0, totalBusSeats - vendorHoldCount));
  const dynamicVehicleLabel = formatVehicleDisplayName(vehicleSpec, sellableCapacity, true);
  const vehicleLabel =
    vendorHoldCount > 0 || sellableCapacity !== vehicleSpec.defaultCapacity || !tour.vehicleLabel
      ? dynamicVehicleLabel
      : tour.vehicleLabel;

  return (
    <div className="web-tour-overview-tab">
      {/* Key Features Grid */}
      <div className="web-tour-features-grid">
        <Card variant="glass" className="web-feature-card">
          <Clock className="feature-icon" size={24} />
          <div>
            <span className="feature-title">Müddət</span>
            <strong className="feature-value">
              {tour.durationDays
                ? `${tour.durationDays} Gün${tour.durationDays > 1 ? ` / ${tour.durationDays - 1} Gecə` : ''}`
                : isDomestic
                ? '1-2 Günlük Səfər'
                : 'Çoxgünlük Paket'}
            </strong>
          </div>
        </Card>

        <Card variant="glass" className="web-feature-card">
          {hasFlight ? (
            <PlaneTakeoff className="feature-icon" size={24} />
          ) : (
            <Bus className="feature-icon" size={24} />
          )}
          <div>
            <span className="feature-title">Nəqliyyat</span>
            <strong className="feature-value">
              {hasFlight ? flightTransportLabel : vehicleLabel}
            </strong>
          </div>
        </Card>

        <Card variant="glass" className="web-feature-card">
          <Users className="feature-icon" size={24} />
          <div>
            <span className="feature-title">Qrup Ölçüsü</span>
            <strong className="feature-value">{sellableCapacity} nəfərlik yer</strong>
            {vendorHoldCount > 0 && (
              <span
                style={{
                  display: 'block',
                  fontSize: '12px',
                  color: '#64748b',
                  fontWeight: 500,
                  marginTop: '2px',
                }}
              >
                {totalBusSeats} yerlik salonda {vendorHoldCount} xidməti yer
              </span>
            )}
          </div>
        </Card>

        <Card variant="glass" className="web-feature-card">
          <Globe className="feature-icon" size={24} />
          <div>
            <span className="feature-title">Bələdçi Dili</span>
            <strong className="feature-value">Azərbaycan, İngilis</strong>
          </div>
        </Card>
      </div>

      {/* Domestic Route Map Section (immediately visible on initial load) */}
      {isDomestic && routePoints.length > 0 && (
        <section className="web-overview-route-section">
          <div className="web-overview-route-header">
            <h3 className="web-section-heading">Marşrut və İstiqamət Xəritəsi</h3>
            {routeText && (
              <span className="web-overview-route-pill">
                <MapPin size={14} />
                <span>{routeText}</span>
              </span>
            )}
          </div>
          <TourRouteMap
            points={routePoints}
            fallbackAddress={tour.meetingPoint || tour.meetingPointAddress}
            title="Marşrut və İstiqamət Xəritəsi"
            height={260}
          />
        </section>
      )}

      {/* Foreign Countries & Hotel Summary */}
      {showForeignSummary && (
        <section className="web-overview-foreign-summary">
          <h3 className="web-section-heading">
            {isForeignHotelsMode ? 'Ziyarət Edilən Ölkələr & Hotel Seçimləri' : 'Ziyarət Edilən Ölkələr & Otel'}
          </h3>
          {(foreignCountries.length > 0 || (!isForeignHotelsMode && tour.hotelName?.trim())) && (
            <div className="web-foreign-summary-grid">
              {foreignCountries.length > 0 && (
                <div className="web-foreign-summary-card">
                  <div className="web-foreign-summary-label">
                    <Globe size={16} />
                    <span>Marşrut Ölkələri ({foreignCountries.length})</span>
                  </div>
                  <div className="web-foreign-countries-list">
                    {foreignCountries.map((country, idx) => (
                      <React.Fragment key={country}>
                        <span className="web-foreign-country-pill">{country}</span>
                        {idx < foreignCountries.length - 1 && (
                          <ArrowRight size={13} className="web-foreign-country-arrow" />
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
              {!isForeignHotelsMode && tour.hotelName?.trim() && (
                <div className="web-foreign-summary-card">
                  <div className="web-foreign-summary-label">
                    <Hotel size={16} />
                    <span>Otel & Yerləşmə</span>
                  </div>
                  <strong className="web-foreign-hotel-name">
                    {tour.hotelName.trim()}
                    {tour.hotelCategory
                      ? ` · ${tour.hotelCategory}`
                      : tour.hotelStars
                      ? ` · ${tour.hotelStars}★`
                      : ''}
                  </strong>
                  {tour.mealPlan?.trim() && (
                    <span className="web-foreign-hotel-meal">
                      <Utensils size={13} />
                      <span>{tour.mealPlan.trim()}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {isForeignHotelsMode && sortedHotelOptions.length > 0 && (
            <div className="web-foreign-hotels-subsection">
              <div className="web-overview-route-header">
                <h4 className="web-foreign-subsection-title">Hotel Seçimləri & Qiymətlər</h4>
                <span className="web-overview-route-pill">
                  <Hotel size={14} />
                  <span>{sortedHotelOptions.length} otel variantı</span>
                </span>
              </div>
              <div className="web-foreign-hotels-grid">
                {sortedHotelOptions.map((hotel) => (
                  <div key={hotel.id} className="web-foreign-hotel-option-card">
                    <div className="web-foreign-hotel-option-top">
                      <div className="web-foreign-hotel-option-info">
                        <strong className="web-foreign-hotel-option-name">{hotel.hotelName}</strong>
                        {hotel.hotelCategory && (
                          <span className="web-foreign-hotel-star-badge">
                            <Star size={11} fill="currentColor" />
                            <span>{hotel.hotelCategory}</span>
                          </span>
                        )}
                      </div>
                      <div className="web-foreign-hotel-option-price">
                        <strong>{formatPrice(getHotelOptionPrice(hotel))}</strong>
                        <span>/ nəfər</span>
                      </div>
                    </div>
                    {hotel.mealPlan?.trim() && (
                      <div className="web-foreign-hotel-meal">
                        <Utensils size={13} />
                        <span>{hotel.mealPlan.trim()}</span>
                      </div>
                    )}
                    {hotel.notes?.trim() && (
                      <p className="web-foreign-hotel-notes">{hotel.notes.trim()}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Foreign Intercity Transfers Section */}
      {isForeign && intercityTransfers.length > 0 && (
        <section className="web-overview-transfers-section">
          <div className="web-overview-route-header">
            <h3 className="web-section-heading">Şəhərlərarası Transferlər</h3>
            <span className="web-overview-route-pill">
              <Navigation size={14} />
              <span>{intercityTransfers.length} transfer</span>
            </span>
          </div>
          <div className="web-transfers-grid">
            {intercityTransfers.map((transfer, idx) => (
              <div key={transfer.id || idx} className="web-transfer-card">
                <div className="web-transfer-card-top">
                  <span className="web-transfer-type-pill">
                    <Bus size={13} />
                    <span>{transfer.transportType || 'Transfer'}</span>
                  </span>
                  {(transfer.transferDate || transfer.transferTime) && (
                    <span className="web-transfer-datetime-pill">
                      <CalendarDays size={12} />
                      <span>
                        {transfer.transferDate ? formatFlightDateLabel(transfer.transferDate) : ''}
                        {transfer.transferDate && transfer.transferTime ? ' · ' : ''}
                        {transfer.transferTime || ''}
                      </span>
                    </span>
                  )}
                </div>
                <div className="web-transfer-route-line">
                  <strong>{transfer.fromLocation || '—'}</strong>
                  <ArrowRight size={15} className="web-transfer-route-arrow" />
                  <strong>{transfer.toLocation || '—'}</strong>
                </div>
                {transfer.notes?.trim() && (
                  <p className="web-transfer-notes">{transfer.notes.trim()}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Foreign Chronological Travel Timeline */}
      {chronologicalTimeline.length > 0 && (
        <section className="web-overview-chronological-section">
          <div className="web-overview-route-header">
            <h3 className="web-section-heading">Xronoloji Səyahət Ardıcıllığı</h3>
            <span className="web-overview-route-pill">
              <Clock size={14} />
              <span>{chronologicalTimeline.length} mərhələ</span>
            </span>
          </div>
          <div className="web-chrono-timeline-list">
            {chronologicalTimeline.map((event) => {
              const kindIcon =
                event.kind === 'FLIGHT' ? (
                  <Plane size={15} />
                ) : event.kind === 'TRANSFER' ? (
                  <Bus size={15} />
                ) : (
                  <MapPin size={15} />
                );
              const kindClass = event.kind.toLowerCase();

              return (
                <div key={event.id} className={`web-chrono-item web-chrono-${kindClass}`}>
                  <div className="web-chrono-marker">{kindIcon}</div>
                  <div className="web-chrono-card">
                    <div className="web-chrono-top">
                      <div className="web-chrono-badges">
                        {event.badgeText && (
                          <span className={`web-chrono-kind-badge ${kindClass}`}>
                            {event.badgeText}
                          </span>
                        )}
                        {event.durationText && (
                          <span className="web-chrono-duration-pill">
                            <Clock size={11} />
                            <span>{event.durationText}</span>
                          </span>
                        )}
                      </div>
                      <span className="web-chrono-datetime">
                        {event.dateYmd ? `${formatFlightDateLabel(event.dateYmd)} · ` : ''}
                        {event.timeHHmm}
                        {event.endTimeHHmm ? ` → ${event.endTimeHHmm}` : ''}
                      </span>
                    </div>
                    <h4 className="web-chrono-title">{event.title}</h4>
                    {event.subtitle && <p className="web-chrono-subtitle">{event.subtitle}</p>}
                    {event.notes && <p className="web-chrono-notes">{event.notes}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Foreign Flight Details Section */}
      {hasFlight && tour.flightDetails && (
        <section className="web-overview-flight-section">
          <div className="web-overview-route-header">
            <h3 className="web-section-heading">Uçuş Detalları</h3>
            {tour.flightDetails.outbound?.airline && (
              <span className="web-overview-route-pill">
                <Plane size={14} />
                <span>{tour.flightDetails.outbound.airline}</span>
              </span>
            )}
          </div>

          <div className="web-flight-segments-grid">
            {tour.flightDetails.outbound && (
              <FlightSegmentCard
                segment={tour.flightDetails.outbound}
                heading="1. Gediş Bileti"
                icon={<PlaneTakeoff size={18} />}
              />
            )}
            {tour.flightDetails.return && (
              <FlightSegmentCard
                segment={tour.flightDetails.return}
                heading="2. Dönüş Bileti"
                icon={<PlaneLanding size={18} />}
              />
            )}
          </div>

          {Array.isArray(tour.flightDetails.additionalFlights) &&
            tour.flightDetails.additionalFlights.length > 0 && (
              <div className="web-flight-additional-group">
                <h4 className="web-flight-additional-title">
                  3. Əlavə / Alternativ Uçuş Seçimləri
                </h4>
                <div className="web-flight-segments-grid">
                  {tour.flightDetails.additionalFlights.map((seg, idx) => (
                    <FlightSegmentCard
                      key={seg.id || idx}
                      segment={seg}
                      heading={getFlightDirectionLabel(seg.direction)}
                      directionBadge={seg.direction}
                      icon={<Plane size={17} />}
                    />
                  ))}
                </div>
              </div>
            )}
        </section>
      )}

      {/* Foreign Visa / Passport & VAS Contact */}
      {isForeign && (
        <section className="web-vas-contact-card">
          <div className="web-vas-contact-info">
            <div className="web-vas-contact-icon">
              <FileCheck2 size={22} />
            </div>
            <div>
              <h4 className="web-vas-contact-title">Viza & Pasport Məlumatı</h4>
              <p className="web-vas-contact-desc">
                Beynəlxalq səyahət üçün xarici pasportun etibarlılıq müddəti turun bitmə tarixindən etibarən ən azı 6 ay olmalıdır. Viza tələbləri və sənədləşmə ilə bağlı suallarınız üçün rəsmi məsləhət xidməti ilə əlaqə saxlaya bilərsiniz.
              </p>
            </div>
          </div>
          {vasContactUrl.startsWith('/') ? (
            <Link to={vasContactUrl} className="web-vas-contact-link">
              <span>VAS Contact (Viza Məlumatı & Əlaqə)</span>
              <ExternalLink size={15} />
            </Link>
          ) : (
            <a
              href={vasContactUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="web-vas-contact-link"
            >
              <span>VAS Contact (Viza Məlumatı & Əlaqə)</span>
              <ExternalLink size={15} />
            </a>
          )}
        </section>
      )}

      {/* Main Description */}
      <div className="web-tour-description-box">
        <h3 className="web-section-heading">Tur Haqqında</h3>
        <p className="web-tour-desc-text">{tour.description}</p>
      </div>

      {/* Organizer Agency Card */}
      <Card variant="default" className="web-organizer-card">
        <div className="web-organizer-info">
          <div className="web-organizer-icon">
            <Building size={24} />
          </div>
          <div>
            <span className="web-organizer-label">Təşkilatçı Rəsmi Tur Şirkəti</span>
            <h4 className="web-organizer-name">{tour.company?.name || tour.companyName || 'Rəsmi Tərəfdaş Operator'}</h4>
          </div>
        </div>
        <div className="web-organizer-badge">
          <Badge variant="success" pill>
            <ShieldCheck size={14} /> Lisenziyalı Partnyor
          </Badge>
        </div>
      </Card>
    </div>
  );
};
