import React, { useState, useEffect, useMemo } from 'react';
import {
  QrCode,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Search,
  Bus,
  User,
  Users,
  Volume2,
  VolumeX,
  RotateCcw,
  CheckSquare,
  Square,
  MapPin,
} from 'lucide-react';
import { Modal, Button, Input, Badge } from '@toursales/ui';
import { GuideTourItem, PassengerInfo } from '@toursales/types';
import {
  vendorBookingApi,
  CheckInPayload,
  CheckInResult,
  selectNearestTourId,
  formatTourOptionDate,
  formatShortAzDate,
  isTourNotTodayByDates,
  extractBoardingWarnings,
} from '../../api/vendorBookingApi';
import { guideApi } from '../../../guide-portal/guideApi';
import './QrScannerModal.css';

export interface ExtendedCheckInResult extends CheckInResult {
  requiresSelection?: boolean;
  isDuplicate?: boolean;
  message?: string;
  bookingId?: string;
  passengers?: PassengerInfo[];
  remainingAmount?: number;
  hasRemainingDebt?: boolean;
  isNotTodayTour?: boolean;
  tourStartDate?: string | null;
  warnings?: string[];
  isFinancialMasked?: boolean;
}

interface QrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (result: ExtendedCheckInResult) => void;
}

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [tours, setTours] = useState<GuideTourItem[]>([]);
  const [toursLoading, setToursLoading] = useState(false);
  const [toursError, setToursError] = useState<string | null>(null);
  const [selectedTourId, setSelectedTourId] = useState('');

  const [code, setCode] = useState('');
  const [activeToken, setActiveToken] = useState('');
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<ExtendedCheckInResult | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [sessionScannedCount, setSessionScannedCount] = useState(0);

  const focusInput = () => {
    setTimeout(() => {
      const el = document.getElementById('qr-manual-code-input') as HTMLInputElement | null;
      el?.focus();
    }, 150);
  };

  useEffect(() => {
    if (!isOpen) {
      setCode('');
      setActiveToken('');
      setResult(null);
      setSelectedSeats([]);
      setError(null);
      setToursError(null);
      return;
    }

    let cancelled = false;
    setResult(null);
    setActiveToken('');
    setSelectedSeats([]);
    setError(null);
    setToursError(null);
    setToursLoading(true);

    guideApi
      .getGuideTours()
      .then((fetchedTours) => {
        if (cancelled) return;
        const list = Array.isArray(fetchedTours) ? fetchedTours : [];
        setTours(list);
        const nearestId = selectNearestTourId(list);
        setSelectedTourId(nearestId);
        if (nearestId) {
          focusInput();
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setTours([]);
        setSelectedTourId('');
        setToursError(
          err?.response?.data?.msg || err?.message || 'Turlar yüklənərkən xəta baş verdi.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setToursLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const selectedTour = useMemo(
    () => tours.find((t) => t.id === selectedTourId) || null,
    [tours, selectedTourId]
  );

  // Audio synthesizer via Web Audio API
  const playAudio = (type: 'success' | 'warning' | 'error') => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      if (type === 'success') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(587.33, ctx.currentTime);
        osc2.frequency.setValueAtTime(880, ctx.currentTime + 0.1);

        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start();
        osc1.stop(ctx.currentTime + 0.12);
        osc2.start(ctx.currentTime + 0.1);
        osc2.stop(ctx.currentTime + 0.4);
      } else {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, ctx.currentTime);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.35);
      }
    } catch {
      // Audio not supported or blocked, ignore
    }
  };

  const executeCheckIn = async (
    cleanCode: string,
    seatNumbers?: number[],
    explicitBookingNumber?: string
  ) => {
    if (!cleanCode) return;
    if (!selectedTourId) {
      playAudio('error');
      setError('Zəhmət olmasa yoxlamadan əvvəl tur seçin.');
      return;
    }

    try {
      setScanning(true);
      setError(null);

      const payload: CheckInPayload = {
        qrToken: cleanCode,
        tourId: selectedTourId,
        ...(explicitBookingNumber ? { bookingNumber: explicitBookingNumber } : {}),
        ...(seatNumbers && seatNumbers.length > 0 ? { seatNumbers } : {}),
      };

      const res = await vendorBookingApi.checkIn(payload);
      const data = res.data as ExtendedCheckInResult | undefined;

      if (data && data.requiresSelection) {
        setActiveToken(cleanCode);
        setResult(data);
        setSelectedSeats([]);
        return;
      }

      if (data && data.verified) {
        setActiveToken(cleanCode);
        setResult(data);
        setSelectedSeats([]);

        const isDuplicate = Boolean(data.alreadyCheckedIn || data.isDuplicate);
        if (isDuplicate) {
          playAudio('warning');
        } else {
          playAudio('success');
          const countDelta = data.seatNumbers?.length || seatNumbers?.length || 1;
          setSessionScannedCount((prev) => prev + countDelta);
          onSuccess?.(data);
        }
      } else {
        playAudio('error');
        setResult(null);
        setError(data?.message || 'Bilet tapılmadı və ya etibarsızdır.');
      }
    } catch (err: any) {
      playAudio('error');
      setResult(null);
      setError(err.response?.data?.msg || err.response?.data?.message || 'Yoxlama zamanı xəta baş verdi.');
    } finally {
      setScanning(false);
    }
  };

  const handleTourChange = (nextTourId: string) => {
    setSelectedTourId(nextTourId);
    setActiveToken('');
    setResult(null);
    setSelectedSeats([]);
    setError(null);
    focusInput();
  };

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanCode = code.trim();
    if (!cleanCode || !selectedTourId || toursLoading) return;
    setResult(null);
    await executeCheckIn(cleanCode);
  };

  const handleToggleSeat = (seatNumber: number) => {
    setSelectedSeats((prev) =>
      prev.includes(seatNumber) ? prev.filter((s) => s !== seatNumber) : [...prev, seatNumber]
    );
  };

  const pendingPassengers = (result?.passengers || []).filter((p) => !p.isCheckedIn);
  const allPendingSelected =
    pendingPassengers.length > 0 &&
    pendingPassengers.every((p) => selectedSeats.includes(p.seatNumber));

  const handleToggleSelectAll = () => {
    if (allPendingSelected) {
      setSelectedSeats([]);
    } else {
      setSelectedSeats(pendingPassengers.map((p) => p.seatNumber));
    }
  };

  const handleConfirmGroupCheckIn = async () => {
    if (!activeToken || !selectedTourId || selectedSeats.length === 0 || scanning) return;
    await executeCheckIn(activeToken, selectedSeats, result?.bookingNumber);
  };

  const handleInspectGroup = async () => {
    if (!activeToken || !selectedTourId || scanning) return;
    await executeCheckIn(activeToken, undefined, result?.bookingNumber);
  };

  const handleReset = () => {
    setCode('');
    setActiveToken('');
    setResult(null);
    setSelectedSeats([]);
    setError(null);
    focusInput();
  };

  const isDuplicateResult = Boolean(result?.alreadyCheckedIn || result?.isDuplicate);
  const selectedTourIsNotToday = selectedTour
    ? isTourNotTodayByDates(selectedTour.startDate, selectedTour.endDate)
    : false;
  const resultWarnings = useMemo(() => {
    if (!result) return [];
    return extractBoardingWarnings({
      remainingAmount: result.remainingAmount,
      hasRemainingDebt: result.hasRemainingDebt,
      isNotTodayTour: result.isNotTodayTour,
      tourStartDate: result.tourStartDate || selectedTour?.startDate,
      tourEndDate: selectedTour?.endDate,
      warnings: result.warnings,
    });
  }, [result, selectedTour]);
  const isUnnamedGroupBoarded =
    Boolean(result && !result.requiresSelection && (result.seatNumbers?.length || 0) > 1);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Canlı QR Bilet Skaneri və Minik Nəzarəti"
      size="md"
    >
      <div className="vendor-scanner-container">
        {/* Scanner Toolbar Controls */}
        <div className="vendor-scanner-top-bar">
          <div className="vendor-scanner-session-counter">
            <span className="text-secondary text-xs">Bu sessiyada oxunub:</span>
            <strong>{sessionScannedCount} sərnişin</strong>
          </div>

          <button
            type="button"
            className="vendor-scanner-sound-toggle"
            onClick={() => setSoundEnabled(!soundEnabled)}
            title={soundEnabled ? 'Səsi söndür' : 'Səsi aç'}
          >
            {soundEnabled ? (
              <span className="vsq-sound-pill vsq-sound-on">
                <Volume2 size={15} strokeWidth={1.75} />
                <span>Səs Açıq</span>
              </span>
            ) : (
              <span className="vsq-sound-pill vsq-sound-off">
                <VolumeX size={15} strokeWidth={1.75} />
                <span>Səssiz</span>
              </span>
            )}
          </button>
        </div>

        {/* Mandatory Tour Selection */}
        <div className="vqs-tour-selector-box">
          <label htmlFor="qr-scanner-tour-select" className="vqs-tour-selector-label">
            <MapPin size={14} />
            <span>Tur seçimi</span>
          </label>
          <select
            id="qr-scanner-tour-select"
            className="vqs-tour-select"
            value={selectedTourId}
            disabled={toursLoading || tours.length === 0 || scanning}
            onChange={(e) => handleTourChange(e.target.value)}
          >
            {toursLoading ? (
              <option value="">Turlar yüklənir...</option>
            ) : tours.length === 0 ? (
              <option value="">Aktiv və ya təhkim edilmiş tur tapılmadı</option>
            ) : (
              tours.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {formatTourOptionDate(t.startDate)}
                </option>
              ))
            )}
          </select>

          {toursError && <div className="vqs-tour-feedback is-error">{toursError}</div>}
          {!toursLoading && !toursError && tours.length === 0 && (
            <div className="vqs-tour-feedback">
              Bilet yoxlamaq üçün aktiv və ya sizə təhkim edilmiş tur mövcud olmalıdır.
            </div>
          )}
          {selectedTour && selectedTourIsNotToday && !result && (
            <div className="vqs-warning-banner">
              <AlertTriangle size={14} />
              <span>
                Bu turun səfər tarixi bu gün deyil ({formatShortAzDate(selectedTour.startDate)})
              </span>
            </div>
          )}
        </div>

        {/* Scanner Frame & Manual Code Input (hidden while selecting group) */}
        {!result?.requiresSelection && (
          <>
            <div className="vendor-scanner-camera-frame">
              <QrCode size={72} strokeWidth={1.5} className="vendor-scanner-qr-backdrop" />
              <span className="vendor-scanner-hint">
                Ştrix-kod oxuyucu cihazla oxudun və ya bilet kodunu aşağıdakı xanaya daxil edin.
                Mobil kamera skaneri üçün Minik səhifəsindən istifadə edin.
              </span>
            </div>

            <form onSubmit={handleVerify} className="vendor-scanner-input-row">
              <Input
                id="qr-manual-code-input"
                placeholder="Bilet nömrəsi və ya QR token (TS-..., TR-...)"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={scanning || toursLoading || !selectedTourId}
              />
              <Button
                type="submit"
                variant="primary"
                isLoading={scanning}
                disabled={!code.trim() || !selectedTourId || toursLoading}
              >
                <Search size={16} />
                <span>Yoxla</span>
              </Button>
            </form>
          </>
        )}

        {/* Group QR Selection Card ("Əvvəl gələnlər seçilir") */}
        {result?.requiresSelection && (
          <div className="vqs-group-card">
            <div className="vqs-group-header">
              <div>
                <div className="vqs-group-title-row">
                  <Badge variant="info" pill>
                    <Users size={12} /> Qrup Bileti
                  </Badge>
                  <strong className="vqs-group-booking-no">#{result.bookingNumber}</strong>
                </div>
                {result.tourTitle && <div className="vqs-group-tour">{result.tourTitle}</div>}
              </div>
            </div>

            {resultWarnings.length > 0 && (
              <div className="vqs-warnings-stack">
                {resultWarnings.map((warningText, idx) => (
                  <div key={idx} className="vqs-warning-banner">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{warningText}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="vqs-group-toolbar">
              <span className="vqs-group-subtitle">Əvvəl gələnləri seçin:</span>
              {pendingPassengers.length > 0 && (
                <button
                  type="button"
                  className="vqs-select-all-btn"
                  onClick={handleToggleSelectAll}
                >
                  {allPendingSelected ? 'Seçimi təmizlə' : 'Hamısını seç'}
                </button>
              )}
            </div>

            <div className="vqs-passenger-list">
              {(result.passengers || []).map((p) => {
                const isBoarded = Boolean(p.isCheckedIn);
                const isSelected = selectedSeats.includes(p.seatNumber);

                return (
                  <label
                    key={p.seatNumber}
                    className={`vqs-passenger-row ${
                      isBoarded ? 'is-boarded' : isSelected ? 'is-selected' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isBoarded || isSelected}
                      disabled={isBoarded || scanning}
                      onChange={() => !isBoarded && handleToggleSeat(p.seatNumber)}
                      className="vqs-checkbox-hidden"
                    />
                    <span className="vqs-checkbox-icon">
                      {isBoarded || isSelected ? (
                        <CheckSquare size={18} color={isBoarded ? '#10b981' : '#0284c7'} />
                      ) : (
                        <Square size={18} color="#94a3b8" />
                      )}
                    </span>

                    <span className="vqs-seat-pill">№{p.seatNumber}</span>

                    <div className="vqs-passenger-info">
                      <span className="vqs-passenger-name">{p.fullName}</span>
                      {(p.phone || p.finCode) && (
                        <span className="vqs-passenger-sub">
                          {p.phone}
                          {p.finCode ? ` • FİN: ${p.finCode}` : ''}
                        </span>
                      )}
                    </div>

                    <Badge variant={isBoarded ? 'success' : 'warning'} pill>
                      {isBoarded ? 'Minib' : 'Gözləyir'}
                    </Badge>
                  </label>
                );
              })}
            </div>

            <div className="vqs-group-actions">
              <Button
                type="button"
                variant="primary"
                isLoading={scanning}
                disabled={!selectedTourId || selectedSeats.length === 0 || scanning}
                onClick={handleConfirmGroupCheckIn}
                className="vqs-submit-btn"
              >
                <CheckCircle2 size={16} />
                <span>Seçilənləri Mindir ({selectedSeats.length})</span>
              </Button>

              <Button
                type="button"
                variant="secondary"
                disabled={scanning}
                onClick={handleReset}
              >
                <RotateCcw size={14} />
                <span>Başqa QR skan et</span>
              </Button>
            </div>
          </div>
        )}

        {/* Verification Success / Duplicate Result */}
        {result && !result.requiresSelection && (
          <div className="vendor-scanner-success-card">
            <div className={`vendor-success-icon-wrap ${isDuplicateResult ? 'warning' : 'success'}`}>
              {isDuplicateResult ? <AlertTriangle size={36} /> : <CheckCircle2 size={36} />}
            </div>

            <h3>{isDuplicateResult ? 'Təkrar Oxunuş' : 'Minik Təsdiqləndi!'}</h3>
            {isUnnamedGroupBoarded && (
              <Badge variant="info" pill>
                <Users size={12} /> Qrup Bileti ({result.seatNumbers.length} yer)
              </Badge>
            )}
            {isDuplicateResult && (
              <div className="vendor-scanner-already-badge">
                <AlertTriangle size={14} />
                <span>{result.message || 'Bu bilet artıq minikdən keçmişdi (Təkrar qeydiyyat)'}</span>
              </div>
            )}

            {resultWarnings.length > 0 && (
              <div className="vqs-warnings-stack">
                {resultWarnings.map((warningText, idx) => (
                  <div key={idx} className="vqs-warning-banner">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{warningText}</span>
                  </div>
                ))}
              </div>
            )}

            <p className="vendor-success-tour font-bold">{result.tourTitle}</p>
            {result.message && !isDuplicateResult && (
              <p className="vqs-confirmation-note">{result.message}</p>
            )}

            {result.seatNumbers && result.seatNumbers.length > 0 && (
              <div className="vendor-success-seats-row">
                <Bus size={18} />
                <span>Oturacaqlar:</span>
                <div className="vendor-seats-badges">
                  {result.seatNumbers.map((s) => (
                    <Badge key={s} variant="success" pill>
                      №{s}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {result.passengerNames && result.passengerNames.length > 0 && (
              <div className="vendor-success-passengers-list">
                {result.passengerNames.map((p, idx) => (
                  <div key={idx} className="vendor-passenger-name-item">
                    <User size={14} />
                    <span>{p}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="vqs-result-footer-actions">
              {activeToken && (result.passengers?.length || 0) > 1 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleInspectGroup}
                  disabled={scanning || !selectedTourId}
                >
                  <Users size={14} />
                  <span>Qrupa bax</span>
                </Button>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={handleReset}
                className="vendor-next-scan-btn"
              >
                <RotateCcw size={14} />
                <span>Başqa QR skan et</span>
              </Button>
            </div>
          </div>
        )}

        {/* Verification Error */}
        {error && (
          <div className="vendor-scanner-error-card">
            <XCircle size={28} className="shrink-0" />
            <div>
              <h4>Etibarsız Bilet</h4>
              <p>{error}</p>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
