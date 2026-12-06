import { useState, useEffect, useCallback, useRef } from 'react';
import { SeatMatrix, BusSeat } from '@toursales/types';
import { bookingApi } from '../api/bookingApi';
import { useToast } from '../../../shared/context/ToastContext';
import { webSocketService, SeatLockedEvent, SeatReleasedEvent } from '../../../shared/services/webSocketService';
import { useAuth } from '../../../shared/context/AuthContext';

export const useSeatSelection = (tourId: string) => {
  const [seatMatrix, setSeatMatrix] = useState<SeatMatrix | null>(null);
  const [selectedSeats, setSelectedSeats] = useState<number[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [lockTimeRemaining, setLockTimeRemaining] = useState<number>(600); // 10 minutes in seconds (Master Plan)
  const [isSocketConnected, setIsSocketConnected] = useState<boolean>(webSocketService.isConnected());
  const { warning, error: toastError, success } = useToast();
  const { user } = useAuth();

  const selectedSeatsRef = useRef<number[]>([]);
  selectedSeatsRef.current = selectedSeats;

  const currentUserId = user?.id || webSocketService.getCurrentUserId();

  const fetchSeats = useCallback(async () => {
    if (!tourId) return;
    try {
      const data = await bookingApi.getSeats(tourId);
      if (data) {
        const seats = data.seats || (data as any).matrix || [];
        setSeatMatrix({
          ...data,
          seats,
        });
      }
    } catch (err: any) {
      toastError(err?.message || 'Oturacaq planı yüklənərkən xəta baş verdi');
    } finally {
      setLoading(false);
    }
  }, [tourId, toastError]);

  useEffect(() => {
    fetchSeats();
  }, [fetchSeats]);

  // Connect & Join Tour Socket Room for Real-Time Manifest Sync
  useEffect(() => {
    if (!tourId) return;

    webSocketService.connect(currentUserId);
    webSocketService.joinTour(tourId);
    setIsSocketConnected(webSocketService.isConnected());

    // Listen to real-time seat locks from other clients or vendor dashboard
    const unsubLock = webSocketService.onSeatsLocked((data: SeatLockedEvent) => {
      if (data.tourId !== tourId) return;

      const lockedNumbers = data.seatNumbers || [];
      const isLockedByMe = data.lockedBy === currentUserId;

      setSeatMatrix((prev) => {
        if (!prev) return prev;
        const currentSeats = prev.seats || (prev as any).matrix || [];
        const updated = currentSeats.map((s: BusSeat) => {
          if (lockedNumbers.includes(s.seatNumber)) {
            return {
              ...s,
              status: 'LOCKED' as const,
              isMine: isLockedByMe,
              lockedBy: data.lockedBy,
              lockExpiresAt: data.expiresAt,
              isVendorHold: Boolean(data.isVendorHold),
              holdReason: data.holdReason,
            };
          }
          return s;
        });

        const availableCount = updated.filter((s: BusSeat) => s.status === 'AVAILABLE').length;
        return {
          ...prev,
          seats: updated,
          availableSeats: availableCount,
        };
      });

      // Conflict detection: If locked by someone else and current user had it selected
      if (!isLockedByMe) {
        const mySelected = selectedSeatsRef.current;
        const conflicts = mySelected.filter((s) => lockedNumbers.includes(s));
        if (conflicts.length > 0) {
          warning(
            `Seçdiyiniz #${conflicts.join(', #')} nömrəli yer başqa istifadəçi və ya agentlik tərəfindən rezerv edildi.`,
            'Yer məşğul edildi'
          );
          setSelectedSeats((prev) => prev.filter((s) => !conflicts.includes(s)));
        }
      }
    });

    // Listen to real-time seat releases
    const unsubRelease = webSocketService.onSeatsReleased((data: SeatReleasedEvent) => {
      if (data.tourId !== tourId) return;

      const releasedNumbers = data.seatNumbers || [];

      setSeatMatrix((prev) => {
        if (!prev) return prev;
        const currentSeats = prev.seats || (prev as any).matrix || [];
        const updated = currentSeats.map((s: BusSeat) => {
          if (releasedNumbers.includes(s.seatNumber)) {
            return {
              ...s,
              status: 'AVAILABLE' as const,
              lockedBy: undefined,
              lockExpiresAt: undefined,
              isVendorHold: false,
              holdReason: undefined,
            };
          }
          return s;
        });

        const availableCount = updated.filter((s: BusSeat) => s.status === 'AVAILABLE').length;
        return {
          ...prev,
          seats: updated,
          availableSeats: availableCount,
        };
      });
    });

    return () => {
      unsubLock();
      unsubRelease();
      webSocketService.leaveTour(tourId);
    };
  }, [tourId, currentUserId, warning]);

  // 10-minute Lock timer countdown
  useEffect(() => {
    if (selectedSeats.length === 0) {
      setLockTimeRemaining(600);
      return;
    }

    const timer = setInterval(() => {
      setLockTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          warning('Oturacaqların 10 dəqiqəlik rezervasiya müddəti bitdi. Zəhmət olmasa yenidən seçin.', 'Müddət bitdi');
          setSelectedSeats([]);
          fetchSeats();
          return 600;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [selectedSeats.length, fetchSeats, warning]);

  const toggleSeat = async (seatNumber: number) => {
    if (selectedSeats.includes(seatNumber)) {
      // Deselect
      const updated = selectedSeats.filter((s) => s !== seatNumber);
      setSelectedSeats(updated);
      try {
        await bookingApi.releaseSeat(tourId, [seatNumber]);
      } catch {
        // ignore
      }
    } else {
      // Maximum 8 seats per booking
      if (selectedSeats.length >= 8) {
        warning('Bir sifarişdə ən çox 8 yer seçə bilərsiniz');
        return;
      }

      const updated = [...selectedSeats, seatNumber];
      setSelectedSeats(updated);
      setLockTimeRemaining(600); // 10 minutes

      try {
        await bookingApi.lockSeat(tourId, [seatNumber]);
      } catch (err: any) {
        // Rollback optimistic selection if another user or vendor grabbed it
        setSelectedSeats(selectedSeats.filter((s) => s !== seatNumber));
        toastError(err?.message || 'Bu yer artıq başqa müştəri tərəfindən seçilib');
        fetchSeats();
      }
    }
  };

  const extendLock = async () => {
    if (selectedSeats.length === 0) return;
    try {
      await bookingApi.extendSeatLock(tourId, selectedSeats, 600);
      setLockTimeRemaining(600);
      success('Rezervasiya müddəti 10 dəqiqə uzadıldı');
    } catch (err: any) {
      toastError(err?.message || 'Müddət uzadıla bilmədi');
    }
  };

  return {
    seatMatrix,
    selectedSeats,
    toggleSeat,
    extendLock,
    loading,
    lockTimeRemaining,
    isSocketConnected,
    refetchSeats: fetchSeats,
  };
};
