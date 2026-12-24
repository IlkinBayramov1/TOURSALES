import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  X, 
  Bus, 
  RefreshCw, 
  Users, 
  CheckCircle2, 
  Lock, 
  AlertCircle,
  ShieldCheck,
  ShieldAlert,
  ArrowRight,
  Sparkles,
  Info
} from 'lucide-react';
import { Button, Spinner } from '@toursales/ui';
import {
  Tour,
  VehicleSeatLayout,
  VendorHoldSeatItem,
  resolveVehicleSpec,
  groupSeatsIntoLayoutRows,
  formatVehicleDisplayName,
} from '@toursales/types';
import { tourManageApi } from '../../api/tourManageApi';
import { vendorSocketService } from '@/shared/services/vendorSocketService';
import './SeatMatrixModal.css';

interface SeatItem {
  seatNumber: number;
  status: 'AVAILABLE' | 'BOOKED' | 'LOCKED';
  lockedBy?: string | null;
  isVendorHold?: boolean;
  holdReason?: string | null;
}

export interface SeatUpdatedPayload {
  tourId: string;
  busCapacity: number;
  maxParticipants: number;
  capacity: number;
  availableSeats: number;
  vendorHoldCount: number;
  bookedCount?: number;
  vehicleLabel?: string;
  vendorHoldSeats?: VendorHoldSeatItem[];
}

interface SeatMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  tour: Tour | null;
  onSeatUpdated?: (update: SeatUpdatedPayload) => void;
}

// Az-AZ Tarix Formatlayıcı
const formatAzDate = (dateStr?: string | Date | null) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
    ];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  } catch {
    return String(dateStr);
  }
};

export const SeatMatrixModal: React.FC<SeatMatrixModalProps> = ({
  isOpen,
  onClose,
  tour,
  onSeatUpdated,
}) => {
  const [matrix, setMatrix] = useState<SeatItem[]>([]);
  const [capacity, setCapacity] = useState<number>(tour?.busCapacity ?? tour?.capacity ?? 48);
  const [busType, setBusType] = useState<string>(tour?.transportType || tour?.busType || 'STANDARD_48');
  const [vehicleLabel, setVehicleLabel] = useState<string>(tour?.vehicleLabel || '');
  const [seatLayout, setSeatLayout] = useState<VehicleSeatLayout | null>(tour?.seatLayout ?? null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Selected Seat for Vendor Hold Action
  const [selectedSeat, setSelectedSeat] = useState<SeatItem | null>(null);
  const [holdReason, setHoldReason] = useState<string>('Bələdçi (Guide)');
  const [customReason, setCustomReason] = useState<string>('');
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const matrixRef = useRef<SeatItem[]>([]);
  matrixRef.current = matrix;
  const capacityRef = useRef<number>(capacity);
  capacityRef.current = capacity;
  const busTypeRef = useRef<string>(busType);
  busTypeRef.current = busType;
  const onSeatUpdatedRef = useRef(onSeatUpdated);
  onSeatUpdatedRef.current = onSeatUpdated;

  const buildSeatUpdate = (
    targetTourId: string,
    nextMatrix: SeatItem[],
    busCap: number,
    override?: Partial<SeatUpdatedPayload & { sellableCapacity?: number; busType?: string; transportType?: string }>
  ): SeatUpdatedPayload => {
    const nextVendorHoldSeats: VendorHoldSeatItem[] = nextMatrix
      .filter((s) => s.status === 'LOCKED' && s.isVendorHold)
      .map((s) => ({
        seatNumber: s.seatNumber,
        reason: s.holdReason ?? null,
      }))
      .sort((a, b) => a.seatNumber - b.seatNumber);
    const nextVendorHoldCount =
      override?.vendorHoldCount ?? nextVendorHoldSeats.length;
    const nextBookedCount =
      override?.bookedCount ??
      nextMatrix.filter((s) => s.status === 'BOOKED').length;
    const nextCapacity =
      override?.capacity ??
      override?.sellableCapacity ??
      override?.maxParticipants ??
      Math.max(0, busCap - nextVendorHoldCount);
    const nextMaxParticipants = override?.maxParticipants ?? nextCapacity;
    const nextAvailable =
      override?.availableSeats ??
      nextMatrix.filter((s) => s.status === 'AVAILABLE').length;

    const cleanHint = (val?: string | null) => {
      const s = String(val || '').trim();
      return s && s.toLowerCase() !== 'bus' ? s : undefined;
    };
    const specHint =
      cleanHint(override?.transportType) ||
      cleanHint(override?.busType) ||
      cleanHint(busTypeRef.current) ||
      cleanHint(tour?.transportType) ||
      cleanHint(tour?.busType);
    const spec = resolveVehicleSpec(specHint, busCap);
    const nextVehicleLabel = formatVehicleDisplayName(spec, nextCapacity);

    return {
      tourId: targetTourId,
      busCapacity: busCap,
      maxParticipants: nextMaxParticipants,
      capacity: nextCapacity,
      availableSeats: nextAvailable,
      vendorHoldCount: nextVendorHoldCount,
      bookedCount: nextBookedCount,
      vehicleLabel: nextVehicleLabel,
      vendorHoldSeats: nextVendorHoldSeats,
    };
  };

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const resolveVehicleMeta = (
    busCap: number,
    rawTransport?: string | null,
    rawBusType?: string | null,
    rawLabel?: string | null,
    rawLayout?: VehicleSeatLayout | null
  ) => {
    const clean = (val?: string | null) => {
      const s = String(val || '').trim();
      return s && s.toLowerCase() !== 'bus' ? s : undefined;
    };
    const hint =
      clean(rawTransport) ||
      clean(tour?.transportType) ||
      clean(rawBusType) ||
      clean(tour?.busType);
    const spec = resolveVehicleSpec(hint, busCap);
    return {
      busType: spec.code,
      vehicleLabel: rawLabel || tour?.vehicleLabel || spec.name,
      seatLayout: rawLayout || tour?.seatLayout || spec.seatLayout,
    };
  };

  const fetchMatrix = async () => {
    if (!tour?.id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await tourManageApi.getSeatMatrix(tour.id);
      const fetchedMatrix = (data.matrix as SeatItem[]) || (data.seats as SeatItem[]) || [];
      const busCap = data.busCapacity || data.totalSeats || tour.busCapacity || tour.capacity || 48;
      const meta = resolveVehicleMeta(
        busCap,
        data.transportType,
        data.busType,
        data.vehicleLabel,
        data.seatLayout
      );
      matrixRef.current = fetchedMatrix;
      capacityRef.current = busCap;
      busTypeRef.current = meta.busType;
      setMatrix(fetchedMatrix);
      setCapacity(busCap);
      setBusType(meta.busType);
      setVehicleLabel(meta.vehicleLabel);
      setSeatLayout(meta.seatLayout);
      // Keep selectedSeat in sync if already selected
      setSelectedSeat((prevSelected) => {
        if (!prevSelected) return null;
        return fetchedMatrix.find((s) => s.seatNumber === prevSelected.seatNumber) || prevSelected;
      });
      onSeatUpdatedRef.current?.(
        buildSeatUpdate(data.tourId || tour.id, fetchedMatrix, busCap, data)
      );
    } catch (err: any) {
      console.error('Oturacaq matrisi xətası:', err);
      setError(err.response?.data?.message || 'Oturacaq planı yüklənərkən xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && tour?.id) {
      const initialBusCap = tour.busCapacity ?? tour.capacity ?? 48;
      const initialMeta = resolveVehicleMeta(
        initialBusCap,
        tour.transportType,
        tour.busType,
        tour.vehicleLabel,
        tour.seatLayout
      );
      setCapacity(initialBusCap);
      setBusType(initialMeta.busType);
      setVehicleLabel(initialMeta.vehicleLabel);
      setSeatLayout(initialMeta.seatLayout);
      capacityRef.current = initialBusCap;
      busTypeRef.current = initialMeta.busType;
      setMatrix([]);
      matrixRef.current = [];
      setSelectedSeat(null);
      fetchMatrix();

      // Real-time WebSocket Listeners
      vendorSocketService.joinTour(tour.id);

      const applySocketSeatChange = (
        payload: any,
        mapSeat: (seat: SeatItem) => SeatItem
      ) => {
        if (payload.tourId !== tour.id || !Array.isArray(payload.seatNumbers)) return;
        const prevMatrix = matrixRef.current;
        if (prevMatrix.length === 0) return;

        const seatSet = new Set<number>(
          payload.seatNumbers
            .map((n: any) => Number(n))
            .filter((n: number) => Number.isInteger(n) && n > 0)
        );
        const nextMatrix = prevMatrix.map((s) =>
          seatSet.has(s.seatNumber) && s.status !== 'BOOKED' ? mapSeat(s) : s
        );

        const busCap = payload.busCapacity ?? capacityRef.current;
        if (payload.busCapacity !== undefined) {
          capacityRef.current = payload.busCapacity;
          setCapacity(payload.busCapacity);
        }

        matrixRef.current = nextMatrix;
        setMatrix(nextMatrix);
        setSelectedSeat((prevSelected) =>
          prevSelected
            ? nextMatrix.find((s) => s.seatNumber === prevSelected.seatNumber) || prevSelected
            : null
        );

        onSeatUpdatedRef.current?.(
          buildSeatUpdate(tour.id, nextMatrix, busCap, payload)
        );
      };

      const unregisterLocked = vendorSocketService.onSeatsLocked((payload: any) => {
        const isVendorHold = Boolean(payload.isVendorHold || payload.lockedBy === 'VENDOR');
        applySocketSeatChange(payload, (s) => ({
          ...s,
          status: 'LOCKED',
          lockedBy: payload.lockedBy ?? null,
          isVendorHold,
          holdReason: isVendorHold
            ? (payload.holdReason ?? payload.reason ?? s.holdReason)
            : undefined,
        }));
      });

      const unregisterReleased = vendorSocketService.onSeatsReleased((payload: any) => {
        applySocketSeatChange(payload, (s) => ({
          ...s,
          status: 'AVAILABLE',
          lockedBy: null,
          isVendorHold: false,
          holdReason: undefined,
        }));
      });

      return () => {
        vendorSocketService.leaveTour(tour.id);
        unregisterLocked();
        unregisterReleased();
      };
    } else {
      setSelectedSeat(null);
    }
  }, [isOpen, tour?.id]);

  if (!isOpen || !tour) return null;

  const availableCount = matrix.filter((s) => s.status === 'AVAILABLE').length;
  const bookedCount = matrix.filter((s) => s.status === 'BOOKED').length;
  const matrixVendorHoldCount = matrix.filter((s) => s.status === 'LOCKED' && s.isVendorHold).length;
  const vendorHoldCount =
    loading && matrix.length === 0
      ? (tour.vendorHoldCount ?? tour.vendorHoldSeats?.length ?? 0)
      : matrixVendorHoldCount;
  const tempLockedCount = matrix.filter((s) => s.status === 'LOCKED' && !s.isVendorHold).length;
  const sellableCapacity = Math.max(0, capacity - vendorHoldCount);
  const occupancyPercent = sellableCapacity > 0
    ? Math.min(100, Math.round((bookedCount / sellableCapacity) * 100))
    : 0;

  const resolvedSpec = resolveVehicleSpec(
    busType && busType.toLowerCase() !== 'bus' ? busType : undefined,
    capacity
  );
  const resolvedLayout = seatLayout || resolvedSpec.seatLayout;
  const resolvedVehicleLabel = formatVehicleDisplayName(resolvedSpec, sellableCapacity);
  const layoutRows = groupSeatsIntoLayoutRows(matrix, resolvedLayout);

  const renderSeatBox = (s: SeatItem) => {
    const isBooked = s.status === 'BOOKED';
    const isVendorHold = s.status === 'LOCKED' && !!s.isVendorHold;
    const isTempLocked = s.status === 'LOCKED' && !s.isVendorHold;
    const isSelected = selectedSeat?.seatNumber === s.seatNumber;

    let seatClass = 'available';
    if (isBooked) seatClass = 'booked';
    else if (isVendorHold) seatClass = 'vendor-hold';
    else if (isTempLocked) seatClass = 'temp-locked';

    return (
      <div
        key={s.seatNumber}
        className={`bus-seat-box ${seatClass} ${isSelected ? 'selected' : ''}`}
        onClick={() => setSelectedSeat(isSelected ? null : s)}
        title={`Oturacaq #${s.seatNumber} — ${
          isBooked
            ? 'Sərnişin bronu'
            : isVendorHold
            ? `Xidməti Yer (${s.holdReason || 'Bələdçi'})`
            : isTempLocked
            ? 'Müştəri səbətində (5 dəq)'
            : 'Satışa açıqdır (Klikləyərək idarə edin)'
        }`}
      >
        <span className="seat-num">#{s.seatNumber}</span>
        <div className="seat-icon-wrap">
          {isBooked ? (
            <Users size={14} />
          ) : isVendorHold ? (
            <ShieldCheck size={14} />
          ) : isTempLocked ? (
            <Lock size={14} />
          ) : (
            <CheckCircle2 size={14} />
          )}
        </div>
        <span className="seat-status-tag">
          {isBooked
            ? 'Dolu'
            : isVendorHold
            ? 'Xidmət'
            : isTempLocked
            ? 'Səbət'
            : 'Boş'}
        </span>
      </div>
    );
  };

  // Toggle Vendor Seat Lock (Service / VIP / Guide Hold)
  const handleToggleVendorHold = async () => {
    if (!selectedSeat || !tour.id) return;
    try {
      setActionLoading(true);
      const finalReason = holdReason === 'CUSTOM' ? (customReason.trim() || 'Xüsusi Ehtiyat') : holdReason;
      
      const res = await tourManageApi.toggleSeatLock(tour.id, selectedSeat.seatNumber, finalReason);
      const payload = res.data;
      const isNowHold = Boolean(payload?.isVendorHold);
      const nextStatus = (payload?.status || (isNowHold ? 'LOCKED' : 'AVAILABLE')) as 'AVAILABLE' | 'LOCKED';

      // Optimistically update local matrix
      const updatedSeat: SeatItem = {
        ...selectedSeat,
        status: nextStatus,
        lockedBy: isNowHold ? 'VENDOR' : null,
        isVendorHold: isNowHold,
        holdReason: isNowHold ? (payload?.holdReason ?? payload?.reason ?? finalReason) : undefined,
      };

      const nextMatrix = matrixRef.current.map((s) =>
        s.seatNumber === selectedSeat.seatNumber ? updatedSeat : s
      );
      const nextBusCap = payload?.busCapacity ?? capacity;

      matrixRef.current = nextMatrix;
      setMatrix(nextMatrix);
      setSelectedSeat(updatedSeat);

      if (payload?.busCapacity !== undefined) {
        capacityRef.current = payload.busCapacity;
        setCapacity(payload.busCapacity);
      }
      if (payload?.busType || payload?.vehicleLabel || payload?.seatLayout) {
        const nextMeta = resolveVehicleMeta(
          payload?.busCapacity ?? capacity,
          undefined,
          payload?.busType,
          payload?.vehicleLabel,
          payload?.seatLayout
        );
        busTypeRef.current = nextMeta.busType;
        setBusType(nextMeta.busType);
        setVehicleLabel(nextMeta.vehicleLabel);
        setSeatLayout(nextMeta.seatLayout);
      }

      onSeatUpdated?.(
        buildSeatUpdate(payload?.tourId || tour.id, nextMatrix, nextBusCap, payload)
      );

      showToast(
        isNowHold
          ? `#${selectedSeat.seatNumber} nömrəli yer “${finalReason}” üçün uğurla kilidləndi.`
          : `#${selectedSeat.seatNumber} nömrəli yer kiliddən azad edildi və satışa açıldı.`,
        'success'
      );
    } catch (err: any) {
      console.error('Xidməti yer kilidləmə xətası:', err);
      showToast(err.response?.data?.message || 'Əməliyyat icra edilərkən xəta baş verdi.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="seat-matrix-overlay" onClick={onClose}>
      <div className="seat-matrix-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="seat-matrix-header">
          <div className="seat-matrix-title-wrap">
            <div className="seat-matrix-icon">
              <Bus size={22} />
            </div>
            <div>
              <h3>Avtobus Oturacaq Xəritəsi & Xidməti İdarəetmə</h3>
              <p className="seat-matrix-subtitle">
                <strong>{tour.title}</strong> — {formatAzDate(tour.startDate)}
              </p>
              <p className="seat-matrix-capacity-meta">
                <span className="seat-matrix-vehicle-pill">
                  {resolvedVehicleLabel} • {resolvedLayout.code} sxem
                </span>
                <span>•</span>
                Avtobus: <strong>{capacity} yer</strong> • Satışa açıq limit:{' '}
                <strong className={vendorHoldCount > 0 ? 'sellable-limit-adjusted' : ''}>
                  {sellableCapacity} nəfər
                </strong>
              </p>
            </div>
          </div>
          <button className="seat-matrix-close" onClick={onClose} aria-label="Bağla">
            <X size={20} />
          </button>
        </div>

        {/* Modal-Internal Toast Message */}
        {toastMessage && (
          <div className={`seat-matrix-toast-banner ${toastMessage.type}`}>
            {toastMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{toastMessage.text}</span>
            <button className="toast-dismiss-btn" onClick={() => setToastMessage(null)}>
              <X size={12} />
            </button>
          </div>
        )}

        {/* KPI Stats Bar */}
        <div className="seat-matrix-stats-bar">
          <div className="seat-stat-item available">
            <span className="stat-indicator green" />
            <div className="stat-data">
              <span className="stat-val">{availableCount}</span>
              <span className="stat-lbl">Boş (Satışda)</span>
            </div>
          </div>

          <div className="seat-stat-item booked">
            <span className="stat-indicator red" />
            <div className="stat-data">
              <span className="stat-val">{bookedCount}</span>
              <span className="stat-lbl">Bron Edilib</span>
            </div>
          </div>

          <div className="seat-stat-item vendor-hold">
            <span className="stat-indicator purple" />
            <div className="stat-data">
              <span className="stat-val">{vendorHoldCount}</span>
              <span className="stat-lbl">Xidməti Yerlər</span>
            </div>
          </div>

          {tempLockedCount > 0 && (
            <div className="seat-stat-item locked">
              <span className="stat-indicator yellow" />
              <div className="stat-data">
                <span className="stat-val">{tempLockedCount}</span>
                <span className="stat-lbl">Səbətdə (5 dəq)</span>
              </div>
            </div>
          )}

          <div className="seat-stat-item total">
            <span className="stat-indicator blue" />
            <div className="stat-data">
              <span className="stat-val">%{occupancyPercent}</span>
              <span className="stat-lbl">Doluluq dərəcəsi</span>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={fetchMatrix}
            isLoading={loading}
            className="seat-refresh-btn"
            title="Məlumatları Yenilə"
          >
            <RefreshCw size={14} />
            <span>Yenilə</span>
          </Button>
        </div>

        {/* Content Body */}
        <div className="seat-matrix-body">
          {loading ? (
            <div className="seat-matrix-loading">
              <Spinner size="lg" />
              <p>Avtobus planı və yer doluluğu yüklənir...</p>
            </div>
          ) : error ? (
            <div className="seat-matrix-error">
              <AlertCircle size={32} />
              <p>{error}</p>
              <Button variant="outline" size="sm" onClick={fetchMatrix}>Yenidən Cəhd Et</Button>
            </div>
          ) : (
            <div className="bus-blueprint-wrapper">
              <div className="bus-chassis">
                {/* Bus Front Section */}
                <div className="bus-front-cap">
                  <div className="windshield">
                    <span>Ön Şüşə (Marşrut İstiqaməti)</span>
                  </div>
                  <div className="driver-row">
                    <div className="bus-door-badge">Sərnişin Qapısı</div>
                    <div className="driver-seat">
                      <span>Sürücü Yeri</span>
                    </div>
                  </div>
                </div>

                {/* Seat Matrix Rows */}
                <div className="bus-interior">
                  <div className="aisle-guide-label">
                    <span>← SOL CƏRGƏ</span>
                    <span className="aisle-text">DƏHLİZ ({resolvedLayout.code})</span>
                    <span>SAĞ CƏRGƏ →</span>
                  </div>

                  <div className="bus-rows-flex">
                    {layoutRows.map((row) => (
                      <div key={row.rowNumber} className="bus-layout-row">
                        <div
                          className="bus-layout-side left"
                          style={{ '--seat-cols': resolvedLayout.leftCols } as React.CSSProperties}
                        >
                          {row.leftSeats.map((s) => renderSeatBox(s))}
                          {Array.from({
                            length: Math.max(0, resolvedLayout.leftCols - row.leftSeats.length),
                          }).map((_, idx) => (
                            <div
                              key={`empty-l-${row.rowNumber}-${idx}`}
                              className="bus-seat-placeholder"
                            />
                          ))}
                        </div>

                        <div className="bus-layout-aisle">
                          <span className="bus-layout-row-num">{row.rowNumber}</span>
                        </div>

                        <div
                          className="bus-layout-side right"
                          style={{ '--seat-cols': resolvedLayout.rightCols } as React.CSSProperties}
                        >
                          {row.rightSeats.map((s) => renderSeatBox(s))}
                          {Array.from({
                            length: Math.max(0, resolvedLayout.rightCols - row.rightSeats.length),
                          }).map((_, idx) => (
                            <div
                              key={`empty-r-${row.rowNumber}-${idx}`}
                              className="bus-seat-placeholder"
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bus Rear Section */}
                <div className="bus-rear-cap">
                  <span>Arxa Salon</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Selected Seat Interactive Management Drawer */}
        {selectedSeat && (
          <div className="seat-action-drawer">
            <div className="drawer-header">
              <div className="drawer-seat-info">
                <span className="drawer-seat-badge">#{selectedSeat.seatNumber}</span>
                <div>
                  <strong>
                    {selectedSeat.status === 'BOOKED'
                      ? 'Bron Edilmiş Yer'
                      : selectedSeat.isVendorHold
                      ? `Xidməti Kilid (${selectedSeat.holdReason || 'Bələdçi'})`
                      : selectedSeat.status === 'LOCKED'
                      ? 'Müştəri Tərəfindən Müvəqqəti Kilidlənib'
                      : 'Satışa Açıq Boş Yer'}
                  </strong>
                  <p className="drawer-seat-sub">
                    {selectedSeat.status === 'BOOKED'
                      ? 'Bu yer rəsmi qeydiyyatdan keçmiş sərnişinə təhkim edilib.'
                      : selectedSeat.isVendorHold
                      ? 'Bu yer bələdçi, sürücü və ya heyət üçün qorunur, müştərilərə satılmır.'
                      : 'Bu yeri bələdçi və ya xidməti heyət üçün operativ olaraq kilidləyə bilərsiniz.'}
                  </p>
                </div>
              </div>
              <button className="drawer-close-btn" onClick={() => setSelectedSeat(null)}>
                <X size={16} />
              </button>
            </div>

            <div className="drawer-actions-row">
              {selectedSeat.status === 'AVAILABLE' && (
                <>
                  <div className="reason-chips-group">
                    <button
                      type="button"
                      className={`reason-chip ${holdReason === 'Bələdçi (Guide)' ? 'active' : ''}`}
                      onClick={() => setHoldReason('Bələdçi (Guide)')}
                    >
                      Bələdçi
                    </button>
                    <button
                      type="button"
                      className={`reason-chip ${holdReason === 'Sürücü (Driver)' ? 'active' : ''}`}
                      onClick={() => setHoldReason('Sürücü (Driver)')}
                    >
                      Sürücü
                    </button>
                    <button
                      type="button"
                      className={`reason-chip ${holdReason === 'VIP Ehtiyat' ? 'active' : ''}`}
                      onClick={() => setHoldReason('VIP Ehtiyat')}
                    >
                      VIP Ehtiyat
                    </button>
                    <button
                      type="button"
                      className={`reason-chip ${holdReason === 'CUSTOM' ? 'active' : ''}`}
                      onClick={() => setHoldReason('CUSTOM')}
                    >
                      Digər
                    </button>
                  </div>

                  {holdReason === 'CUSTOM' && (
                    <input
                      type="text"
                      className="custom-reason-input"
                      placeholder="Xidməti səbəbi qeyd edin..."
                      value={customReason}
                      onChange={(e) => setCustomReason(e.target.value)}
                    />
                  )}

                  <Button
                    variant="primary"
                    size="sm"
                    className="action-hold-btn"
                    onClick={handleToggleVendorHold}
                    isLoading={actionLoading}
                  >
                    <ShieldCheck size={14} />
                    <span>Xidməti Yer Kimi Kilidlə</span>
                  </Button>
                </>
              )}

              {selectedSeat.isVendorHold && (
                <Button
                  variant="danger"
                  size="sm"
                  className="action-release-btn"
                  onClick={handleToggleVendorHold}
                  isLoading={actionLoading}
                >
                  <ShieldAlert size={14} />
                  <span>Xidməti Kilidi Azad Et (Satışa Aç)</span>
                </Button>
              )}

              {selectedSeat.status === 'BOOKED' && (
                <Link
                  to={`/bookings?tourId=${tour.id}`}
                  className="drawer-roster-link"
                  onClick={onClose}
                >
                  <Users size={14} />
                  <span>Sərnişin Manifestini Aç</span>
                  <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="seat-matrix-footer">
          <div className="seat-legend">
            <span className="legend-item"><span className="legend-dot green" /> Boş (Satışda)</span>
            <span className="legend-item"><span className="legend-dot red" /> Bron Edilib</span>
            <span className="legend-item"><span className="legend-dot purple" /> Xidməti (Bələdçi)</span>
            <span className="legend-item"><span className="legend-dot yellow" /> Müştəri Səbəti (5 dəq)</span>
          </div>
          <Button variant="secondary" onClick={onClose}>
            Bağla
          </Button>
        </div>
      </div>
    </div>
  );
};

export default SeatMatrixModal;
