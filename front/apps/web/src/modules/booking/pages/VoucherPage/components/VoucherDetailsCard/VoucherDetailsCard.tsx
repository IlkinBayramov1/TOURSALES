'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import { 
  Calendar, 
  MapPin, 
  Clock, 
  Bus, 
  Users, 
  CreditCard, 
  CheckCircle2, 
  Building2,
  FileCheck2,
  Phone,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Sparkles,
  ExternalLink,
  PlaneTakeoff,
  Plane,
  MessageCircle,
  Layers,
  Navigation,
} from 'lucide-react';
import { Card, Badge, Button, buildGoogleMapsDirectionsUrl } from '@toursales/ui';
import {
  Booking,
  Tour,
  TourFlightDetails,
  TourTransferItem,
  FlightSegment,
  formatTourRouteText,
  buildTourMapPoints,
  formatFlightDuration,
  getFlightDirectionLabel,
} from '@toursales/types';
import { formatDate } from '@/shared/utils/formatters';
import './VoucherDetailsCard.css';

interface VoucherDetailsCardProps {
  booking: Booking;
}

type VoucherTourSnapshot = Partial<Tour> & {
  meetingPointAddress?: string | null;
  meetingLat?: number | null;
  meetingLng?: number | null;
  meetingPointLat?: number | null;
  meetingPointLng?: number | null;
};

const formatFlightDateLabel = (dateStr?: string): string => {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    return formatDate(`${match[1]}-${match[2]}-${match[3]}T12:00:00`) || trimmed;
  }
  return formatDate(trimmed) || trimmed;
};

const formatVoucherFlightLine = (segment: FlightSegment): string => {
  const depDate = formatFlightDateLabel(segment.departureDate);
  const arrDateSuffix =
    segment.arrivalDate && segment.arrivalDate !== segment.departureDate
      ? ` (${formatFlightDateLabel(segment.arrivalDate)})`
      : '';
  const durationSuffix =
    segment.durationMinutes > 0 ? ` (${formatFlightDuration(segment.durationMinutes)})` : '';
  const flightNo = segment.flightNumber?.trim() ? ` · ${segment.flightNumber.trim()}` : '';
  return `${segment.airline}${flightNo} · ${depDate ? `${depDate} ` : ''}${segment.departureTime} → ${segment.arrivalTime}${arrDateSuffix}${durationSuffix}`;
};

export const VoucherDetailsCard: React.FC<VoucherDetailsCardProps> = ({ booking }) => {
  const tour = booking.tour as VoucherTourSnapshot | undefined;
  const company = (booking as any).company || tour?.company;

  const getPaymentMethodLabel = (method?: string) => {
    switch (method) {
      case 'BIRBANK':
        return 'BirBank / Birkart (Taksit/Debet)';
      case 'KAPITAL_BANK':
        return 'Kapital Bank (Visa / Mastercard)';
      case 'STRIPE':
        return 'Stripe (Beynəlxalq Kart / Apple Pay)';
      case 'EMANAT':
        return 'eManat Ödəniş Terminalı (Nağd)';
      case 'MILLION':
        return 'MilliÖN Ödəniş Terminalı (Nağd)';
      default:
        return method || 'Onlayn Kart Ödənişi';
    }
  };

  const totalPrice = Number((booking as any).totalAmount ?? booking.totalPrice ?? 0);
  const paidAmount = Number((booking as any).paidAmount ?? 0);
  const remainingAmount = Number((booking as any).remainingAmount ?? Math.max(0, totalPrice - paidAmount));
  const isDeposit = (booking as any).paymentType === 'DEPOSIT';
  const hasRemainingDebt = isDeposit && remainingAmount > 0 && booking.paymentStatus !== 'PAID';
  const isForeign = (tour?.type || booking.tourType) === 'FOREIGN';
  const flightDetails = (tour?.flightDetails ?? (booking as any).flightDetails ?? null) as TourFlightDetails | null;

  const busSeats = (booking as any).busSeatNumber
    ? String((booking as any).busSeatNumber).split(',').filter(Boolean)
    : booking.passengers?.map((p) => p.seatNumber) || [];

  const packageInclusions: string[] = Array.isArray(booking.packageInclusions)
    ? booking.packageInclusions.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : typeof booking.packageInclusions === 'string'
    ? (() => {
        try {
          const parsed = JSON.parse(booking.packageInclusions);
          return Array.isArray(parsed)
            ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
            : [];
        } catch {
          return [];
        }
      })()
    : [];
  const hasPackageInfo = Boolean(booking.packageName || packageInclusions.length > 0);
  const intercityTransfers: TourTransferItem[] = Array.isArray(tour?.intercityTransfers)
    ? tour.intercityTransfers
    : Array.isArray((booking as any)?.intercityTransfers)
    ? (booking as any).intercityTransfers
    : [];

  const balancePaymentUrl = `/pay/balance/${booking.id}${(booking as any).balanceToken ? `?token=${(booking as any).balanceToken}` : ''}`;

  const rawMeetingLocation = String(
    tour?.meetingPointAddress || tour?.meetingPoint || tour?.location || booking.meetingPointAddress || ''
  ).trim();
  const meetingLocation = rawMeetingLocation || (isForeign ? 'Aviabilet məlumatına uyğun' : 'Təyin edilməyib');

  const normalizedRegions: string[] | undefined = Array.isArray((tour as any)?.regions)
    ? (tour as any).regions
        .map((r: any) => (typeof r === 'string' ? r : r?.name || r?.code || r?.label || ''))
        .filter(Boolean)
    : tour?.region
    ? [String(tour.region)]
    : undefined;

  const tourForRoute = tour
    ? {
        ...tour,
        regions: normalizedRegions,
      }
    : undefined;

  const tourRouteText = formatTourRouteText(tourForRoute);
  const meetingLat = (tour as any)?.meetingLat ?? (tour as any)?.meetingPointLat;
  const meetingLng = (tour as any)?.meetingLng ?? (tour as any)?.meetingPointLng;
  const mapPoints = buildTourMapPoints({
    meetingPoint: rawMeetingLocation || tour?.meetingPoint,
    meetingLat,
    meetingLng,
    regions: normalizedRegions,
    routeStops: (tour as any)?.routeStops,
  });
  const mapUrl = buildGoogleMapsDirectionsUrl(
    mapPoints,
    rawMeetingLocation || (meetingLocation !== 'Təyin edilməyib' ? meetingLocation : null)
  );

  const departureTimeLabel = isForeign
    ? flightDetails?.outbound
      ? `${formatFlightDateLabel(flightDetails.outbound.departureDate)} · ${flightDetails.outbound.departureTime} (Uçuşdan 3 saat əvvəl qeydiyyat)`
      : rawMeetingLocation
      ? 'Uçuşdan 3 saat əvvəl'
      : 'Aviabilet məlumatına uyğun'
    : tour?.startDate
      ? new Date(tour.startDate).toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' })
      : 'Təyin edilməyib';

  const handleAddToGoogleCalendar = () => {
    if (!tour?.startDate) return;
    const startIso = new Date(tour.startDate).toISOString().replace(/-|:|\.\d\d\d/g, "");
    const endDateObj = tour.endDate ? new Date(tour.endDate) : new Date(new Date(tour.startDate).getTime() + 86400000);
    const endIso = endDateObj.toISOString().replace(/-|:|\.\d\d\d/g, "");
    const title = encodeURIComponent(`TOURSALES: ${tour.title}`);
    const foreignCalendarLine = flightDetails?.outbound
      ? `Gediş Uçuşu: ${formatVoucherFlightLine(flightDetails.outbound)}`
      : `Uçuş & Aeroport: ${meetingLocation}`;
    const details = encodeURIComponent(
      isForeign
        ? `Bilet Nömrəsi: ${booking.bookingNumber || booking.id}\n${foreignCalendarLine}\nSərnişin Sayı: ${booking.passengers?.length || booking.seats || 1}`
        : `Bilet Nömrəsi: ${booking.bookingNumber || booking.id}\nToplanış Yeri: ${meetingLocation}\nOturacaqlar: ${busSeats.join(', ')}`
    );
    const loc = rawMeetingLocation ? encodeURIComponent(meetingLocation) : '';
    const gCalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startIso}/${endIso}&details=${details}${loc ? `&location=${loc}` : ''}`;
    window.open(gCalUrl, '_blank');
  };

  return (
    <Card variant="default" className="web-voucher-details-card">
      <div className="web-voucher-header">
        <div className="web-voucher-type">
          <FileCheck2 size={20} className="web-voucher-icon" />
          <span>RƏSMİ ELEKTRON TUR BİLETİ (VOUCHER)</span>
        </div>
        <Badge
          variant={booking.paymentStatus === 'PAID' || booking.status === 'CONFIRMED' ? 'success' : isDeposit ? 'warning' : 'primary'}
          pill
        >
          {booking.paymentStatus === 'PAID'
            ? 'TAM ÖDƏNİLİB VƏ TƏSDİQLƏNİB'
            : isDeposit && booking.paymentStatus === 'PARTIALLY_PAID'
            ? '30% DEPOZİT ÖDƏNİLİB (YER BRON EDİLİB)'
            : booking.paymentStatus === 'PENDING'
            ? 'ÖDƏNİŞ GÖZLƏNİLİR'
            : booking.status}
        </Badge>
      </div>

      <div className="web-voucher-tour-info">
        <h2 className="web-voucher-tour-title">{tour?.title || 'Tur Məlumatı'}</h2>
        {tourRouteText && (
          <div className="web-voucher-route-row">
            <MapPin size={14} />
            <span>Marşrut: <strong>{tourRouteText}</strong></span>
          </div>
        )}
        {company && (
          <div className="web-voucher-agency">
            <Building2 size={16} />
            <span>
              Təşkilatçı Agentlik: <strong>{company.name}</strong>
            </span>
            {company.phoneNumber && (
              <span className="web-agency-phone">
                <Phone size={13} /> {company.phoneNumber}
              </span>
            )}
            <button
              type="button"
              className="web-voucher-quick-action-link"
              style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5 }}
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('open-chat', {
                    detail: {
                      companyId: company.id || (booking as any).companyId,
                      contextType: 'BOOKING',
                      contextBookingId: booking.id,
                      contextTourId: booking.tourId,
                    },
                  })
                )
              }
            >
              <MessageCircle size={13} />
              <span>Agentliyə yaz</span>
            </button>
          </div>
        )}
      </div>

      <div className="web-voucher-grid">
        <div className="web-voucher-item">
          <div className="web-voucher-item-label">
            <Calendar size={16} />
            <span>Tur Tarixi:</span>
          </div>
          <div className="web-voucher-item-value web-voucher-date-val">
            <span>{tour?.startDate ? formatDate(tour.startDate) : 'Qeyd olunmayıb'}</span>
            {tour?.startDate && (
              <button
                type="button"
                className="web-voucher-quick-action-link"
                onClick={handleAddToGoogleCalendar}
                title="Google Təqvimə əlavə et"
              >
                <Calendar size={12} /> Təqvimə at
              </button>
            )}
          </div>
        </div>

        <div className="web-voucher-item">
          <div className="web-voucher-item-label">
            <Clock size={16} />
            <span>{isForeign ? 'Uçuş / Qeydiyyat Saatı:' : 'Toplanış Saatı:'}</span>
          </div>
          <div className="web-voucher-item-value">
            {departureTimeLabel}
          </div>
        </div>

        {(!isForeign || rawMeetingLocation) ? (
          <div className="web-voucher-item">
            <div className="web-voucher-item-label">
              {isForeign ? <PlaneTakeoff size={16} /> : <MapPin size={16} />}
              <span>{isForeign ? 'Aeroport & Terminal:' : 'Toplanış Yeri:'}</span>
            </div>
            <div className="web-voucher-item-value web-voucher-map-val">
              <span>{meetingLocation}</span>
              {(rawMeetingLocation || mapPoints.length > 0) && (
                <a
                  href={mapUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="web-voucher-quick-action-link"
                  title="Google Xəritədə bax və naviqasiya et"
                >
                  <ExternalLink size={12} /> Xəritədə aç
                </a>
              )}
            </div>
          </div>
        ) : (
          <div className="web-voucher-item">
            <div className="web-voucher-item-label">
              <PlaneTakeoff size={16} />
              <span>Uçuş Qeydiyyatı:</span>
            </div>
            <div className="web-voucher-item-value">
              <span>
                {flightDetails?.outbound
                  ? `${flightDetails.outbound.airline} · ${flightDetails.outbound.departureTime}`
                  : 'Aviabilet məlumatına uyğun'}
              </span>
            </div>
          </div>
        )}

        <div className={`web-voucher-item ${isForeign && flightDetails?.outbound ? 'web-voucher-item-full' : ''}`}>
          <div className="web-voucher-item-label">
            {isForeign ? <Plane size={16} /> : <Bus size={16} />}
            <span>{isForeign ? 'Uçuş Cədvəli & Aviabilet:' : 'Nəqliyyat & Oturacaq:'}</span>
          </div>
          <div className="web-voucher-item-value web-voucher-seats">
            {isForeign ? (
              flightDetails?.outbound ? (
                <div className="web-voucher-flight-list">
                  <div className="web-voucher-flight-row">
                    <span className="web-voucher-flight-tag">Gediş:</span>
                    <span>{formatVoucherFlightLine(flightDetails.outbound)}</span>
                  </div>
                  {flightDetails.return && (
                    <div className="web-voucher-flight-row">
                      <span className="web-voucher-flight-tag">Dönüş:</span>
                      <span>{formatVoucherFlightLine(flightDetails.return)}</span>
                    </div>
                  )}
                  {Array.isArray(flightDetails.additionalFlights) &&
                    flightDetails.additionalFlights.map((seg, idx) => (
                      <div key={seg.id || idx} className="web-voucher-flight-row">
                        <span className="web-voucher-flight-tag">
                          {getFlightDirectionLabel(seg.direction)}:
                        </span>
                        <span>{formatVoucherFlightLine(seg)}</span>
                      </div>
                    ))}
                </div>
              ) : (
                <span className="web-seat-badge" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                  Aviabilet Daxil (23 kq baqaj + 8 kq əl yükü)
                </span>
              )
            ) : busSeats.length > 0 ? (
              busSeats.map((seatNum: any, idx: number) => (
                <span key={idx} className="web-seat-badge">
                  №{seatNum}
                </span>
              ))
            ) : (
              <span>Avtomatik bölüşdürülüb</span>
            )}
          </div>
        </div>

        {isForeign && (
          <>
            <div className="web-voucher-item">
              <div className="web-voucher-item-label">
                <Building2 size={16} />
                <span>Otel & Yerləşmə:</span>
              </div>
              <div className="web-voucher-item-value">
                <span>
                  {booking.packageName
                    ? booking.packageName
                    : `${tour?.hotelName || tourRouteText || tour?.region || 'Şəhər Oteli'} (${tour?.hotelCategory || '4*'})`}
                </span>
              </div>
            </div>

            <div className="web-voucher-item">
              <div className="web-voucher-item-label">
                <ShieldCheck size={16} />
                <span>Səyahət Sığortası:</span>
              </div>
              <div className="web-voucher-item-value" style={{ color: '#059669', fontWeight: 600 }}>
                <span>Daxil Edilib (Beynəlxalq Tibbi Sığorta)</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Seçilmiş Tur Paketi / Otel və Daxil Olan Xidmətlər */}
      {hasPackageInfo && (
        <div className="web-voucher-package-box">
          <div className="web-voucher-package-header">
            <div className="web-voucher-package-title">
              <Layers size={16} />
              <span>{isForeign ? 'Seçilmiş Otel & Yerləşmə' : 'Seçilmiş Tur Paketi'}</span>
            </div>
            {booking.packageName && (
              <Badge variant="info" size="sm" pill>
                {booking.packageName}
              </Badge>
            )}
          </div>
          {packageInclusions.length > 0 && (
            <ul className="web-voucher-package-inclusions">
              {packageInclusions.map((inc, idx) => (
                <li key={idx}>
                  <CheckCircle2 size={14} className="web-voucher-package-check" />
                  <span>{inc}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Şəhərlərarası Transferlər */}
      {intercityTransfers.length > 0 && (
        <div className="web-voucher-transfers-box">
          <div className="web-voucher-package-header">
            <div className="web-voucher-package-title">
              <Navigation size={16} />
              <span>Şəhərlərarası Transferlər ({intercityTransfers.length})</span>
            </div>
          </div>
          <div className="web-voucher-transfers-list">
            {intercityTransfers.map((transfer, idx) => (
              <div key={transfer.id || idx} className="web-voucher-transfer-row">
                <div className="web-voucher-transfer-route">
                  <strong>{transfer.fromLocation || '—'}</strong>
                  <ArrowRight size={13} />
                  <strong>{transfer.toLocation || '—'}</strong>
                </div>
                <div className="web-voucher-transfer-meta">
                  {transfer.transportType && (
                    <span className="web-voucher-transfer-badge">{transfer.transportType}</span>
                  )}
                  {(transfer.transferDate || transfer.transferTime) && (
                    <span className="web-voucher-transfer-time">
                      {transfer.transferDate ? formatFlightDateLabel(transfer.transferDate) : ''}
                      {transfer.transferDate && transfer.transferTime ? ' · ' : ''}
                      {transfer.transferTime || ''}
                    </span>
                  )}
                </div>
                {transfer.notes?.trim() && (
                  <p className="web-voucher-transfer-notes">{transfer.notes.trim()}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sərnişinlər Cədvəli */}
      <div className="web-voucher-passengers-section">
        <h4 className="web-voucher-section-title">
          <Users size={16} />
          <span>Sərnişin Manifesti ({booking.passengers?.length || booking.seats || 1} nəfər)</span>
        </h4>
        <div className="web-passengers-table-wrap">
          <table className="web-passengers-table">
            <thead>
              {isForeign ? (
                <tr>
                  <th>№</th>
                  <th>Ad, Soyad</th>
                  <th>Xarici Pasport</th>
                  <th>Doğum Tarixi</th>
                  <th>Cinsiyyət</th>
                  <th>Əlaqə Nömrəsi</th>
                </tr>
              ) : (
                <tr>
                  <th>№</th>
                  <th>Ad, Soyad</th>
                  <th>Ş/V FİN Kodu</th>
                  <th>Əlaqə Nömrəsi</th>
                  <th>Oturacaq</th>
                </tr>
              )}
            </thead>
            <tbody>
              {booking.passengers && booking.passengers.length > 0 ? (
                booking.passengers.map((passenger, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>
                    <td className="web-passenger-name">{passenger.fullName}</td>
                    <td className="web-passenger-fin">
                      {isForeign
                        ? passenger.passportNumber || passenger.finCode || (booking as any).passengerPassport || '—'
                        : passenger.finCode || passenger.idNumber || '—'}
                    </td>
                    {isForeign && (
                      <>
                        <td>{passenger.birthDate || '—'}</td>
                        <td>{passenger.gender === 'MALE' ? 'Kişi' : passenger.gender === 'FEMALE' ? 'Qadın' : '—'}</td>
                      </>
                    )}
                    <td>{passenger.phone || (booking as any).contactNumber || '—'}</td>
                    {!isForeign && (
                      <td>
                        <span className="web-table-seat">№{passenger.seatNumber || (index + 1)}</span>
                      </td>
                    )}
                  </tr>
                ))
              ) : (
                <tr>
                  <td>1</td>
                  <td className="web-passenger-name">
                    {(booking as any).passengerName
                      ? `${(booking as any).passengerName} ${(booking as any).passengerSurname || ''}`
                      : booking.user?.name || 'Müştəri'}
                  </td>
                  <td className="web-passenger-fin">{(booking as any).passengerPassport || '—'}</td>
                  {isForeign && (
                    <>
                      <td>—</td>
                      <td>—</td>
                    </>
                  )}
                  <td>{(booking as any).contactNumber || booking.user?.phone || '—'}</td>
                  {!isForeign && (
                    <td>
                      <span className="web-table-seat">№{(booking as any).busSeatNumber || 1}</span>
                    </td>
                  )}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* FinTech Depozit & Ödəniş İcmalı */}
      {isDeposit && (
        <div className="web-voucher-deposit-card" style={{
          background: hasRemainingDebt ? '#fffbeb' : '#f0fdf4',
          border: hasRemainingDebt ? '1px solid #fef3c7' : '1px solid #bbf7d0',
          borderRadius: 14,
          padding: '16px 20px',
          margin: '16px 0',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 14, color: hasRemainingDebt ? '#b45309' : '#15803d' }}>
              <ShieldCheck size={18} />
              <span>FinTech 30% Depozit Modeli ilə Rezervasiya</span>
            </div>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>
              Son ödəniş tarixi: {(booking as any).depositDueDate ? new Date((booking as any).depositDueDate).toLocaleDateString('az-AZ') : 'Səfərə 5 gün qalmış'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12, marginBottom: 12 }}>
            <div style={{ background: '#ffffff', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(0,0,0,0.06)' }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Ödənilmiş 30% Depozit</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#16a34a' }}>{paidAmount.toFixed(2)} {booking.currency || 'AZN'}</div>
            </div>
            <div style={{ background: '#ffffff', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(0,0,0,0.06)' }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Qalıq 70% Məbləğ</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: hasRemainingDebt ? '#ea580c' : '#16a34a' }}>
                {remainingAmount.toFixed(2)} {booking.currency || 'AZN'}
              </div>
            </div>
            <div style={{ background: '#ffffff', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(0,0,0,0.06)' }}>
              <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Ümumi Paket Dəyəri</div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>{totalPrice.toFixed(2)} {booking.currency || 'AZN'}</div>
            </div>
          </div>

          {hasRemainingDebt && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, paddingTop: 10, borderTop: '1px dashed #fde68a' }}>
              <p style={{ margin: 0, fontSize: 12, color: '#78350f', flex: 1, minWidth: 220 }}>
                Qalıq məbləği turun çıxışına 5 gün qalmışadək bu portaldan və ya WhatsApp vasitəsilə 1-kliklə tamamlaya bilərsiniz.
              </p>
              <Link to={balancePaymentUrl}>
                <Button variant="primary" size="sm" rightIcon={<ArrowRight size={14} />}>
                  Qalıq 70% Ödənişini Tamamla
                </Button>
              </Link>
            </div>
          )}
        </div>
      )}

      <div className="web-voucher-payment-summary">
        <div className="web-payment-detail">
          <span className="web-payment-label">Ödəniş Üsulu:</span>
          <span className="web-payment-value">
            <CreditCard size={15} /> {getPaymentMethodLabel(booking.paymentMethod)}
          </span>
        </div>
        <div className="web-payment-detail">
          <span className="web-payment-label">Ümumi Məbləğ:</span>
          <span className="web-payment-price">{totalPrice.toFixed(2)} {booking.currency || 'AZN'}</span>
        </div>
      </div>
    </Card>
  );
};
