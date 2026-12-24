import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  X,
  Printer,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Bus,
  Calendar,
  MapPin,
  RefreshCw,
  Lock,
  Phone,
  Mail,
  UserCheck,
  RotateCcw,
} from 'lucide-react';
import { Spinner } from '@toursales/ui';
import { vendorDashboardApi, ManifestSummary, ManifestPassenger } from '../../api/vendorDashboardApi';
import {
  vendorBookingApi,
  isTourNotTodayByDates,
  formatShortAzDate,
} from '../../../bookings/api/vendorBookingApi';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import './QuickManifestModal.css';

export interface QuickManifestModalProps {
  isOpen: boolean;
  onClose: () => void;
  tourId?: string;
  isFinancialMasked?: boolean;
  onCheckInChanged?: () => void;
}

const displayOperationalValue = (val?: string | null): string => {
  if (!val) return 'Təyin edilməyib';
  const trimmed = val.trim();
  return trimmed || 'Təyin edilməyib';
};

export const QuickManifestModal: React.FC<QuickManifestModalProps> = ({
  isOpen,
  onClose,
  tourId,
  isFinancialMasked = false,
  onCheckInChanged,
}) => {
  const { activeAgencyRole } = useVendorAuth();
  const toast = useVendorToast();
  const [manifest, setManifest] = useState<ManifestSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [updatingIds, setUpdatingIds] = useState<Record<string, boolean>>({});

  const fetchManifest = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await vendorDashboardApi.getManifestSummary(tourId);
      if (res.data) {
        setManifest(res.data);
      }
    } catch (err: any) {
      setError(err?.response?.data?.msg || err.message || 'Manifest məlumatları alına bilmədi.');
    } finally {
      setLoading(false);
    }
  }, [tourId]);

  useEffect(() => {
    if (isOpen) {
      fetchManifest();
    }
  }, [isOpen, fetchManifest]);

  const handleBoardingAction = async (passenger: ManifestPassenger) => {
    if (updatingIds[passenger.bookingId]) return;
    const targetTourId = manifest?.tour?.id || tourId || undefined;
    const shouldBoard = !passenger.isCheckedIn;

    try {
      setUpdatingIds((prev) => ({ ...prev, [passenger.bookingId]: true }));
      const res = shouldBoard
        ? await vendorBookingApi.boardBooking(passenger.bookingId, { tourId: targetTourId })
        : await vendorBookingApi.undoBoardBooking(passenger.bookingId, { tourId: targetTourId });

      const resultData = res.data;
      const newStatus = resultData?.isCheckedIn ?? shouldBoard;
      const newCheckedAt =
        resultData?.checkedInAt !== undefined
          ? resultData.checkedInAt
          : newStatus
          ? new Date().toISOString()
          : null;

      setManifest((prev) => {
        if (!prev) return prev;
        const updatedPassengers = prev.passengers.map((p) =>
          p.bookingId === passenger.bookingId
            ? { ...p, isCheckedIn: newStatus, checkedInAt: newCheckedAt }
            : p
        );
        const newCheckedCount = updatedPassengers
          .filter((p) => p.isCheckedIn)
          .reduce((sum, p) => sum + (p.seatsCount || 1), 0);
        return {
          ...prev,
          passengers: updatedPassengers,
          checkedInCount: newCheckedCount,
        };
      });

      if (resultData?.warnings && resultData.warnings.length > 0) {
        toast.warning(resultData.warnings.join(' • '));
      }

      onCheckInChanged?.();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.msg || err?.response?.data?.message || 'Minik statusu yenilənmədi.'
      );
    } finally {
      setUpdatingIds((prev) => {
        const next = { ...prev };
        delete next[passenger.bookingId];
        return next;
      });
    }
  };

  const filteredPassengers = useMemo(() => {
    if (!manifest?.passengers) return [];
    if (!searchQuery.trim()) return manifest.passengers;

    const q = searchQuery.toLowerCase().trim();
    return manifest.passengers.filter(
      (p) =>
        p.passengerName.toLowerCase().includes(q) ||
        (p.phone && p.phone.toLowerCase().includes(q)) ||
        (p.email && p.email.toLowerCase().includes(q)) ||
        (p.seatNumber && p.seatNumber.toLowerCase().includes(q))
    );
  }, [manifest?.passengers, searchQuery]);

  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  const masked =
    isFinancialMasked ||
    activeAgencyRole === 'GUIDE' ||
    Boolean((manifest as any)?.isFinancialMasked);

  const tour = manifest?.tour as any;
  const bookedSeatsCount = manifest?.totalSeats || 0;
  const totalTourCapacity =
    manifest?.sellableCapacity ??
    manifest?.totalCapacity ??
    tour?.sellableCapacity ??
    tour?.busCapacity ??
    tour?.maxParticipants ??
    bookedSeatsCount;
  const emptySeatsCount =
    manifest?.emptySeatsCount ?? Math.max(0, totalTourCapacity - bookedSeatsCount);
  const checkedInCount = manifest?.checkedInCount || 0;
  const checkInPercent =
    totalTourCapacity > 0 ? Math.round((checkedInCount / totalTourCapacity) * 100) : 0;

  const meetingPointText = displayOperationalValue(tour?.meetingPointAddress || tour?.meetingPoint);
  const busPlateText = displayOperationalValue(tour?.busPlateNumber);
  const driverNameText = displayOperationalValue(tour?.driverName);
  const guideNameText = displayOperationalValue(tour?.guideName || tour?.guide?.name);
  const tourIsNotToday = tour?.startDate
    ? isTourNotTodayByDates(tour.startDate, tour.endDate)
    : false;

  return (
    <div className="quick-manifest-overlay" onClick={onClose}>
      <div
        className="quick-manifest-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="quick-manifest-header">
          <div className="quick-manifest-header-left">
            <div className="quick-manifest-badge">
              <Bus size={16} />
              <span>Sərnişin Manifesti</span>
            </div>
            <h2 className="quick-manifest-title">
              {tour?.title || 'Aktiv Tur Sərnişin Siyahısı'}
            </h2>
            {tour && (
              <div className="quick-manifest-meta-row">
                <span className="quick-manifest-meta-item">
                  <Calendar size={13} />
                  {new Date(tour.startDate).toLocaleDateString('az-AZ')}
                </span>
                <span className="quick-manifest-meta-item">
                  <MapPin size={13} />
                  Toplanış: {meetingPointText}
                </span>
                <span className="quick-manifest-meta-item">
                  <Bus size={13} />
                  Avtobus: {busPlateText} • Sürücü: {driverNameText}
                </span>
                <span className="quick-manifest-meta-item">
                  <UserCheck size={13} />
                  Bələdçi: {guideNameText}
                </span>
              </div>
            )}
            {tour && tourIsNotToday && (
              <div className="quick-manifest-date-warning no-print">
                <AlertTriangle size={14} />
                <span>
                  Bu turun səfər tarixi bu gün deyil ({formatShortAzDate(tour.startDate)})
                </span>
              </div>
            )}
          </div>

          <div className="quick-manifest-header-actions no-print">
            <button
              type="button"
              className="quick-manifest-btn-action"
              onClick={handlePrint}
              title="Manifesti Çap Et"
            >
              <Printer size={16} />
              <span>Çap</span>
            </button>
            <button
              type="button"
              className="quick-manifest-btn-action"
              onClick={fetchManifest}
              title="Yenilə"
              disabled={loading}
            >
              <RefreshCw size={16} className={loading ? 'is-spinning' : ''} />
            </button>
            <button
              type="button"
              className="quick-manifest-btn-close"
              onClick={onClose}
              title="Bağla"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Check-in Progress & Search Bar */}
        <div className="quick-manifest-toolbar no-print">
          <div className="quick-manifest-progress-box">
            <div className="quick-manifest-progress-labels">
              <span className="progress-label">
                <UserCheck size={14} /> Minik: <strong>{checkedInCount} / {totalTourCapacity}</strong>
                {totalTourCapacity > 0 && (
                  <span style={{ color: '#64748b', fontWeight: 500 }}>
                    • {bookedSeatsCount} bronlu • {emptySeatsCount} boş yer
                  </span>
                )}
              </span>
              <span className="progress-percent">{checkInPercent}%</span>
            </div>
            <div className="quick-manifest-progress-track">
              <div
                className="quick-manifest-progress-fill"
                style={{ width: `${checkInPercent}%` }}
              />
            </div>
          </div>

          <div className="quick-manifest-search-box">
            <Search size={15} className="quick-manifest-search-icon" />
            <input
              type="text"
              placeholder="Sərnişin adı, telefon və ya yer nömrəsi ilə axtar..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="quick-manifest-search-input"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="quick-manifest-search-clear"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        {/* Modal Body */}
        <div className="quick-manifest-body">
          {loading ? (
            <div className="quick-manifest-state-box">
              <Spinner size="lg" />
              <p>Sərnişin manifesti yüklənir...</p>
            </div>
          ) : error ? (
            <div className="quick-manifest-state-box is-error">
              <AlertCircle size={32} />
              <p>{error}</p>
              <button type="button" onClick={fetchManifest} className="quick-manifest-btn-retry">
                Yenidən Cəhd Et
              </button>
            </div>
          ) : filteredPassengers.length === 0 ? (
            <div className="quick-manifest-state-box">
              <Bus size={36} />
              <p>
                {searchQuery
                  ? 'Axtarışa uyğun sərnişin tapılmadı'
                  : totalTourCapacity > 0
                  ? `Bu tur üzrə hələ bron yoxdur • ${emptySeatsCount} boş yer satışa açıqdır`
                  : 'Bu tur üzrə heç bir sərnişin sifarişi yoxdur'}
              </p>
            </div>
          ) : (
            <div className="quick-manifest-table-wrap">
              <table className="quick-manifest-table">
                <thead>
                  <tr>
                    <th>Oturacaq</th>
                    <th>Sərnişin</th>
                    <th>Əlaqə</th>
                    <th>Yer</th>
                    {!masked && <th>Məbləğ</th>}
                    <th>{masked ? 'Borc' : 'Ödəniş'}</th>
                    <th>Status</th>
                    <th className="text-right no-print">Minik</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPassengers.map((p) => {
                    const isUpdating = Boolean(updatingIds[p.bookingId]);
                    const pAny = p as any;
                    const remainingAmt = Number(pAny.remainingAmount ?? 0);
                    const hasDebt =
                      Boolean(pAny.hasRemainingDebt) ||
                      remainingAmt > 0 ||
                      p.paymentStatus === 'PARTIALLY_PAID' ||
                      p.paymentStatus === 'PENDING';

                    return (
                      <tr key={p.bookingId} className={p.isCheckedIn ? 'row-checked-in' : ''}>
                        <td>
                          <span className="seat-pill">{p.seatNumber}</span>
                        </td>
                        <td>
                          <div className="passenger-info-cell">
                            <strong className="passenger-name">{p.passengerName}</strong>
                            <span className="booking-ref">ID: {p.bookingId}</span>
                          </div>
                        </td>
                        <td>
                          <div className="contact-cell">
                            {p.phone && (
                              <span className="contact-item">
                                <Phone size={12} /> {p.phone}
                              </span>
                            )}
                            {p.email && (
                              <span className="contact-item">
                                <Mail size={12} /> {p.email}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <span className="seats-count-badge">{p.seatsCount} yer</span>
                        </td>
                        {!masked && (
                          <td>
                            <strong className="amount-text">{p.amount} ₼</strong>
                          </td>
                        )}
                        <td>
                          {masked ? (
                            <span
                              className={`payment-pill ${
                                hasDebt ? 'payment-partially_paid' : 'payment-paid'
                              }`}
                            >
                              {hasDebt
                                ? remainingAmt > 0
                                  ? `Borc: ${remainingAmt} AZN`
                                  : 'Borc var'
                                : 'Tam ödənilib'}
                            </span>
                          ) : (
                            <span className={`payment-pill payment-${p.paymentStatus.toLowerCase()}`}>
                              {p.paymentStatus === 'PAID'
                                ? 'Ödənilib'
                                : p.paymentStatus === 'PARTIALLY_PAID'
                                ? 'Qismən'
                                : 'Gözləyir'}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className={`qm-status-badge ${p.isCheckedIn ? 'boarded' : 'waiting'}`}>
                            {p.isCheckedIn ? 'Minib' : 'Gözləyir'}
                          </span>
                        </td>
                        <td className="text-right no-print">
                          <button
                            type="button"
                            className={`checkin-toggle-btn ${p.isCheckedIn ? 'is-undo' : 'is-board'}`}
                            onClick={() => handleBoardingAction(p)}
                            disabled={isUpdating}
                          >
                            {isUpdating ? (
                              <Spinner size="sm" />
                            ) : p.isCheckedIn ? (
                              <>
                                <RotateCcw size={14} />
                                <span>Geri al</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 size={15} />
                                <span>Mindir</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="quick-manifest-footer no-print">
          <div className="manifest-footer-summary">
            Cəmi tapıldı: <strong>{filteredPassengers.length}</strong> sərnişin
            {masked && (
              <span className="footer-masked-notice">
                <Lock size={12} /> Maliyyə məlumatları məxfidir
              </span>
            )}
          </div>
          <button type="button" className="quick-manifest-btn-close-bottom" onClick={onClose}>
            Bağla
          </button>
        </div>
      </div>
    </div>
  );
};
