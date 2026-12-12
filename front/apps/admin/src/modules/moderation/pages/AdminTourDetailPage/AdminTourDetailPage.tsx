import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Spinner, extractImageList, resolveMediaUrl } from '@toursales/ui';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  Compass,
  CreditCard,
  ExternalLink,
  Eye,
  Hotel,
  MapPin,
  PauseCircle,
  Plane,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  User,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminBookingItem,
  AdminTourDetailResponse,
  moderationApi,
} from '../../moderationApi';
import { AdminBookingDetailModal } from '../../components/AdminBookingDetailModal/AdminBookingDetailModal';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDate, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './AdminTourDetailPage.css';

type DetailTab = 'overview' | 'program' | 'bookings' | 'seats';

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

  const loadDetail = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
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
            <span>İstiqamət: <strong>{tour.destinationCountry || tour.region || tour.destination || '—'}</strong></span>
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
            {tour.soldSeats ?? 0} / {tour.capacity ?? tour.maxParticipants ?? 0} satılıb
          </div>
          <div className="atd-kpi-sub">
            Boş: <strong>{tour.availableSeats ?? 0}</strong> · Ümumi avtobus: {tour.busCapacity ?? tour.capacity ?? 0}
            {(tour.vendorHoldCount || 0) > 0 && ` · Xidməti: ${tour.vendorHoldCount}`}
          </div>
        </div>

        <div className="atd-kpi-card">
          <div className="atd-kpi-label">Qiymət & Ödəniş Şərtləri</div>
          <div className="atd-kpi-val">{formatCurrency(tour.price, currency)}</div>
          <div className="atd-kpi-sub">
            {tour.dynamicPrice && tour.dynamicPrice !== tour.price
              ? `Dinamik: ${formatCurrency(tour.dynamicPrice, currency)} · `
              : ''}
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
          Oturacaq Planı ({seatMatrix?.busCapacity || tour.busCapacity || 0} yer)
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
                <Bus size={16} /> Nəqliyyat, Bələdçi & Toplanış
              </h3>
              <div className="atd-kv-list">
                <div className="atd-kv">
                  <span>Təyin Edilmiş Bələdçi:</span>
                  <strong>
                    {tour.guide?.name || 'Təyin edilməyib'}
                    {tour.guide?.phoneNumber ? ` (${tour.guide.phoneNumber})` : ''}
                  </strong>
                </div>
                <div className="atd-kv">
                  <span>Sürücü:</span>
                  <strong>
                    {tour.driverName || '—'}
                    {tour.driverPhone ? ` (${tour.driverPhone})` : ''}
                  </strong>
                </div>
                <div className="atd-kv"><span>Avtobus Nömrəsi:</span><strong className="mono">{tour.busPlateNumber || '—'}</strong></div>
                <div className="atd-kv">
                  <span>Toplanış Məntəqəsi:</span>
                  <strong><MapPin size={12} /> {tour.meetingPoint || tour.meetingPointAddress || '—'}</strong>
                </div>
                <div className="atd-kv"><span>Çıxış Qeydləri:</span><strong>{tour.departureNotes || '—'}</strong></div>
              </div>
            </div>
          </div>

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
                <strong>{tour.hotelName || 'Qeyd edilməyib'} {tour.hotelCategory ? `(${tour.hotelCategory})` : ''}</strong>
              </div>
              <div className="atd-meta-box">
                <span><Plane size={13} /> Uçuş Daxildirmi:</span>
                <strong>{tour.flightIncluded ? 'Bəli' : 'Xeyr (Quru/Avtobus)'}</strong>
              </div>
              <div className="atd-meta-box">
                <span><ShieldCheck size={13} /> Pasport / Viza Dəstəyi:</span>
                <strong>{tour.passportVisaRequired ? 'Tələb olunur' : 'Tələb olunmur'}</strong>
              </div>
              <div className="atd-meta-box">
                <span><Calendar size={13} /> Müddət:</span>
                <strong>{tour.durationDays || 1} gün</strong>
              </div>
            </div>
          </div>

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
          </div>

          <div className="atd-card">
            <h3 className="atd-card-title">Günlük Marşrut Proqramı ({tour.itinerary?.length || 0})</h3>
            {tour.itinerary && tour.itinerary.length > 0 ? (
              <div className="atd-itinerary-list">
                {tour.itinerary.map((step: any, idx: number) => {
                  const isObj = typeof step === 'object' && step !== null;
                  const heading = isObj ? step.title || step.day || `Gün ${idx + 1}` : `Mərhələ ${idx + 1}`;
                  const desc = isObj ? step.description || step.activities || JSON.stringify(step) : String(step);
                  return (
                    <div key={idx} className="atd-itinerary-step">
                      <div className="atd-step-num">{idx + 1}</div>
                      <div>
                        <div className="atd-step-title">{heading}</div>
                        <div className="atd-step-desc">{desc}</div>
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
              <h3 className="atd-card-title" style={{ marginBottom: 0 }}>
                <User size={16} /> Oturacaq Planı ({seatMatrix?.busCapacity || 0} yer · Boş: {seatMatrix?.availableSeats || 0})
              </h3>
              <div className="atd-legend">
                <span><i className="dot avail" /> Boş</span>
                <span><i className="dot booked" /> Satılıb</span>
                <span><i className="dot hold" /> Xidməti Yer</span>
              </div>
            </div>

            {seatMatrix && seatMatrix.seats.length > 0 ? (
              <div className="atd-seats-grid">
                {seatMatrix.seats.map((s) => {
                  const cls = s.isVendorHold
                    ? 'hold'
                    : s.status === 'BOOKED'
                      ? 'booked'
                      : s.status === 'LOCKED'
                        ? 'locked'
                        : 'avail';
                  return (
                    <button
                      type="button"
                      key={s.seatNumber}
                      className={`atd-seat-cell ${cls}`}
                      disabled={!s.occupant?.bookingId}
                      onClick={() => {
                        if (!s.occupant?.bookingId) return;
                        const match = bookings.find((b) => b.id === s.occupant?.bookingId) || null;
                        setSelectedBooking(match);
                        setSelectedBookingId(s.occupant.bookingId);
                      }}
                      title={
                        s.occupant
                          ? `${s.occupant.fullName} (${s.occupant.bookingId})`
                          : s.isVendorHold
                            ? s.holdReason || 'Xidməti Yer'
                            : 'Boş yer'
                      }
                    >
                      <span className="seat-num">№{s.seatNumber}</span>
                      <span className="seat-name">
                        {s.occupant
                          ? s.occupant.fullName
                          : s.isVendorHold
                            ? s.holdReason || 'Xidməti'
                            : s.status === 'LOCKED'
                              ? 'Kilidli'
                              : 'Boş'}
                      </span>
                    </button>
                  );
                })}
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
