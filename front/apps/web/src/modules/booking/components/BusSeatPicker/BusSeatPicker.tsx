import React from 'react';
import { SeatMatrix, BusSeat } from '@toursales/types';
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

  const totalSeats = seatMatrix.totalSeats || 48;
  const isSprinter = seatMatrix.busType === 'SPRINTER' || totalSeats <= 20;
  const isVip30 = seatMatrix.busType === 'VIP_30' || (totalSeats > 20 && totalSeats <= 32);

  // All seats list
  const allSeats = seatMatrix.seats || (seatMatrix as any).matrix || [];
  const getSeatObj = (seatNumber: number): BusSeat => {
    const existing = allSeats.find((s: BusSeat) => s.seatNumber === seatNumber);
    return (
      existing || {
        seatNumber,
        row: Math.ceil(seatNumber / 4),
        column: ((seatNumber - 1) % 4) + 1,
        status: 'AVAILABLE',
      }
    );
  };

  // Live Counts
  const availableCount = allSeats.filter((s: BusSeat) => s.status === 'AVAILABLE').length;
  const bookedCount = allSeats.filter((s: BusSeat) => s.status === 'BOOKED').length;
  const lockedCount = allSeats.filter((s: BusSeat) => s.status === 'LOCKED').length;

  // Render seats grid based on vehicle category
  const renderSeatsGrid = () => {
    // 3 per row for Sprinter / VIP 30 (1 left, aisle, 2 right)
    // 4 per row for Standard 48 (2 left, aisle, 2 right)
    const seatsPerRow = isSprinter || isVip30 ? 3 : 4;
    const totalRows = Math.ceil(totalSeats / seatsPerRow);
    const rows = [];

    for (let r = 1; r <= totalRows; r++) {
      const rowSeats: (BusSeat | null)[] = [];

      if (isSprinter || isVip30) {
        // 1 + 2 configuration
        const s1 = (r - 1) * 3 + 1;
        const s2 = (r - 1) * 3 + 2;
        const s3 = (r - 1) * 3 + 3;

        rowSeats.push(s1 <= totalSeats ? getSeatObj(s1) : null);
        rowSeats.push(null); // Aisle
        rowSeats.push(s2 <= totalSeats ? getSeatObj(s2) : null);
        rowSeats.push(s3 <= totalSeats ? getSeatObj(s3) : null);
      } else {
        // 2 + 2 Standard configuration
        const s1 = (r - 1) * 4 + 1;
        const s2 = (r - 1) * 4 + 2;
        const s3 = (r - 1) * 4 + 3;
        const s4 = (r - 1) * 4 + 4;

        rowSeats.push(s1 <= totalSeats ? getSeatObj(s1) : null);
        rowSeats.push(s2 <= totalSeats ? getSeatObj(s2) : null);
        rowSeats.push(null); // Aisle
        rowSeats.push(s3 <= totalSeats ? getSeatObj(s3) : null);
        rowSeats.push(s4 <= totalSeats ? getSeatObj(s4) : null);
      }

      rows.push(
        <div key={r} className="web-bus-row">
          <span className="web-bus-row-num" title={`Sıra ${r}`}>
            {r}
          </span>
          {rowSeats.map((seat, idx) => {
            if (seat === null) {
              return <div key={`aisle-${idx}`} className="web-bus-aisle" />;
            }

            const isSelected = selectedSeats.includes(seat.seatNumber);
            const isBooked = seat.status === 'BOOKED';
            const isVendorHold = seat.status === 'LOCKED' && Boolean(seat.isVendorHold);
            const isOtherLocked = seat.status === 'LOCKED' && !isSelected && !isVendorHold;
            const isAvailable = seat.status === 'AVAILABLE' && !isSelected;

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
          })}
        </div>
      );
    }

    return rows;
  };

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
      <div className={`web-bus-chassis ${isSprinter ? 'sprinter-layout' : isVip30 ? 'vip-layout' : 'standard-layout'}`}>
        {/* Front of the Bus (Windshield & Driver) */}
        <div className="web-bus-front">
          <div className="web-bus-windshield">
            <span>{isSprinter ? 'Sprinter (VIP Transfer)' : isVip30 ? 'VIP Neoplan (30 Yer)' : 'Komfort Avtobus (Hərəkət İstiqaməti)'}</span>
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
