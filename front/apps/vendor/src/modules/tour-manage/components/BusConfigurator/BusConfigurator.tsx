import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bus,
  Car,
  Check,
  CheckCircle2,
  Crown,
  Eraser,
  Lock,
  Sparkles,
  Users,
  Wand2,
} from 'lucide-react';
import { Badge } from '@toursales/ui';
import {
  VEHICLE_CATALOG,
  VehicleSpec,
  BusType,
  VendorHoldSeatItem,
  resolveVehicleSpec,
  groupSeatsIntoLayoutRows,
} from '@toursales/types';
import './BusConfigurator.css';

export type { BusType };

type CategoryFilter = 'ALL' | 'MINI' | 'MICROBUS' | 'MIDIBUS_VIP' | 'COACH';

const CATEGORY_TABS: Array<{ key: CategoryFilter; label: string }> = [
  { key: 'ALL', label: 'Hamısı' },
  { key: 'MINI', label: 'Mini & Transfer' },
  { key: 'MICROBUS', label: 'Mikroavtobus' },
  { key: 'MIDIBUS_VIP', label: 'Midibus & VIP' },
  { key: 'COACH', label: 'Böyük Avtobus' },
];

const BLOCK_REASON_PRESETS = [
  'İstifadə olunmayacaq / Tutum limiti',
  'Bələdçi / Heyət',
  'Baqaj / Texniki zona',
  'VIP Ehtiyat',
] as const;

const HIGHLIGHTED_VEHICLE_CODES = new Set<string>(['MERCEDES_VIANO_20']);

function resolveActiveVehicleSpec(
  selectedType?: string | null,
  busCapacity?: number | null
): VehicleSpec {
  const trimmed = String(selectedType || '').trim();
  const specificCode = trimmed && trimmed.toLowerCase() !== 'bus' ? trimmed : undefined;
  return resolveVehicleSpec(specificCode, busCapacity);
}

function matchesCategoryFilter(spec: VehicleSpec, filter: CategoryFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'MIDIBUS_VIP') {
    return spec.category === 'MIDIBUS' || spec.category === 'VIP';
  }
  return spec.category === filter;
}

function renderVehicleIcon(spec: VehicleSpec) {
  if (spec.category === 'MINI') return <Car size={20} />;
  if (spec.category === 'VIP') return <Crown size={20} />;
  return <Bus size={20} />;
}

export interface BusConfiguratorProps {
  selectedType: BusType | string;
  busCapacity: number;
  vendorHoldSeats: VendorHoldSeatItem[];
  bookedSeatNumbers?: number[];
  onVehicleChange: (type: BusType, defaultCapacity: number) => void;
  onCapacityChange?: (capacity: number) => void;
  onVendorHoldSeatsChange?: (holds: VendorHoldSeatItem[]) => void;
}

export const BusConfigurator: React.FC<BusConfiguratorProps> = ({
  selectedType,
  busCapacity,
  vendorHoldSeats,
  bookedSeatNumbers = [],
  onVehicleChange,
  onCapacityChange,
  onVendorHoldSeatsChange,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [capacityDraft, setCapacityDraft] = useState<string>(String(busCapacity || 48));
  const [targetCapacityDraft, setTargetCapacityDraft] = useState<string>('');
  const [selectedReason, setSelectedReason] = useState<string>(BLOCK_REASON_PRESETS[0]);
  const [customReason, setCustomReason] = useState<string>('');

  const activeSpec = useMemo(
    () => resolveActiveVehicleSpec(selectedType, busCapacity),
    [selectedType, busCapacity]
  );

  const effectiveCapacity = useMemo(() => {
    const raw = Number(busCapacity);
    if (Number.isFinite(raw) && raw > 0) return Math.trunc(raw);
    return activeSpec.defaultCapacity;
  }, [busCapacity, activeSpec.defaultCapacity]);

  useEffect(() => {
    setCapacityDraft(String(effectiveCapacity));
  }, [effectiveCapacity]);

  const filteredVehicles = useMemo(
    () => VEHICLE_CATALOG.filter((v) => matchesCategoryFilter(v, categoryFilter)),
    [categoryFilter]
  );

  const bookedSet = useMemo(() => {
    const set = new Set<number>();
    for (const num of bookedSeatNumbers || []) {
      const parsed = Math.trunc(Number(num));
      if (Number.isInteger(parsed) && parsed > 0) {
        set.add(parsed);
      }
    }
    return set;
  }, [bookedSeatNumbers]);

  const maxBookedSeat = useMemo(() => {
    if (bookedSet.size === 0) return 0;
    return Math.max(...Array.from(bookedSet));
  }, [bookedSet]);

  const conflictingBookedSeats = useMemo(
    () => Array.from(bookedSet).filter((n) => n > effectiveCapacity).sort((a, b) => a - b),
    [bookedSet, effectiveCapacity]
  );

  const activeHolds = useMemo(() => {
    const deduped = new Map<number, VendorHoldSeatItem>();
    for (const item of vendorHoldSeats || []) {
      const seatNum = Math.trunc(Number(item?.seatNumber));
      if (
        !Number.isInteger(seatNum) ||
        seatNum < 1 ||
        seatNum > effectiveCapacity ||
        bookedSet.has(seatNum)
      ) {
        continue;
      }
      deduped.set(seatNum, {
        seatNumber: seatNum,
        reason: item?.reason?.trim() || BLOCK_REASON_PRESETS[0],
        ...(item?.userId ? { userId: item.userId } : {}),
        ...(item?.lockedAt ? { lockedAt: item.lockedAt } : {}),
      });
    }
    return Array.from(deduped.values()).sort((a, b) => a.seatNumber - b.seatNumber);
  }, [vendorHoldSeats, effectiveCapacity, bookedSet]);

  const holdMap = useMemo(
    () => new Map<number, VendorHoldSeatItem>(activeHolds.map((h) => [h.seatNumber, h])),
    [activeHolds]
  );

  const sellableCapacity = Math.max(0, effectiveCapacity - activeHolds.length);

  const effectiveReason = useMemo(() => {
    if (selectedReason === 'CUSTOM') {
      return customReason.trim() || 'Xüsusi Ehtiyat';
    }
    return selectedReason;
  }, [selectedReason, customReason]);

  const virtualSeats = useMemo(
    () => Array.from({ length: effectiveCapacity }, (_, idx) => ({ seatNumber: idx + 1 })),
    [effectiveCapacity]
  );

  const layoutRows = useMemo(
    () => groupSeatsIntoLayoutRows(virtualSeats, activeSpec.seatLayout),
    [virtualSeats, activeSpec.seatLayout]
  );

  const bookedInRangeCount = useMemo(
    () => Array.from(bookedSet).filter((n) => n >= 1 && n <= effectiveCapacity).length,
    [bookedSet, effectiveCapacity]
  );

  const minAllowedTargetCapacity = Math.max(1, bookedInRangeCount);
  const parsedTargetCap = parseInt(targetCapacityDraft, 10);
  const hasValidTargetInt =
    targetCapacityDraft.trim() !== '' &&
    Number.isInteger(parsedTargetCap) &&
    String(parsedTargetCap) === targetCapacityDraft.trim();
  const targetDiff = hasValidTargetInt ? effectiveCapacity - parsedTargetCap : 0;
  const canApplyTargetBlock =
    hasValidTargetInt &&
    parsedTargetCap >= minAllowedTargetCapacity &&
    parsedTargetCap < effectiveCapacity &&
    targetDiff > 0;

  const targetHelperError = useMemo(() => {
    if (!hasValidTargetInt) return null;
    if (parsedTargetCap < 1) {
      return 'Satış kapasitesi ən azı 1 nəfər olmalıdır.';
    }
    if (parsedTargetCap < bookedInRangeCount) {
      return `Artıq ${bookedInRangeCount} yer bron edilib; hədəf tutum ən azı ${bookedInRangeCount} olmalıdır.`;
    }
    if (parsedTargetCap >= effectiveCapacity) {
      return `Hədəf tutum fiziki yer sayından (${effectiveCapacity}) kiçik olmalıdır.`;
    }
    return null;
  }, [hasValidTargetInt, parsedTargetCap, bookedInRangeCount, effectiveCapacity]);

  const handlePhysicalCapacityChange = (rawValue: string) => {
    setCapacityDraft(rawValue);
    if (rawValue.trim() === '') return;
    const parsed = parseInt(rawValue, 10);
    if (!Number.isInteger(parsed)) return;
    if (parsed >= activeSpec.minCapacity && parsed <= activeSpec.maxCapacity) {
      onCapacityChange?.(parsed);
    }
  };

  const handlePhysicalCapacityBlur = () => {
    const parsed = parseInt(capacityDraft, 10);
    const clamped = Number.isFinite(parsed)
      ? Math.min(activeSpec.maxCapacity, Math.max(activeSpec.minCapacity, parsed))
      : activeSpec.defaultCapacity;
    setCapacityDraft(String(clamped));
    if (clamped !== effectiveCapacity) {
      onCapacityChange?.(clamped);
    }
  };

  const handleStepCapacity = (delta: number) => {
    const next = Math.min(
      activeSpec.maxCapacity,
      Math.max(activeSpec.minCapacity, effectiveCapacity + delta)
    );
    setCapacityDraft(String(next));
    if (next !== effectiveCapacity) {
      onCapacityChange?.(next);
    }
  };

  const handleToggleSeatBlock = (seatNumber: number) => {
    if (bookedSet.has(seatNumber) || !onVendorHoldSeatsChange) return;
    if (holdMap.has(seatNumber)) {
      onVendorHoldSeatsChange(activeHolds.filter((h) => h.seatNumber !== seatNumber));
    } else {
      const next = [
        ...activeHolds,
        { seatNumber, reason: effectiveReason },
      ].sort((a, b) => a.seatNumber - b.seatNumber);
      onVendorHoldSeatsChange(next);
    }
  };

  const handleApplyRearBlock = () => {
    if (!canApplyTargetBlock || !onVendorHoldSeatsChange) return;
    const seatsToBlock: VendorHoldSeatItem[] = [];
    for (let s = effectiveCapacity; s >= 1 && seatsToBlock.length < targetDiff; s--) {
      if (bookedSet.has(s)) continue;
      seatsToBlock.push({ seatNumber: s, reason: effectiveReason });
    }
    seatsToBlock.sort((a, b) => a.seatNumber - b.seatNumber);
    onVendorHoldSeatsChange(seatsToBlock);
  };

  const handleClearBlocks = () => {
    if (!onVendorHoldSeatsChange) return;
    onVendorHoldSeatsChange([]);
    setTargetCapacityDraft('');
  };

  return (
    <div className="vendor-bus-configurator">
      {/* Category Filter Bar */}
      <div className="vendor-bus-category-bar" role="tablist" aria-label="Nəqliyyat kateqoriyaları">
        {CATEGORY_TABS.map((tab) => {
          const count = VEHICLE_CATALOG.filter((v) => matchesCategoryFilter(v, tab.key)).length;
          const isActive = categoryFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              className={`vendor-bus-category-tab ${isActive ? 'active' : ''}`}
              onClick={() => setCategoryFilter(tab.key)}
            >
              <span>{tab.label}</span>
              <span className="vendor-bus-category-count">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Vehicle Catalog Grid */}
      <div className="vendor-bus-options-grid">
        {filteredVehicles.map((opt) => {
          const isSelected = activeSpec.code === opt.code;
          const isHighlighted = HIGHLIGHTED_VEHICLE_CODES.has(opt.code);

          return (
            <div
              key={opt.code}
              className={`vendor-bus-option-card ${isSelected ? 'selected' : ''} ${
                isHighlighted ? 'highlighted' : ''
              }`}
              onClick={() => onVehicleChange(opt.code, opt.defaultCapacity)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onVehicleChange(opt.code, opt.defaultCapacity);
                }
              }}
            >
              <div className="vendor-bus-option-header">
                <div className="vendor-bus-icon">{renderVehicleIcon(opt)}</div>
                <div className="vendor-bus-badges-wrap">
                  {isHighlighted && (
                    <span className="vendor-bus-featured-pill">
                      <Sparkles size={11} />
                      <span>Çox Seçilən</span>
                    </span>
                  )}
                  <Badge variant={isSelected ? 'primary' : 'neutral'} pill>
                    {opt.badge}
                  </Badge>
                </div>
              </div>

              <h4>{opt.name}</h4>
              <p>{opt.description}</p>

              <div className="vendor-bus-capacity-row">
                <div className="vendor-bus-capacity-meta">
                  <span className="vendor-bus-seats-tag">
                    <strong>{opt.defaultCapacity}</strong> Yer
                  </span>
                  <span className="vendor-bus-layout-pill">{opt.seatLayout.code} sxem</span>
                </div>
                {isSelected && (
                  <span className="vendor-selected-check">
                    <Check size={16} /> Seçildi
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Booked Seat Capacity Conflict Warning */}
      {maxBookedSeat > effectiveCapacity && (
        <div className="vendor-bus-conflict-alert" role="alert">
          <AlertTriangle size={20} className="vendor-bus-conflict-icon" />
          <div>
            <strong>Mövcud bronlarla yer tutumu ziddiyyəti!</strong>
            <p>
              Bu tur üzrə #{conflictingBookedSeats.join(', #')} nömrəli oturacaqlarda artıq sərnişin
              bronu mövcuddur. Seçilmiş nəqliyyat vasitəsinin tutumu ({effectiveCapacity} yer) bu
              oturacaqları əhatə etmir — ən azı <strong>{maxBookedSeat} yerlik</strong> nəqliyyat
              vasitəsi və ya tutum seçin.
            </p>
          </div>
        </div>
      )}

      {/* Selected Vehicle Fine-Tuning + Interactive Seat Blocking Section */}
      <div className="vendor-seat-blocking-panel">
        <div className="vendor-seat-blocking-header">
          <div>
            <h4>İnteraktiv Oturacaq Bloklama Bölməsi</h4>
            <p>
              Seçilmiş nəqliyyat: <strong>{activeSpec.name}</strong> •{' '}
              <span className="vendor-seat-layout-tag">{activeSpec.seatLayout.label}</span>
            </p>
          </div>

          <div className="vendor-physical-cap-control">
            <label htmlFor="bus-physical-capacity-input" className="vendor-physical-cap-label">
              Fiziki oturacaq sayı ({activeSpec.minCapacity}–{activeSpec.maxCapacity})
            </label>
            <div className="vendor-physical-cap-stepper">
              <button
                type="button"
                className="vendor-cap-step-btn"
                onClick={() => handleStepCapacity(-1)}
                disabled={effectiveCapacity <= activeSpec.minCapacity}
                aria-label="Oturacaq sayını azalt"
              >
                −
              </button>
              <input
                id="bus-physical-capacity-input"
                type="number"
                className="vendor-cap-number-input"
                min={activeSpec.minCapacity}
                max={activeSpec.maxCapacity}
                value={capacityDraft}
                onChange={(e) => handlePhysicalCapacityChange(e.target.value)}
                onBlur={handlePhysicalCapacityBlur}
              />
              <button
                type="button"
                className="vendor-cap-step-btn"
                onClick={() => handleStepCapacity(1)}
                disabled={effectiveCapacity >= activeSpec.maxCapacity}
                aria-label="Oturacaq sayını artır"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Live Summary KPI Bar */}
        <div className="vendor-seat-kpi-bar">
          <div className="vendor-seat-kpi-item">
            <span className="vendor-seat-kpi-label">Fiziki yer sayı</span>
            <strong className="vendor-seat-kpi-val">{effectiveCapacity}</strong>
          </div>
          <div className="vendor-seat-kpi-divider" />
          <div className="vendor-seat-kpi-item blocked">
            <span className="vendor-seat-kpi-label">Bloklanan</span>
            <strong className="vendor-seat-kpi-val">{activeHolds.length}</strong>
          </div>
          <div className="vendor-seat-kpi-divider" />
          <div className={`vendor-seat-kpi-item sellable ${sellableCapacity < 1 ? 'danger' : ''}`}>
            <span className="vendor-seat-kpi-label">Satış kapasitesi</span>
            <strong className="vendor-seat-kpi-val">{sellableCapacity} nəfər</strong>
          </div>
          {bookedInRangeCount > 0 && (
            <>
              <div className="vendor-seat-kpi-divider" />
              <div className="vendor-seat-kpi-item booked">
                <span className="vendor-seat-kpi-label">Bronlu</span>
                <strong className="vendor-seat-kpi-val">{bookedInRangeCount}</strong>
              </div>
            </>
          )}
        </div>

        {sellableCapacity < 1 && (
          <div className="vendor-sellable-zero-alert" role="alert">
            <AlertTriangle size={16} />
            <span>
              Satış üçün ən azı 1 açıq yer qalmalıdır. Zəhmət olmasa bloklanmış oturacaqlardan
              bəzilərini açın.
            </span>
          </div>
        )}

        {/* Controls Grid: Quick Target Helper + Block Reason Selector */}
        <div className="vendor-blocking-controls-grid">
          {/* Quick Target Capacity Helper */}
          <div className="vendor-blocking-control-card">
            <div className="vendor-control-card-title">
              <Wand2 size={15} />
              <span>Sürətli Tutum Köməkçisi</span>
            </div>
            <p className="vendor-control-card-hint">
              Məsələn, {effectiveCapacity} yerlik nəqliyyatda yalnız{' '}
              {Math.max(1, effectiveCapacity - 4)} nəfər satmaq üçün hədəf tutumu yazın.
            </p>
            <div className="vendor-target-helper-row">
              <div className="vendor-target-input-wrap">
                <label htmlFor="target-sellable-capacity-input" className="vendor-target-label">
                  Hədəf satış kapasitesi
                </label>
                <input
                  id="target-sellable-capacity-input"
                  type="number"
                  className="vendor-target-input"
                  min={minAllowedTargetCapacity}
                  max={Math.max(1, effectiveCapacity - 1)}
                  placeholder={`Məs: ${Math.max(1, effectiveCapacity - 4)}`}
                  value={targetCapacityDraft}
                  onChange={(e) => setTargetCapacityDraft(e.target.value)}
                />
              </div>

              <div className="vendor-target-actions">
                <button
                  type="button"
                  className="vendor-block-rear-btn"
                  disabled={!canApplyTargetBlock}
                  onClick={handleApplyRearBlock}
                >
                  <Lock size={14} />
                  <span>
                    {canApplyTargetBlock ? `Arxa ${targetDiff} yeri blokla` : 'Arxa yeri blokla'}
                  </span>
                </button>
                <button
                  type="button"
                  className="vendor-clear-blocks-btn"
                  disabled={activeHolds.length === 0}
                  onClick={handleClearBlocks}
                >
                  <Eraser size={14} />
                  <span>Bloku təmizlə</span>
                </button>
              </div>
            </div>
            {targetHelperError && (
              <p className="vendor-target-error">{targetHelperError}</p>
            )}
          </div>

          {/* Block Reason Selector */}
          <div className="vendor-blocking-control-card">
            <div className="vendor-control-card-title">
              <Lock size={15} />
              <span>Bloklama Səbəbi (klik zamanı tətbiq olunur)</span>
            </div>
            <div className="vendor-reason-chips">
              {BLOCK_REASON_PRESETS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  className={`vendor-reason-chip ${selectedReason === reason ? 'active' : ''}`}
                  onClick={() => setSelectedReason(reason)}
                >
                  {reason}
                </button>
              ))}
              <button
                type="button"
                className={`vendor-reason-chip ${selectedReason === 'CUSTOM' ? 'active' : ''}`}
                onClick={() => setSelectedReason('CUSTOM')}
              >
                Xüsusi mətn...
              </button>
            </div>
            {selectedReason === 'CUSTOM' && (
              <input
                type="text"
                className="vendor-custom-reason-input"
                placeholder="Məs: Fotoqraf / Əlavə baqaj yeri"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
              />
            )}
          </div>
        </div>

        {/* Dynamic Vehicle Schematic */}
        <div className="vendor-schematic-wrap">
          <div className="vendor-schematic-legend">
            <span className="vendor-legend-item">
              <span className="vendor-legend-dot available" /> Açıq (Satışda)
            </span>
            <span className="vendor-legend-item">
              <span className="vendor-legend-dot blocked" /> Bloklu ({activeHolds.length})
            </span>
            {bookedSet.size > 0 && (
              <span className="vendor-legend-item">
                <span className="vendor-legend-dot booked" /> Bronlu ({bookedSet.size} · dəyişməz)
              </span>
            )}
            <span className="vendor-schematic-tip">
              Oturacağa klikləyərək bloklayın və ya açın
            </span>
          </div>

          <div className="vendor-bus-chassis">
            <div className="vendor-bus-front">
              <div className="vendor-bus-windshield">
                {activeSpec.shortLabel} • {activeSpec.seatLayout.code} Sxem
              </div>
              <div className="vendor-bus-driver-bar">
                <span className="vendor-bus-door-pill">Ön Qapı</span>
                <span className="vendor-bus-driver-pill">Sürücü</span>
              </div>
            </div>

            <div className="vendor-bus-aisle-guide">
              <span>Sol Cərgə</span>
              <span className="vendor-aisle-center-badge">Dəhliz</span>
              <span>Sağ Cərgə</span>
            </div>

            <div className="vendor-bus-rows-container">
              {layoutRows.map((row) => (
                <div key={row.rowNumber} className="vendor-bus-layout-row">
                  <div
                    className="vendor-bus-side left"
                    style={
                      { '--seat-cols': activeSpec.seatLayout.leftCols } as React.CSSProperties
                    }
                  >
                    {row.leftSeats.map((seat) => {
                      const isBooked = bookedSet.has(seat.seatNumber);
                      const holdItem = holdMap.get(seat.seatNumber);
                      const isBlocked = Boolean(holdItem);

                      return (
                        <button
                          key={seat.seatNumber}
                          type="button"
                          disabled={isBooked}
                          onClick={() => handleToggleSeatBlock(seat.seatNumber)}
                          className={`vendor-cfg-seat ${
                            isBooked ? 'booked' : isBlocked ? 'blocked' : 'available'
                          }`}
                          title={
                            isBooked
                              ? `Oturacaq #${seat.seatNumber} — Sərnişin bronu (bloklana bilməz)`
                              : isBlocked
                              ? `Oturacaq #${seat.seatNumber} — Bloklu (${holdItem?.reason || 'Bloklu'}) • Açmaq üçün klikləyin`
                              : `Oturacaq #${seat.seatNumber} — Satışa açıqdır • Bloklamaq üçün klikləyin`
                          }
                        >
                          <span className="vendor-cfg-seat-num">#{seat.seatNumber}</span>
                          <span className="vendor-cfg-seat-icon">
                            {isBooked ? (
                              <Users size={12} />
                            ) : isBlocked ? (
                              <Lock size={12} />
                            ) : (
                              <CheckCircle2 size={12} />
                            )}
                          </span>
                          <span className="vendor-cfg-seat-state">
                            {isBooked ? 'Bronlu' : isBlocked ? 'Bloklu' : 'Açıq'}
                          </span>
                        </button>
                      );
                    })}
                    {Array.from({
                      length: Math.max(0, activeSpec.seatLayout.leftCols - row.leftSeats.length),
                    }).map((_, i) => (
                      <div
                        key={`ph-l-${row.rowNumber}-${i}`}
                        className="vendor-cfg-seat-placeholder"
                      />
                    ))}
                  </div>

                  <div className="vendor-bus-aisle-col">
                    <span className="vendor-bus-row-badge">{row.rowNumber}</span>
                  </div>

                  <div
                    className="vendor-bus-side right"
                    style={
                      { '--seat-cols': activeSpec.seatLayout.rightCols } as React.CSSProperties
                    }
                  >
                    {row.rightSeats.map((seat) => {
                      const isBooked = bookedSet.has(seat.seatNumber);
                      const holdItem = holdMap.get(seat.seatNumber);
                      const isBlocked = Boolean(holdItem);

                      return (
                        <button
                          key={seat.seatNumber}
                          type="button"
                          disabled={isBooked}
                          onClick={() => handleToggleSeatBlock(seat.seatNumber)}
                          className={`vendor-cfg-seat ${
                            isBooked ? 'booked' : isBlocked ? 'blocked' : 'available'
                          }`}
                          title={
                            isBooked
                              ? `Oturacaq #${seat.seatNumber} — Sərnişin bronu (bloklana bilməz)`
                              : isBlocked
                              ? `Oturacaq #${seat.seatNumber} — Bloklu (${holdItem?.reason || 'Bloklu'}) • Açmaq üçün klikləyin`
                              : `Oturacaq #${seat.seatNumber} — Satışa açıqdır • Bloklamaq üçün klikləyin`
                          }
                        >
                          <span className="vendor-cfg-seat-num">#{seat.seatNumber}</span>
                          <span className="vendor-cfg-seat-icon">
                            {isBooked ? (
                              <Users size={12} />
                            ) : isBlocked ? (
                              <Lock size={12} />
                            ) : (
                              <CheckCircle2 size={12} />
                            )}
                          </span>
                          <span className="vendor-cfg-seat-state">
                            {isBooked ? 'Bronlu' : isBlocked ? 'Bloklu' : 'Açıq'}
                          </span>
                        </button>
                      );
                    })}
                    {Array.from({
                      length: Math.max(0, activeSpec.seatLayout.rightCols - row.rightSeats.length),
                    }).map((_, i) => (
                      <div
                        key={`ph-r-${row.rowNumber}-${i}`}
                        className="vendor-cfg-seat-placeholder"
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="vendor-bus-rear">Arxa Salon / Baqaj</div>
          </div>
        </div>

        {/* Summary of currently blocked seats */}
        {activeHolds.length > 0 && (
          <div className="vendor-blocked-seats-summary">
            <span className="vendor-blocked-summary-title">
              Bloklanmış oturacaqlar ({activeHolds.length}):
            </span>
            <div className="vendor-blocked-pills-list">
              {activeHolds.map((h) => (
                <button
                  key={h.seatNumber}
                  type="button"
                  className="vendor-blocked-seat-chip"
                  onClick={() => handleToggleSeatBlock(h.seatNumber)}
                  title={`${h.reason || 'Bloklu'} — Kilidi açmaq üçün klikləyin`}
                >
                  <Lock size={11} />
                  <strong>#{h.seatNumber}</strong>
                  <span>{h.reason || 'Bloklu'}</span>
                  <span className="vendor-blocked-chip-x">×</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
