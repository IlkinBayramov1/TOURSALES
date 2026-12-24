import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  Calendar,
  X,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  ArrowRight,
  RefreshCw,
  Users,
  CheckSquare,
  Square,
  RotateCcw,
} from 'lucide-react';
import { guideApi, ScanQrResponse } from '../../guideApi';
import './CameraQrScannerModal.css';

interface CameraQrScannerModalProps {
  tourId: string;
  isOpen: boolean;
  onClose: () => void;
  onScanSuccess?: (res: ScanQrResponse) => void;
}

export const CameraQrScannerModal: React.FC<CameraQrScannerModalProps> = ({
  tourId,
  isOpen,
  onClose,
  onScanSuccess,
}) => {
  const [manualToken, setManualToken] = useState('');
  const [activeToken, setActiveToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ScanQrResponse | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loadingRef = useRef<boolean>(false);
  const lastScannedTokenRef = useRef<string>('');
  const lastScannedTimeRef = useRef<number>(0);

  useEffect(() => {
    loadingRef.current = loading;
  }, [loading]);

  // Play audio sound feedback
  const playBeep = (isSuccess: boolean) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const audioCtx = new AudioCtx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (isSuccess) {
        osc.frequency.setValueAtTime(800, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.2);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.2);
      } else {
        osc.frequency.setValueAtTime(300, audioCtx.currentTime);
        osc.frequency.setValueAtTime(200, audioCtx.currentTime + 0.15);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.3);
      }
    } catch {
      // Audio not supported or blocked
    }

    if (navigator.vibrate) {
      if (isSuccess) {
        navigator.vibrate([80, 50, 80]);
      } else {
        navigator.vibrate([200, 100, 200]);
      }
    }
  };

  // Start webcam
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setResult(null);
    setSelectedSeats([]);
    setActiveToken('');
    setManualToken('');
    setCameraError(null);
    lastScannedTokenRef.current = '';
    lastScannedTimeRef.current = 0;

    const startCamera = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Kamera dəstəklənmir və ya HTTPS tələb olunur.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
        });

        if (!isMounted) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      } catch (err: any) {
        if (isMounted) {
          if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
            setCameraError('Kamera icazəsi verilmədi. Brauzer tənzimləmələrindən icazə verin.');
          } else {
            setCameraError(err?.message || 'Kameranı açmaq mümkün olmadı. Zəhmət olmasa icazə verin.');
          }
        }
      }
    };

    startCamera();

    return () => {
      isMounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isOpen]);

  const handleScanToken = useCallback(
    async (tokenToVerify: string, seatNumbers?: number[], existingBookingNumber?: string) => {
      const cleanToken = tokenToVerify.trim();
      if (!cleanToken || loadingRef.current) return;

      if (!tourId) {
        playBeep(false);
        setResult({
          success: false,
          verified: false,
          message: 'Əvvəlcə tur seçilməlidir.',
        });
        return;
      }

      try {
        loadingRef.current = true;
        setLoading(true);
        const res = await guideApi.scanQrCheckIn({
          qrToken: cleanToken,
          ...(existingBookingNumber ? { bookingNumber: existingBookingNumber } : {}),
          tourId,
          ...(seatNumbers && seatNumbers.length > 0 ? { seatNumbers } : {}),
        });

        setActiveToken(cleanToken);
        setResult(res);

        if (res.requiresSelection) {
          // Pre-clear selection so guide picks arriving passengers ("Əvvəl gələnlər seçilir")
          setSelectedSeats([]);
          return;
        }

        const isDup = Boolean(res.isDuplicate || res.alreadyCheckedIn);
        playBeep(!isDup && Boolean(res.verified));

        if (res.verified && !isDup) {
          setSelectedSeats([]);
          onScanSuccess?.(res);
        }
      } catch (err: any) {
        playBeep(false);
        setResult({
          success: false,
          verified: false,
          message:
            err?.response?.data?.msg ||
            err?.response?.data?.message ||
            err?.message ||
            'Bilet tapılmadı və ya etibarsızdır.',
        });
      } finally {
        loadingRef.current = false;
        setLoading(false);
        setManualToken('');
      }
    },
    [tourId, onScanSuccess]
  );

  // Continuous Barcode / QR detection loop: native BarcodeDetector with cross-browser jsQR canvas fallback
  const isSelectingGroup = Boolean(result?.requiresSelection);

  // Re-attach active MediaStream when returning from group selection to camera view
  useEffect(() => {
    if (!isOpen || isSelectingGroup || cameraError) return;
    const video = videoRef.current;
    const stream = streamRef.current;
    if (video && stream && video.srcObject !== stream) {
      video.srcObject = stream;
      video.play().catch(() => {});
    }
  }, [isOpen, isSelectingGroup, cameraError]);

  useEffect(() => {
    if (!isOpen || cameraError || isSelectingGroup) return;

    let intervalId: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;
    let isDetecting = false;

    const processDecodedToken = (raw: string) => {
      const clean = raw.trim();
      if (!clean) return;
      const now = Date.now();
      // Avoid scanning same token repeatedly within 3 seconds
      if (clean !== lastScannedTokenRef.current || now - lastScannedTimeRef.current > 3000) {
        lastScannedTokenRef.current = clean;
        lastScannedTimeRef.current = now;
        handleScanToken(clean);
      }
    };

    const startJsQrLoop = () => {
      if (cancelled) return;
      intervalId = setInterval(() => {
        const video = videoRef.current;
        const canvas = canvasRef.current;
        if (!video || !canvas || video.readyState < 2 || loadingRef.current) return;

        const rawW = video.videoWidth;
        const rawH = video.videoHeight;
        if (!rawW || !rawH) return;

        const scale = rawW > 640 ? 640 / rawW : 1;
        const width = Math.max(1, Math.round(rawW * scale));
        const height = Math.max(1, Math.round(rawH * scale));

        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;

        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, width, height);
        const imageData = ctx.getImageData(0, 0, width, height);
        const decoded = jsQR(imageData.data, width, height, {
          inversionAttempts: 'dontInvert',
        });

        if (decoded?.data) {
          processDecodedToken(decoded.data);
        }
      }, 350);
    };

    const startScannerLoop = async () => {
      const BarcodeDetectorCtor =
        typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined;

      if (BarcodeDetectorCtor) {
        try {
          if (typeof BarcodeDetectorCtor.getSupportedFormats === 'function') {
            const formats: string[] = await BarcodeDetectorCtor.getSupportedFormats();
            if (Array.isArray(formats) && !formats.includes('qr_code')) {
              startJsQrLoop();
              return;
            }
          }

          if (cancelled) return;
          const barcodeDetector = new BarcodeDetectorCtor({ formats: ['qr_code'] });

          intervalId = setInterval(async () => {
            const video = videoRef.current;
            if (!video || video.readyState < 2 || loadingRef.current || isDetecting) return;
            isDetecting = true;
            try {
              const barcodes = await barcodeDetector.detect(video);
              if (barcodes.length > 0 && barcodes[0].rawValue) {
                processDecodedToken(String(barcodes[0].rawValue));
              }
            } catch {
              // Ignore transient frame detection errors
            } finally {
              isDetecting = false;
            }
          }, 350);
          return;
        } catch {
          // Fall back to jsQR if BarcodeDetector constructor throws
        }
      }

      startJsQrLoop();
    };

    startScannerLoop();

    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
    };
  }, [isOpen, cameraError, isSelectingGroup, handleScanToken]);

  if (!isOpen) return null;

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleScanToken(manualToken);
  };

  const handleToggleSeat = (seatNum: number) => {
    setSelectedSeats((prev) =>
      prev.includes(seatNum) ? prev.filter((s) => s !== seatNum) : [...prev, seatNum]
    );
  };

  const pendingGroupPassengers = (result?.passengers || []).filter((p) => !p.isCheckedIn);
  const allPendingSelected =
    pendingGroupPassengers.length > 0 &&
    pendingGroupPassengers.every((p) => selectedSeats.includes(p.seatNumber));

  const handleToggleSelectAll = () => {
    if (allPendingSelected) {
      setSelectedSeats([]);
    } else {
      setSelectedSeats(pendingGroupPassengers.map((p) => p.seatNumber));
    }
  };

  const handleConfirmSelected = () => {
    if (!activeToken || selectedSeats.length === 0 || loading) return;
    handleScanToken(activeToken, selectedSeats, result?.bookingNumber);
  };

  const handleInspectGroup = () => {
    if (!activeToken || loading) return;
    handleScanToken(activeToken, undefined, result?.bookingNumber);
  };

  const handleResetScan = () => {
    setResult(null);
    setSelectedSeats([]);
    setActiveToken('');
    setManualToken('');
    lastScannedTokenRef.current = '';
    lastScannedTimeRef.current = 0;
  };

  const isDuplicateResult = Boolean(result?.isDuplicate || result?.alreadyCheckedIn);

  const renderBoardingWarnings = (res: ScanQrResponse) => {
    const hasDebt = Boolean(res.hasRemainingDebt || (res.remainingAmount ?? 0) > 0);
    const isNotToday = Boolean(res.isNotTodayTour);
    const rawWarnings = Array.isArray(res.warnings) ? res.warnings.filter(Boolean) : [];

    if (!hasDebt && !isNotToday && rawWarnings.length === 0) {
      return null;
    }

    const formattedStartDate = res.tourStartDate
      ? new Date(res.tourStartDate).toLocaleDateString('az-AZ')
      : null;

    const bannerMessages = [...rawWarnings];
    if (
      isNotToday &&
      !bannerMessages.some((w) => w.toLowerCase().includes('bu gün') || w.toLowerCase().includes('tarix'))
    ) {
      bannerMessages.unshift(
        'Diqqət: Bu turun səfər tarixi bu gün deyil — minik yoxlaması mümkündür, lakin tarixə diqqət edin.'
      );
    }

    return (
      <div className="qr-warnings-stack">
        {(hasDebt || isNotToday) && (
          <div className="qr-warning-badges-row">
            {hasDebt && (
              <span className="qr-debt-warning-pill">
                <AlertTriangle size={13} />
                <span>
                  {(res.remainingAmount ?? 0) > 0
                    ? `Qalıq borc: ${res.remainingAmount} AZN`
                    : 'Qalıq borc var'}
                </span>
              </span>
            )}
            {isNotToday && (
              <span className="qr-date-warning-pill">
                <Calendar size={13} />
                <span>
                  Tur tarixi bu gün deyil{formattedStartDate ? ` (${formattedStartDate})` : ''}
                </span>
              </span>
            )}
          </div>
        )}

        {bannerMessages.length > 0 && (
          <div className="qr-amber-warning-banner" role="status">
            <AlertTriangle size={15} className="qr-amber-warning-icon" />
            <div className="qr-amber-warning-text">
              {bannerMessages.map((msg, idx) => (
                <div key={idx}>{msg}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="qr-scanner-overlay" onClick={onClose}>
      <div className="qr-scanner-card" onClick={(e) => e.stopPropagation()}>
        <div className="qr-scanner-header">
          <div className="qr-scanner-title">
            <Camera size={20} color="#0284c7" />
            <span>Kamera ilə QR Skan</span>
          </div>
          <button className="qr-close-btn" onClick={onClose} aria-label="Bağla">
            <X size={20} />
          </button>
        </div>

        {!result?.requiresSelection && (
          <div className="qr-video-wrapper">
            {cameraError ? (
              <div style={{ color: '#9ca3af', textAlign: 'center', padding: '1rem', fontSize: '0.875rem' }}>
                <p>{cameraError}</p>
                <p style={{ fontSize: '0.75rem', marginTop: '0.25rem' }}>
                  Bilet nömrəsini aşağıdakı xanaya daxil edə bilərsiniz.
                </p>
              </div>
            ) : (
              <>
                <video ref={videoRef} className="qr-video" playsInline muted autoPlay />
                <canvas ref={canvasRef} className="qr-hidden-canvas" aria-hidden="true" />
                <div className="qr-target-box">
                  <div className="qr-scan-line" />
                </div>
              </>
            )}
          </div>
        )}

        <div className="qr-scanner-footer">
          {/* Group Selection UI ("Əvvəl gələnlər seçilir") */}
          {result?.requiresSelection && (
            <div className="qr-group-selection-box">
              <div className="qr-group-header">
                <div>
                  <div className="qr-group-booking-row">
                    <span className="qr-group-badge">
                      <Users size={13} />
                      <span>Qrup Bileti</span>
                    </span>
                    {result.bookingNumber && (
                      <strong className="qr-group-booking-no">#{result.bookingNumber}</strong>
                    )}
                  </div>
                  {result.tourTitle && <div className="qr-group-tour-title">{result.tourTitle}</div>}
                </div>
              </div>

              {renderBoardingWarnings(result)}

              <div className="qr-group-toolbar">
                <span className="qr-group-subtitle">Əvvəl gələnləri seçin:</span>
                {pendingGroupPassengers.length > 0 && (
                  <button
                    type="button"
                    className="qr-select-all-btn"
                    onClick={handleToggleSelectAll}
                  >
                    {allPendingSelected ? 'Seçimi təmizlə' : 'Hamısını seç'}
                  </button>
                )}
              </div>

              <div className="qr-group-passenger-list">
                {(result.passengers || []).map((p) => {
                  const isBoarded = Boolean(p.isCheckedIn);
                  const isSelected = selectedSeats.includes(p.seatNumber);

                  return (
                    <label
                      key={p.seatNumber}
                      className={`qr-group-passenger-row ${
                        isBoarded ? 'is-boarded' : isSelected ? 'is-selected' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isBoarded || isSelected}
                        disabled={isBoarded || loading}
                        onChange={() => !isBoarded && handleToggleSeat(p.seatNumber)}
                        className="qr-group-checkbox-native"
                      />
                      <span className="qr-group-checkbox-icon">
                        {isBoarded || isSelected ? (
                          <CheckSquare size={18} color={isBoarded ? '#10b981' : '#0284c7'} />
                        ) : (
                          <Square size={18} color="#94a3b8" />
                        )}
                      </span>

                      <span className="qr-group-seat-pill">№{p.seatNumber}</span>

                      <div className="qr-group-passenger-meta">
                        <span className="qr-group-passenger-name">{p.fullName}</span>
                        {(p.phone || p.finCode) && (
                          <span className="qr-group-passenger-sub">
                            {p.phone}
                            {p.finCode ? ` • FİN: ${p.finCode}` : ''}
                          </span>
                        )}
                      </div>

                      <span className={`qr-group-status-pill ${isBoarded ? 'boarded' : 'pending'}`}>
                        {isBoarded ? 'Minib' : 'Gözləyir'}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="qr-group-actions">
                <button
                  type="button"
                  className="qr-group-submit-btn"
                  disabled={loading || selectedSeats.length === 0}
                  onClick={handleConfirmSelected}
                >
                  {loading ? (
                    <RefreshCw size={16} className="spin" />
                  ) : (
                    <CheckCircle2 size={16} />
                  )}
                  <span>Seçilənləri Mindir ({selectedSeats.length})</span>
                </button>

                <button
                  type="button"
                  className="qr-group-reset-btn"
                  onClick={handleResetScan}
                  disabled={loading}
                >
                  <RotateCcw size={14} />
                  <span>Başqa QR skan et</span>
                </button>
              </div>
            </div>
          )}

          {/* Standard Scan Result Box (Single / Submitted / Duplicate / Error) */}
          {result && !result.requiresSelection && (
            <div
              className={`qr-result-box ${
                result.verified && !isDuplicateResult
                  ? 'success'
                  : isDuplicateResult
                  ? 'duplicate'
                  : 'error'
              }`}
            >
              <div className="qr-result-header">
                {result.verified && !isDuplicateResult ? (
                  <>
                    <CheckCircle2 size={18} />
                    <span>Minik Qeydiyyatı Uğurla Təsdiqləndi!</span>
                  </>
                ) : isDuplicateResult ? (
                  <>
                    <AlertTriangle size={18} />
                    <span>Diqqət: Təkrar Skan!</span>
                  </>
                ) : (
                  <>
                    <AlertCircle size={18} />
                    <span>Xəta: Bilet Təsdiqlənmədi</span>
                  </>
                )}
              </div>
              <div className="qr-result-body">
                {renderBoardingWarnings(result)}
                {result.passengerNames && result.passengerNames.length > 0 && (
                  <div>
                    <strong>Sərnişin(lər):</strong> {result.passengerNames.join(', ')}
                  </div>
                )}
                {result.seatNumbers && result.seatNumbers.length > 0 && (
                  <div>
                    <strong>Oturacaq(lar):</strong> #{result.seatNumbers.join(', #')}
                  </div>
                )}
                {result.message && <div>{result.message}</div>}
                {result.checkedInAt && (
                  <div style={{ fontSize: '0.75rem', marginTop: '0.25rem', opacity: 0.85 }}>
                    Qeydiyyat vaxtı: {new Date(result.checkedInAt).toLocaleTimeString('az-AZ')}
                  </div>
                )}
              </div>

              <div className="qr-result-actions">
                {activeToken && (result.verified || isDuplicateResult) && (
                  <button
                    type="button"
                    className="qr-result-secondary-btn"
                    onClick={handleInspectGroup}
                    disabled={loading}
                  >
                    <Users size={13} />
                    <span>Qrupa bax</span>
                  </button>
                )}
                <button
                  type="button"
                  className="qr-result-secondary-btn"
                  onClick={handleResetScan}
                  disabled={loading}
                >
                  <RotateCcw size={13} />
                  <span>Başqa QR skan et</span>
                </button>
              </div>
            </div>
          )}

          {!result?.requiresSelection && (
            <form onSubmit={handleManualSubmit} className="qr-manual-input-box">
              <input
                type="text"
                className="qr-manual-input"
                placeholder="və ya bilet ID / QR token daxil edin..."
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                disabled={loading}
              />
              <button
                type="submit"
                disabled={loading || !manualToken.trim()}
                style={{
                  background: '#0284c7',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '0.5rem',
                  padding: '0 1rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.25rem',
                  fontWeight: 600,
                  opacity: loading || !manualToken.trim() ? 0.6 : 1,
                }}
              >
                {loading ? <RefreshCw size={16} className="spin" /> : <ArrowRight size={16} />}
                <span>Yoxla</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
