'use client';

import React from 'react';
import {
  SeatMatrix,
  BusSeat,
  VehicleSeatLayout,
  formatVehicleDisplayName,
  resolveVehicleSpec,
  groupSeatsIntoLayoutRows,
} from '@toursales/types';
import { ShieldCheck, Wifi, Clock, RefreshCw, UserCheck, Lock } from 'lucide-react';
import './BusSeatPicker.css';

interface BusSeatPickerProps {
  seatMatrix: SeatMatrix | null;
  selectedSeats: number[];
  onToggleSeat: (seatNumber: number) => void;
  lockTimeRemaining?: number;
  onExtendLock?: () => void;
  isSocketConnected?: boolean;
}

export const BusSeatPicker: React.FC<BusSeatPickerProps> = ({
  seatMatrix,
  selectedSeats,
  onToggleSeat,
  lockTimeRemaining = 600,
  onExtendLock,
  isSocketConnected = true,
}) => {
  if (!seatMatrix) {
    return (
      <div className="web-bus-loading">
        <div className="web-bus-loading-spinner" />
        <p>Avtobus oturacaq planı və canlı yerlər hazırlanır...</p>
      </div>
    );
  }

  // Format lock timer mm:ss
  const minutes = Math.floor(lockTimeRemaining / 60);
  const seconds = lockTimeRemaining % 60;
  const formattedTimer = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

  const totalSeats = seatMatrix.totalSeats || seatMatrix.busCapacity || 48;
  const hasSpecificTransport = Boolean(
    seatMatrix.transportType &&
      !['bus', 'flight'].includes(seatMatrix.transportType.trim().toLowerCase())
  );
  const isLegacyGenericBusType =
    !hasSpecificTransport &&
    seatMatrix.busType === 'STANDARD_48' &&
    totalSeats > 0 &&
    totalSeats <= 35;
  const rawVehicleType = hasSpecificTransport
    ? seatMatrix.transportType
    : isLegacyGenericBusType
    ? undefined
    : seatMatrix.busType || seatMatrix.transportType;
  const vehicleSpec = resolveVehicleSpec(rawVehicleType, totalSeats);
  const layout: VehicleSeatLayout = seatMatrix.seatLayout || vehicleSpec.seatLayout;

  // All seats list
  const allSeats: BusSeat[] = seatMatrix.seats || (seatMatrix as any).matrix || [];
  const seatsList: BusSeat[] =
    allSeats.length > 0
      ? allSeats
      : Array.from({ length: totalSeats }, (_, idx) => {
          const seatNumber = idx + 1;
          const perRow = Math.max(2, layout.perRow || (layout.leftCols || 2) + (layout.rightCols || 2));
          return {
            seatNumber,
            row: Math.floor(idx / perRow) + 1,
            column: (idx % perRow) + 1,
            status: 'AVAILABLE' as const,
          };
        });

  // Live Counts
  const availableCount = seatsList.filter((s: BusSeat) => s.status === 'AVAILABLE').length;
  const lockedCount = seatsList.filter(
    (s: BusSeat) => s.status === 'LOCKED' && !s.isVendorHold
  ).length;
  const computedVendorHoldCount = seatsList.filter(
    (s: BusSeat) => s.status === 'LOCKED' && Boolean(s.isVendorHold)
  ).length;
  const vendorHoldCount =
    allSeats.length > 0 ? computedVendorHoldCount : (seatMatrix.vendorHoldCount ?? 0);
  const sellableCapacity = Math.max(0, totalSeats - vendorHoldCount);
  const displayedAvailableSeats =
    allSeats.length > 0 ? availableCount : (seatMatrix.availableSeats ?? availableCount);
  const dynamicVehicleLabel = formatVehicleDisplayName(vehicleSpec, sellableCapacity);
  const windshieldLabel =
    vendorHoldCount > 0 &&
    sellableCapacity < totalSeats &&
    seatMatrix.vehicleLabel?.includes(`${totalSeats} Yer`)
      ? dynamicVehicleLabel
      : seatMatrix.vehicleLabel || dynamicVehicleLabel;

  const renderSeatButton = (seat: BusSeat) => {
    const isSelected = selectedSeats.includes(seat.seatNumber);
    const isBooked = seat.status === 'BOOKED';
    const isVendorHold = seat.status === 'LOCKED' && Boolean(seat.isVendorHold);
    const isOtherLocked = seat.status === 'LOCKED' && !isSelected && !isVendorHold;

    let seatClass = 'web-bus-seat';
    let seatTooltip = `Yer #${seat.seatNumber}`;

    if (isSelected) {
      seatClass += ' selected';
      seatTooltip += ' (Sizin seçiminiz - 10 dəqiqəlik qorunur)';
    } else if (isBooked) {
      seatClass += ' booked';
      seatTooltip += ' (Satılıb)';
    } else if (isVendorHold) {
      seatClass += ' vendor-hold';
      seatTooltip += ` (Xidməti/VIP Yer: ${seat.holdReason || 'Agentlik tərəfindən rezerv edilib'})`;
    } else if (isOtherLocked) {
      seatClass += ' locked-pulse';
      seatTooltip += ' (Başqa müştəri tərəfindən indicə kilidlənib)';
    } else {
      seatClass += ' available';
      seatTooltip += ' (Boşdur - seçmək üçün klikləyin)';
    }

    return (
      <button
        key={seat.seatNumber}
        type="button"
        className={seatClass}
        disabled={isBooked || isVendorHold || isOtherLocked}
        onClick={() => onToggleSeat(seat.seatNumber)}
        title={seatTooltip}
        aria-label={seatTooltip}
      >
        {isSelected ? (
          <UserCheck size={14} className="web-seat-icon" />
        ) : isVendorHold ? (
          <ShieldCheck size={14} className="web-seat-icon" />
        ) : isOtherLocked ? (
          <Lock size={12} className="web-seat-icon" />
        ) : (
          <span className="web-bus-seat-num">{seat.seatNumber}</span>
        )}
      </button>
    );
  };

  // Render seats grid based on dynamic VehicleSeatLayout (1+2, 2+1, 2+2)
  const renderSeatsGrid = () => {
    const layoutRows = groupSeatsIntoLayoutRows(seatsList, layout);
    const leftCols = Math.max(1, layout.leftCols || 2);
    const rightCols = Math.max(1, layout.rightCols || 2);

    return layoutRows.map((row) => {
      const leftMissing = Math.max(0, leftCols - row.leftSeats.length);
      const rightMissing = Math.max(0, rightCols - row.rightSeats.length);

      return (
        <div key={row.rowNumber} className="web-bus-row">
          <span className="web-bus-row-num" title={`Sıra ${row.rowNumber}`}>
            {row.rowNumber}
          </span>

          <div className="web-bus-side-group web-bus-side-left">
            {row.leftSeats.map(renderSeatButton)}
            {Array.from({ length: leftMissing }).map((_, idx) => (
              <div
                key={`left-empty-${row.rowNumber}-${idx}`}
                className="web-bus-seat-placeholder"
                aria-hidden="true"
              />
            ))}
          </div>

          <div className="web-bus-aisle" aria-hidden="true">
            <span className="web-bus-aisle-track" />
          </div>

          <div className="web-bus-side-group web-bus-side-right">
            {row.rightSeats.map(renderSeatButton)}
            {Array.from({ length: rightMissing }).map((_, idx) => (
              <div
                key={`right-empty-${row.rowNumber}-${idx}`}
                className="web-bus-seat-placeholder"
                aria-hidden="true"
              />
            ))}
          </div>
        </div>
      );
    });
  };

  const layoutClass = `layout-${(layout.code || '2+2').replace(/[^a-zA-Z0-9]+/g, '-')}`;

  return (
    <div className="web-bus-picker-container">
      {/* Real-Time Live Sync Status Banner */}
      <div className="web-bus-live-status-bar">
        <div className="web-bus-connection-pill">
          <span className={`live-status-dot ${isSocketConnected ? 'connected' : 'disconnected'}`} />
          <Wifi size={13} />
          <span>{isSocketConnected ? 'Real-Vaxt Canlı Sinxronizasiya' : 'Şəbəkəyə qoşulur...'}</span>
        </div>

        <div className="web-bus-stats-pills">
          <span className="stat-chip green">{availableCount} Boş Yer</span>
          {selectedSeats.length > 0 && (
            <span className="stat-chip cyan">{selectedSeats.length} Seçildi</span>
          )}
          {lockedCount > 0 && <span className="stat-chip amber">{lockedCount} Rezervdə</span>}
        </div>
      </div>

      {/* Legend & Timer Header */}
      <div className="web-bus-header">
        <div className="web-bus-legend">
          <div className="legend-item">
            <span className="seat-sample available" />
            <span>Boş yer</span>
          </div>
          <div className="legend-item">
            <span className="seat-sample selected" />
            <span>Seçiminiz</span>
          </div>
          <div className="legend-item">
            <span className="seat-sample locked" />
            <span>Canlı Rezerv</span>
          </div>
          <div className="legend-item">
            <span className="seat-sample vendor-hold" />
            <span>VIP / Xidməti</span>
          </div>
          <div className="legend-item">
            <span className="seat-sample booked" />
            <span>Satılıb</span>
          </div>
        </div>

        {selectedSeats.length > 0 && (
          <div className="web-bus-timer-badge">
            <Clock size={14} />
            <span>Rezerv vaxtı:</span>
            <strong className={lockTimeRemaining < 120 ? 'timer-urgent' : ''}>
              {formattedTimer}
            </strong>
            {onExtendLock && lockTimeRemaining < 300 && (
              <button
                type="button"
                className="web-bus-extend-timer-btn"
                onClick={onExtendLock}
                title="Müddəti 10 dəqiqə uzat"
              >
                <RefreshCw size={11} />
                <span>+10 dəq</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bus Graphic Exterior Chassis */}
      <div className={`web-bus-chassis ${layoutClass}`} data-layout={layout.code}>
        {/* Front of the Bus (Windshield & Driver) */}
        <div className="web-bus-front">
          <div className="web-bus-windshield">
            <span>{windshieldLabel}</span>
            {vendorHoldCount > 0 && (
              <span className="web-bus-windshield-hint">
                {`${displayedAvailableSeats} boş · ${sellableCapacity} satış yer`}
              </span>
            )}
          </div>
          <div className="web-bus-driver-row">
            <div className="web-bus-driver-seat" title="Sürücü kabinəsi">
              <span>Sürücü</span>
            </div>
            <div className="web-bus-entrance" title="Ön Sərnişin Girişi">
              <span>Ön Qapı</span>
            </div>
          </div>
        </div>

        {/* Passenger Seats Cabin */}
        <div className="web-bus-cabin">{renderSeatsGrid()}</div>

        {/* Rear of the Bus */}
        <div className="web-bus-rear">
          <div className="web-bus-rear-bumper">Baqaj Bölməsi & Avtobusun Arxası</div>
        </div>
      </div>
    </div>
  );
};
