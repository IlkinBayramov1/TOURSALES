import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  X,
  QrCode,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  User,
  Calendar,
  CreditCard,
  RotateCcw,
  Users,
  CheckSquare,
  Square,
  MapPin,
} from 'lucide-react';
import { Spinner } from '@toursales/ui';
import { BoardingActionResult, GuideTourItem, PassengerInfo } from '@toursales/types';
import {
  vendorBookingApi,
  selectNearestTourId,
  formatTourOptionDate,
  formatShortAzDate,
  isTourNotTodayByDates,
  extractBoardingWarnings,
} from '../../../bookings/api/vendorBookingApi';
import { guideApi } from '../../../guide-portal/guideApi';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import './QuickCheckInModal.css';

export interface QuickCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export const QuickCheckInModal: React.FC<QuickCheckInModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { activeAgencyRole } = useVendorAuth();
  const [tours, setTours] = useState<GuideTourItem[]>([]);
  const [toursLoading, setToursLoading] = useState<boolean>(false);
  const [toursError, setToursError] = useState<string | null>(null);
  const [selectedTourId, setSelectedTourId] = useState<string>('');

  const [ticketInput, setTicketInput] = useState<string>('');
  const [searching, setSearching] = useState<boolean>(false);
  const [checkingIn, setCheckingIn] = useState<boolean>(false);
  const [togglingSeat, setTogglingSeat] = useState<number | null>(null);
  const [foundBooking, setFoundBooking] = useState<any | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successAnimation, setSuccessAnimation] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setTicketInput('');
      setFoundBooking(null);
      setSelectedSeats([]);
      setErrorMsg(null);
      setToursError(null);
      setSuccessAnimation(false);
      return;
    }

    let cancelled = false;
    setTicketInput('');
    setFoundBooking(null);
    setSelectedSeats([]);
    setErrorMsg(null);
    setToursError(null);
    setSuccessAnimation(false);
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
          setTimeout(() => {
            inputRef.current?.focus();
          }, 100);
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

  const handleTourChange = (nextTourId: string) => {
    setSelectedTourId(nextTourId);
    setFoundBooking(null);
    setSelectedSeats([]);
    setErrorMsg(null);
    setSuccessAnimation(false);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 80);
  };

  const applyBoardingActionResult = (
    actionResult: BoardingActionResult | undefined,
    fallbackCheckedIn: boolean,
    affectedSeats?: number[]
  ) => {
    if (!actionResult && affectedSeats === undefined) return;
    setFoundBooking((prev: any) => {
      if (!prev) return prev;
      const serverPassengers = Array.isArray(actionResult?.passengers)
        ? actionResult.passengers
        : null;
      const nextIsChecked = actionResult?.isCheckedIn ?? fallbackCheckedIn;
      const nextCheckedAt =
        actionResult?.checkedInAt !== undefined
          ? actionResult.checkedInAt
          : nextIsChecked
          ? new Date().toISOString()
          : null;

      let updatedPassengers: PassengerInfo[] = prev.passengers;
      if (serverPassengers && serverPassengers.length > 0) {
        updatedPassengers = serverPassengers;
      } else if (Array.isArray(prev.passengers)) {
        updatedPassengers = prev.passengers.map((p: PassengerInfo) => {
          if (affectedSeats && !affectedSeats.includes(p.seatNumber)) {
            return p;
          }
          return {
            ...p,
            isCheckedIn: nextIsChecked,
            checkedInAt: nextCheckedAt,
          };
        });
      }

      const allChecked =
        Array.isArray(updatedPassengers) && updatedPassengers.length > 0
          ? updatedPassengers.every((p) => p.isCheckedIn)
          : nextIsChecked;

      return {
        ...prev,
        isCheckedIn: allChecked,
        checkedInAt: nextCheckedAt,
        passengers: updatedPassengers,
        isNotTodayTour: actionResult?.isNotTodayTour ?? prev.isNotTodayTour,
        tourStartDate: actionResult?.tourStartDate ?? prev.tourStartDate,
        warnings: actionResult?.warnings ?? prev.warnings,
        remainingAmount:
          actionResult?.remainingAmount !== undefined
            ? actionResult.remainingAmount
            : prev.remainingAmount,
        hasRemainingDebt:
          actionResult?.hasRemainingDebt !== undefined
            ? actionResult.hasRemainingDebt
            : prev.hasRemainingDebt,
      };
    });
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = ticketInput.trim();
    if (!query) return;
    if (!selectedTourId) {
      setErrorMsg('Zəhmət olmasa əvvəlcə tur seçin.');
      return;
    }

    try {
      setSearching(true);
      setErrorMsg(null);
      setFoundBooking(null);
      setSelectedSeats([]);
      setSuccessAnimation(false);

      const res = await vendorBookingApi.getBookings({
        search: query,
        tourId: selectedTourId,
      });
      const items = res.data || [];

      if (items.length === 0) {
        try {
          const qrRes = await vendorBookingApi.checkIn({
            qrToken: query,
            tourId: selectedTourId,
          });
          const qrData = qrRes.data;
          if (qrData?.requiresSelection) {
            setFoundBooking({
              id: qrData.bookingId || qrData.bookingNumber || query,
              bookingNumber: qrData.bookingNumber || query,
              qrToken: query,
              tourId: qrData.tourId || selectedTourId,
              requiresSelection: true,
              passengers: qrData.passengers || [],
              remainingAmount: qrData.remainingAmount,
              hasRemainingDebt: qrData.hasRemainingDebt,
              isNotTodayTour: qrData.isNotTodayTour,
              tourStartDate: qrData.tourStartDate,
              warnings: qrData.warnings,
              isFinancialMasked: qrData.isFinancialMasked,
              paymentStatus: qrData.hasRemainingDebt ? 'PARTIALLY_PAID' : 'PAID',
              isCheckedIn: false,
              tour: {
                title: qrData.tourTitle || selectedTour?.title,
                startDate: qrData.tourStartDate || selectedTour?.startDate,
                endDate: selectedTour?.endDate,
              },
            });
            return;
          }
          if (qrData?.verified) {
            const seats: number[] = qrData.seatNumbers || [];
            const names: string[] = qrData.passengerNames || [];
            const builtPassengers: PassengerInfo[] =
              Array.isArray(qrData.passengers) && qrData.passengers.length > 0
                ? qrData.passengers
                : seats.map((seatNum, idx) => ({
                    seatNumber: seatNum,
                    fullName: names[idx] || names[0] || 'Sərnişin',
                    phone: '',
                    isCheckedIn: true,
                    checkedInAt: qrData.checkedInAt || null,
                  }));
            const isAlreadyChecked = Boolean(qrData.alreadyCheckedIn);
            setFoundBooking({
              id: qrData.bookingId || qrData.bookingNumber || query,
              bookingNumber: qrData.bookingNumber || query,
              qrToken: query,
              tourId: qrData.tourId || selectedTourId,
              requiresSelection: false,
              alreadyCheckedIn: isAlreadyChecked,
              passengerNames: qrData.passengerNames,
              seatNumbers: qrData.seatNumbers,
              passengers: builtPassengers,
              remainingAmount: qrData.remainingAmount,
              hasRemainingDebt: qrData.hasRemainingDebt,
              isNotTodayTour: qrData.isNotTodayTour,
              tourStartDate: qrData.tourStartDate,
              warnings: qrData.warnings,
              isFinancialMasked: qrData.isFinancialMasked,
              paymentStatus: qrData.hasRemainingDebt ? 'PARTIALLY_PAID' : 'PAID',
              isCheckedIn: builtPassengers.every((p) => p.isCheckedIn),
              checkedInAt: qrData.checkedInAt,
              tour: {
                title: qrData.tourTitle || selectedTour?.title,
                startDate: qrData.tourStartDate || selectedTour?.startDate,
                endDate: selectedTour?.endDate,
              },
            });
            if (!isAlreadyChecked) {
              setSuccessAnimation(true);
              onSuccess?.();
            }
            return;
          }
        } catch (qrErr: any) {
          const qrMsg = qrErr?.response?.data?.msg || qrErr?.response?.data?.message;
          const status = qrErr?.response?.status;
          if (qrMsg && status && status !== 404) {
            setErrorMsg(qrMsg);
            return;
          }
        }
        setErrorMsg(`"${query}" nömrəli bilet və ya aktiv sifariş bu turda tapılmadı.`);
        return;
      }

      const exactMatch =
        items.find(
          (b: any) =>
            b.bookingNumber?.toLowerCase() === query.toLowerCase() ||
            b.id?.toLowerCase() === query.toLowerCase()
        ) || items[0];

      setFoundBooking(exactMatch);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.msg || err.message || 'Axtarış zamanı xəta baş verdi.');
    } finally {
      setSearching(false);
    }
  };

  const handleSingleBoardingAction = async (shouldBoard: boolean) => {
    if (!foundBooking || !selectedTourId || checkingIn) return;

    try {
      setCheckingIn(true);
      setErrorMsg(null);
      const seatNumber =
        (foundBooking.seats || 1) <= 1 ? foundBooking.passengers?.[0]?.seatNumber : undefined;
      const payload = {
        tourId: selectedTourId,
        ...(seatNumber !== undefined ? { seatNumber } : {}),
      };
      const res = shouldBoard
        ? await vendorBookingApi.boardBooking(foundBooking.id, payload)
        : await vendorBookingApi.undoBoardBooking(foundBooking.id, payload);

      applyBoardingActionResult(res.data, shouldBoard);

      if (shouldBoard && !res.data?.alreadyCheckedIn) {
        setSuccessAnimation(true);
      } else if (!shouldBoard) {
        setSuccessAnimation(false);
      }
      onSuccess?.();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.msg || err?.response?.data?.message || err.message || 'Minik statusu yenilənərkən xəta baş verdi.'
      );
    } finally {
      setCheckingIn(false);
    }
  };

  const handlePassengerBoardingAction = async (passenger: PassengerInfo) => {
    if (!foundBooking || !selectedTourId || togglingSeat !== null || checkingIn) return;
    const shouldBoard = !passenger.isCheckedIn;

    try {
      setTogglingSeat(passenger.seatNumber);
      setErrorMsg(null);
      const payload = {
        tourId: selectedTourId,
        seatNumber: passenger.seatNumber,
      };
      const res = shouldBoard
        ? await vendorBookingApi.boardBooking(foundBooking.id, payload)
        : await vendorBookingApi.undoBoardBooking(foundBooking.id, payload);

      applyBoardingActionResult(res.data, shouldBoard, [passenger.seatNumber]);

      setSelectedSeats((prev) => prev.filter((s) => s !== passenger.seatNumber));
      if (shouldBoard && !res.data?.alreadyCheckedIn) {
        setSuccessAnimation(true);
      }
      onSuccess?.();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.msg || err?.response?.data?.message || err.message || 'Minik statusu yenilənərkən xəta baş verdi.'
      );
    } finally {
      setTogglingSeat(null);
    }
  };

  const handleBoardSelectedSeats = async () => {
    if (!foundBooking || !selectedTourId || selectedSeats.length === 0 || checkingIn) return;

    try {
      setCheckingIn(true);
      setErrorMsg(null);

      const res = await vendorBookingApi.boardBooking(foundBooking.id, {
        tourId: selectedTourId,
        seatNumbers: selectedSeats,
      });

      applyBoardingActionResult(res.data, true, selectedSeats);
      setSelectedSeats([]);
      if (!res.data?.alreadyCheckedIn) {
        setSuccessAnimation(true);
      }
      onSuccess?.();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.msg || err?.response?.data?.message || err.message || 'Seçilmiş sərnişinlər mindirilə bilmədi.'
      );
    } finally {
      setCheckingIn(false);
    }
  };

  const handleToggleSeatCheckbox = (seatNumber: number) => {
    setSelectedSeats((prev) =>
      prev.includes(seatNumber) ? prev.filter((s) => s !== seatNumber) : [...prev, seatNumber]
    );
  };

  if (!isOpen) return null;

  const isFinancialMasked =
    activeAgencyRole === 'GUIDE' || Boolean(foundBooking?.isFinancialMasked);

  const passengersList: PassengerInfo[] = Array.isArray(foundBooking?.passengers)
    ? foundBooking.passengers
    : [];
  const isGroupBooking = passengersList.length > 1;
  const pendingPassengers = passengersList.filter((p) => !p.isCheckedIn);
  const allPendingSelected =
    pendingPassengers.length > 0 &&
    pendingPassengers.every((p) => selectedSeats.includes(p.seatNumber));

  const remainingAmount = Number(
    foundBooking?.remainingAmount !== undefined && foundBooking?.remainingAmount !== null
      ? foundBooking.remainingAmount
      : !isFinancialMasked && foundBooking?.totalAmount !== undefined
      ? Math.max(0, Number(foundBooking.totalAmount || 0) - Number(foundBooking.paidAmount || 0))
      : 0
  );
  const hasDebt = Boolean(foundBooking?.hasRemainingDebt) || remainingAmount > 0;

  const selectedTourIsNotToday = selectedTour
    ? isTourNotTodayByDates(selectedTour.startDate, selectedTour.endDate)
    : false;

  const bookingWarnings = foundBooking
    ? extractBoardingWarnings({
        remainingAmount,
        hasRemainingDebt: hasDebt,
        paymentStatus: foundBooking.paymentStatus,
        isNotTodayTour: foundBooking.isNotTodayTour,
        tourStartDate:
          foundBooking.tourStartDate || foundBooking.tour?.startDate || selectedTour?.startDate,
        tourEndDate: foundBooking.tour?.endDate || selectedTour?.endDate,
        warnings: foundBooking.warnings,
        boardingWarnings: foundBooking.boardingWarnings,
      })
    : [];

  const leadPassengerName =
    passengersList[0]?.fullName ||
    [foundBooking?.passengerName, foundBooking?.passengerSurname].filter(Boolean).join(' ') ||
    'Sərnişin';

  return (
    <div className="quick-checkin-overlay" onClick={onClose}>
      <div
        className="quick-checkin-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="quick-checkin-header">
          <div className="quick-checkin-badge">
            <QrCode size={16} />
            <span>Sürətli Minik Qeydiyyatı</span>
          </div>
          <button type="button" className="quick-checkin-btn-close" onClick={onClose} title="Bağla">
            <X size={18} />
          </button>
        </div>

        {/* Tour Selector & Input Bar */}
        <div className="quick-checkin-search-section">
          <div className="qc-tour-selector-box">
            <label htmlFor="quick-checkin-tour-select" className="qc-tour-selector-label">
              <MapPin size={14} />
              <span>Tur seçimi</span>
            </label>
            <select
              id="quick-checkin-tour-select"
              className="qc-tour-select"
              value={selectedTourId}
              disabled={toursLoading || tours.length === 0 || searching || checkingIn}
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
            {toursError && <div className="qc-tour-feedback is-error">{toursError}</div>}
            {!toursLoading && !toursError && tours.length === 0 && (
              <div className="qc-tour-feedback">
                Bilet yoxlamaq üçün aktiv və ya sizə təhkim edilmiş tur mövcud olmalıdır.
              </div>
            )}
            {selectedTour && selectedTourIsNotToday && !foundBooking && (
              <div className="qc-warning-banner">
                <AlertTriangle size={14} />
                <span>
                  Bu turun səfər tarixi bu gün deyil ({formatShortAzDate(selectedTour.startDate)})
                </span>
              </div>
            )}
          </div>

          <h3 className="quick-checkin-prompt">Bilet və ya Sifariş Nömrəsini Daxil Edin</h3>
          <p className="quick-checkin-subprompt">
            Müştərinin elektron biletindəki nömrəni (məs: TR-123456) və ya QR kodu daxil edin
          </p>

          <form onSubmit={handleSearch} className="quick-checkin-form">
            <div className="quick-checkin-input-wrapper">
              <Search size={18} className="quick-checkin-input-icon" />
              <input
                ref={inputRef}
                type="text"
                placeholder="Bilet nömrəsi, sərnişin adı və ya QR..."
                value={ticketInput}
                onChange={(e) => setTicketInput(e.target.value)}
                disabled={toursLoading || !selectedTourId || searching}
                className="quick-checkin-input"
              />
            </div>
            <button
              type="submit"
              className="quick-checkin-btn-submit"
              disabled={searching || toursLoading || !selectedTourId || !ticketInput.trim()}
            >
              {searching ? <Spinner size="sm" /> : <Search size={16} />}
              <span>Axtar</span>
            </button>
          </form>
        </div>

        {/* Content Body */}
        <div className="quick-checkin-body">
          {errorMsg && (
            <div className="quick-checkin-alert alert-error">
              <AlertCircle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {foundBooking && (
            <div className={`quick-checkin-result-card ${successAnimation ? 'pulse-success' : ''}`}>
              {/* Passenger & Tour Details */}
              <div className="result-card-header">
                <div className="result-passenger-main">
                  <div className="result-avatar">
                    {isGroupBooking ? <Users size={22} /> : <User size={22} />}
                  </div>
                  <div>
                    <div className="qc-passenger-heading-row">
                      <h4 className="result-passenger-name">
                        {leadPassengerName}
                        {isGroupBooking ? ` (+${passengersList.length - 1} nəfər)` : ''}
                      </h4>
                      {isGroupBooking && (
                        <span className="qc-group-mode-pill">
                          {foundBooking.requiresSelection ? 'Qrup seçimi' : 'Qrup bileti'}
                        </span>
                      )}
                    </div>
                    <span className="result-booking-no">
                      Bilet №: <strong>{foundBooking.bookingNumber || foundBooking.id}</strong>
                    </span>
                  </div>
                </div>

                <div className="result-seat-box">
                  <span className="result-seat-label">Oturacaq</span>
                  <strong className="result-seat-number">
                    {passengersList.length > 0
                      ? passengersList.map((p) => `№${p.seatNumber}`).join(', ')
                      : foundBooking.busSeatNumber
                      ? `№ ${foundBooking.busSeatNumber}`
                      : `${foundBooking.seats || 1} yer`}
                  </strong>
                </div>
              </div>

              {/* Non-blocking Amber Warnings (Rule 2.4) */}
              {bookingWarnings.length > 0 && (
                <div className="qc-warnings-stack">
                  {bookingWarnings.map((warningText, idx) => (
                    <div key={idx} className="qc-warning-banner">
                      <AlertTriangle size={15} className="qc-warning-icon" />
                      <span>{warningText}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="result-details-grid">
                <div className="result-detail-item">
                  <Calendar size={14} className="detail-icon" />
                  <div>
                    <span className="detail-label">Tur</span>
                    <strong className="detail-value">
                      {foundBooking.tour?.title || foundBooking.tourTitle || selectedTour?.title || 'Seçilmiş Tur'}
                    </strong>
                  </div>
                </div>

                <div className="result-detail-item">
                  <CreditCard size={14} className="detail-icon" />
                  <div>
                    <span className="detail-label">
                      {isFinancialMasked ? 'Borc Vəziyyəti' : 'Ödəniş Vəziyyəti'}
                    </span>
                    {isFinancialMasked ? (
                      <strong className={`detail-value ${hasDebt ? 'status-pending' : 'status-paid'}`}>
                        {hasDebt
                          ? remainingAmount > 0
                            ? `Borc: ${remainingAmount} AZN`
                            : 'Borc var'
                          : 'Borc yoxdur'}
                      </strong>
                    ) : (
                      <strong
                        className={`detail-value status-${(foundBooking.paymentStatus || '').toLowerCase()}`}
                      >
                        {foundBooking.paymentStatus === 'PAID'
                          ? 'Tam Ödənilib'
                          : foundBooking.paymentStatus === 'PARTIALLY_PAID'
                          ? `Qismən Ödənilib (Qalıq: ${remainingAmount} AZN)`
                          : 'Ödəniş Gözləyir'}
                      </strong>
                    )}
                  </div>
                </div>
              </div>

              {/* Group vs Single Passenger Action Section */}
              <div className="result-action-section">
                {isGroupBooking ? (
                  <div className="qc-group-section">
                    <div className="qc-group-toolbar">
                      <span className="qc-group-title">
                        Qrup Sərnişinləri ({passengersList.filter((p) => p.isCheckedIn).length}/
                        {passengersList.length} minib)
                      </span>
                      {pendingPassengers.length > 0 && (
                        <button
                          type="button"
                          className="qc-select-all-btn"
                          onClick={() =>
                            setSelectedSeats(
                              allPendingSelected
                                ? []
                                : pendingPassengers.map((p) => p.seatNumber)
                            )
                          }
                        >
                          {allPendingSelected ? 'Seçimi təmizlə' : 'Hamısını seç'}
                        </button>
                      )}
                    </div>

                    <div className="qc-group-list">
                      {passengersList.map((p) => {
                        const isBoarded = Boolean(p.isCheckedIn);
                        const isSelected = selectedSeats.includes(p.seatNumber);
                        const isRowBusy = togglingSeat === p.seatNumber;

                        return (
                          <div
                            key={p.seatNumber}
                            className={`qc-group-row ${isBoarded ? 'boarded' : isSelected ? 'selected' : ''}`}
                          >
                            <label className="qc-group-row-left">
                              <input
                                type="checkbox"
                                checked={isBoarded || isSelected}
                                disabled={isBoarded || checkingIn}
                                onChange={() => !isBoarded && handleToggleSeatCheckbox(p.seatNumber)}
                                className="qc-checkbox-hidden"
                              />
                              <span className="qc-checkbox-icon">
                                {isBoarded || isSelected ? (
                                  <CheckSquare size={17} color={isBoarded ? '#10b981' : '#0284c7'} />
                                ) : (
                                  <Square size={17} color="#94a3b8" />
                                )}
                              </span>
                              <span className="qc-seat-pill">№{p.seatNumber}</span>
                              <div className="qc-passenger-text">
                                <strong>{p.fullName}</strong>
                                {p.phone && <small>{p.phone}</small>}
                              </div>
                            </label>

                            <button
                              type="button"
                              className={`qc-seat-action-btn ${isBoarded ? 'undo' : 'board'}`}
                              disabled={isRowBusy || checkingIn || !selectedTourId}
                              onClick={() => handlePassengerBoardingAction(p)}
                            >
                              {isRowBusy ? (
                                <Spinner size="sm" />
                              ) : isBoarded ? (
                                <>
                                  <RotateCcw size={13} />
                                  <span>Geri al</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 size={14} />
                                  <span>Mindir</span>
                                </>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {pendingPassengers.length > 0 && (
                      <button
                        type="button"
                        className="btn-confirm-checkin"
                        disabled={selectedSeats.length === 0 || checkingIn || !selectedTourId}
                        onClick={handleBoardSelectedSeats}
                      >
                        {checkingIn ? (
                          <Spinner size="sm" />
                        ) : (
                          <>
                            <CheckCircle2 size={18} />
                            <span>Seçilənləri Mindir ({selectedSeats.length})</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                ) : foundBooking.isCheckedIn ? (
                  <div className="checked-in-banner">
                    <div className="checked-in-left">
                      <CheckCircle2 size={24} className="checked-icon" />
                      <div>
                        <strong>Sərnişin Minik Edib!</strong>
                        <span>
                          {foundBooking.checkedInAt
                            ? `Qeydiyyat vaxtı: ${new Date(foundBooking.checkedInAt).toLocaleTimeString('az-AZ')}`
                            : 'Minik uğurla təsdiqlənib'}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-undo-checkin"
                      onClick={() => handleSingleBoardingAction(false)}
                      disabled={checkingIn || !selectedTourId}
                    >
                      <RotateCcw size={14} />
                      <span>{checkingIn ? 'Dəyişdirilir...' : 'Geri al'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="pending-checkin-banner">
                    <button
                      type="button"
                      className="btn-confirm-checkin"
                      onClick={() => handleSingleBoardingAction(true)}
                      disabled={checkingIn || !selectedTourId}
                    >
                      {checkingIn ? (
                        <Spinner size="sm" />
                      ) : (
                        <>
                          <CheckCircle2 size={20} />
                          <span>Mindir (Minik Qeydiyyatı)</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {!foundBooking && !errorMsg && !searching && (
            <div className="quick-checkin-placeholder">
              <QrCode size={48} className="placeholder-icon" />
              <p>Avtobusa və ya tura minən sərnişinin bilet nömrəsini daxil edərək dərhal təsdiqləyin.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
