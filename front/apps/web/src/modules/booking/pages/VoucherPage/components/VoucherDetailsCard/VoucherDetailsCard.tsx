import React from 'react';
import { Link } from 'react-router-dom';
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
  Plane
} from 'lucide-react';
import { Card, Badge, Button } from '@toursales/ui';
import { Booking } from '@toursales/types';
import { formatDate } from '@/shared/utils/formatters';
import './VoucherDetailsCard.css';

interface VoucherDetailsCardProps {
  booking: Booking;
}

export const VoucherDetailsCard: React.FC<VoucherDetailsCardProps> = ({ booking }) => {
  const tour = booking.tour;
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
  const isForeign = tour?.type === 'FOREIGN';

  const busSeats = (booking as any).busSeatNumber
    ? String((booking as any).busSeatNumber).split(',').filter(Boolean)
    : booking.passengers?.map((p) => p.seatNumber) || [];

  const balancePaymentUrl = `/pay/balance/${booking.id}${(booking as any).balanceToken ? `?token=${(booking as any).balanceToken}` : ''}`;

  const meetingLocation = isForeign
    ? (tour?.meetingPointAddress || tour?.location || 'Heydər Əliyev Beynəlxalq Aeroportu (GYD) - Terminal 1')
    : (tour?.location || tour?.meetingPoint || 'Gənclik m/s, Caspian Shopping qarşısı');

  const handleAddToGoogleCalendar = () => {
    if (!tour?.startDate) return;
    const startIso = new Date(tour.startDate).toISOString().replace(/-|:|\.\d\d\d/g, "");
    const endDateObj = tour.endDate ? new Date(tour.endDate) : new Date(new Date(tour.startDate).getTime() + 86400000);
    const endIso = endDateObj.toISOString().replace(/-|:|\.\d\d\d/g, "");
    const title = encodeURIComponent(`TOURSALES: ${tour.title}`);
    const details = encodeURIComponent(
      isForeign
        ? `Bilet Nömrəsi: ${booking.bookingNumber || booking.id}\nUçuş & Aeroport: ${meetingLocation}\nSərnişin Sayı: ${booking.passengers?.length || booking.seats || 1}`
        : `Bilet Nömrəsi: ${booking.bookingNumber || booking.id}\nToplanış Yeri: ${meetingLocation}\nOturacaqlar: ${busSeats.join(', ')}`
    );
    const loc = encodeURIComponent(meetingLocation);
    const gCalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${startIso}/${endIso}&details=${details}&location=${loc}`;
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
            {isForeign ? 'Uçuşdan 3 saat əvvəl (Terminal 1)' : '06:30 (Çıxış: 07:00)'}
          </div>
        </div>

        <div className="web-voucher-item">
          <div className="web-voucher-item-label">
            {isForeign ? <PlaneTakeoff size={16} /> : <MapPin size={16} />}
            <span>{isForeign ? 'Aeroport & Terminal:' : 'Toplanış Yeri:'}</span>
          </div>
          <div className="web-voucher-item-value web-voucher-map-val">
            <span>{meetingLocation}</span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(meetingLocation)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="web-voucher-quick-action-link"
              title="Google Xəritədə bax və naviqasiya et"
            >
              <ExternalLink size={12} /> Xəritədə aç
            </a>
          </div>
        </div>

        <div className="web-voucher-item">
          <div className="web-voucher-item-label">
            {isForeign ? <Plane size={16} /> : <Bus size={16} />}
            <span>{isForeign ? 'Aviabilet & Baqaj:' : 'Nəqliyyat & Oturacaq:'}</span>
          </div>
          <div className="web-voucher-item-value web-voucher-seats">
            {isForeign ? (
              <span className="web-seat-badge" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                Birbaşa Uçuş (23 kq baqaj + 8 kq əl yükü)
              </span>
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
                <span>{tour?.hotelName || tour?.region || 'Şəhər Oteli'} ({tour?.hotelCategory || '4*'})</span>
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
