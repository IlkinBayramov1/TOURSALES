'use client';

import React, { useState, useEffect } from 'react';
import { X, Calendar, Check, AlertCircle, Loader2, TrendingUp, TrendingDown, Moon } from 'lucide-react';
import { hotelApi } from '../../api/hotelApi';
import { RoomAvailabilityMatrixItem } from '@toursales/types';
import './RoomAvailabilityCalendarModal.css';

interface RoomAvailabilityCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
  hotelId: string;
  roomId: string;
  roomName: string;
  hotelName: string;
  basePrice: number;
  initialCheckIn?: string;
  initialCheckOut?: string;
  onSelectDates: (checkIn: string, checkOut: string) => void;
}

export const RoomAvailabilityCalendarModal: React.FC<RoomAvailabilityCalendarModalProps> = ({
  isOpen,
  onClose,
  hotelId,
  roomId,
  roomName,
  hotelName,
  basePrice,
  initialCheckIn,
  initialCheckOut,
  onSelectDates,
}) => {
  const [matrix, setMatrix] = useState<RoomAvailabilityMatrixItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedStart, setSelectedStart] = useState<string>(initialCheckIn || '');
  const [selectedEnd, setSelectedEnd] = useState<string>(initialCheckOut || '');

  useEffect(() => {
    if (!isOpen || !hotelId || !roomId) return;

    let isMounted = true;
    const fetchMatrix = async () => {
      setLoading(true);
      setError(null);
      try {
        const today = new Date();
        const startStr = today.toISOString().split('T')[0];
        const thirtyDaysLater = new Date(today.getTime() + 30 * 86400000);
        const endStr = thirtyDaysLater.toISOString().split('T')[0];

        const res = await hotelApi.getRoomCalendar(hotelId, roomId, {
          startDate: startStr,
          endDate: endStr,
        });

        if (isMounted) {
          setMatrix(res?.matrix || []);
        }
      } catch (err: any) {
        if (isMounted) {
          console.error('Failed to load room matrix:', err);
          setError('Təqvim məlumatları yüklənərkən xəta baş verdi.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchMatrix();
    return () => {
      isMounted = false;
    };
  }, [isOpen, hotelId, roomId]);

  if (!isOpen) return null;

  const handleDateClick = (dateStr: string, isBlocked: boolean, availableCount: number) => {
    if (isBlocked || availableCount <= 0) return;

    if (!selectedStart || (selectedStart && selectedEnd)) {
      setSelectedStart(dateStr);
      setSelectedEnd('');
    } else {
      // If clicking before start, set as new start
      if (new Date(dateStr) <= new Date(selectedStart)) {
        setSelectedStart(dateStr);
        setSelectedEnd('');
      } else {
        setSelectedEnd(dateStr);
      }
    }
  };

  const handleApply = () => {
    if (!selectedStart) return;
    const finalEnd = selectedEnd || (() => {
      const d = new Date(selectedStart);
      d.setDate(d.getDate() + 1);
      return d.toISOString().split('T')[0];
    })();

    onSelectDates(selectedStart, finalEnd);
    onClose();
  };

  // Calculate nights and estimated total
  let nights = 0;
  let totalPrice = 0;
  if (selectedStart && selectedEnd) {
    const s = new Date(selectedStart);
    const e = new Date(selectedEnd);
    nights = Math.max(1, Math.round((e.getTime() - s.getTime()) / (1000 * 3600 * 24)));

    // Sum effective prices within range
    const selectedEntries = matrix.filter((m) => m.date >= selectedStart && m.date < selectedEnd);
    if (selectedEntries.length > 0) {
      totalPrice = selectedEntries.reduce((sum, item) => sum + (item.effectivePrice || item.basePrice || basePrice), 0);
    } else {
      totalPrice = nights * basePrice;
    }
  }

  return (
    <div className="room-matrix-modal-backdrop" onClick={onClose}>
      <div className="room-matrix-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="room-matrix-header">
          <div className="room-matrix-title-wrap">
            <div className="room-matrix-icon-badge">
              <Calendar size={22} />
            </div>
            <div>
              <h2 className="room-matrix-title">30 Günlük Mövcudluq və Qiymət Təqvimi</h2>
              <p className="room-matrix-subtitle">
                <strong>{hotelName}</strong> • {roomName} (Baza: {basePrice} ₼/gecə)
              </p>
            </div>
          </div>
          <button type="button" className="room-matrix-close-btn" onClick={onClose} aria-label="Bağla">
            <X size={20} />
          </button>
        </div>

        {/* Legend Row */}
        <div className="room-matrix-legend-bar">
          <div className="legend-item">
            <span className="legend-dot normal" />
            <span>Standart Qiymət</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot discount" />
            <span>Xüsusi Endirim</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot surge" />
            <span>Həftəsonu / Yüksək Tələbat</span>
          </div>
          <div className="legend-item">
            <span className="legend-dot blocked" />
            <span>Dolu / Məhdud</span>
          </div>
        </div>

        {/* Calendar Body */}
        <div className="room-matrix-content">
          {loading ? (
            <div className="room-matrix-loading">
              <Loader2 size={36} className="animate-spin" />
              <p>Mövcudluq matrisi və canlı tariflər yüklənir...</p>
            </div>
          ) : error ? (
            <div className="room-matrix-error">
              <AlertCircle size={32} />
              <p>{error}</p>
            </div>
          ) : (
            <div className="room-matrix-grid">
              {matrix.map((item) => {
                const isSelectedStart = item.date === selectedStart;
                const isSelectedEnd = item.date === selectedEnd;
                const isInRange =
                  selectedStart &&
                  selectedEnd &&
                  item.date >= selectedStart &&
                  item.date <= selectedEnd;

                const isUnavailable = item.isBlocked || item.availableCount <= 0;
                const isSurged = item.isSurge || item.effectivePrice > item.basePrice;
                const isDiscounted = item.isDiscount || item.effectivePrice < item.basePrice;

                return (
                  <div
                    key={item.date}
                    className={`matrix-day-cell ${
                      isUnavailable ? 'blocked' : ''
                    } ${isSelectedStart ? 'range-start' : ''} ${
                      isSelectedEnd ? 'range-end' : ''
                    } ${isInRange ? 'in-range' : ''} ${
                      isSurged ? 'surged' : ''
                    } ${isDiscounted ? 'discounted' : ''}`}
                    onClick={() => handleDateClick(item.date, item.isBlocked, item.availableCount)}
                  >
                    <div className="day-cell-top">
                      <span className="day-cell-dow">{item.dayOfWeek}</span>
                      <span className="day-cell-date">
                        {new Date(item.date).toLocaleDateString('az-AZ', { day: 'numeric', month: 'short' })}
                      </span>
                    </div>

                    <div className="day-cell-price">
                      {item.effectivePrice} ₼
                      {isSurged && <TrendingUp size={11} className="price-trend-icon up" />}
                      {isDiscounted && <TrendingDown size={11} className="price-trend-icon down" />}
                    </div>

                    <div className="day-cell-status">
                      {isUnavailable ? (
                        <span className="status-badge full">Dolu</span>
                      ) : (
                        <span className="status-badge available">
                          {item.availableCount} boş
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with selection summary */}
        <div className="room-matrix-footer">
          <div className="room-matrix-selection-info">
            {selectedStart ? (
              <div className="selection-badge-wrap">
                <div className="selection-text">
                  <span>Giriş: <strong>{new Date(selectedStart).toLocaleDateString('az-AZ')}</strong></span>
                  {selectedEnd && (
                    <span> • Çıxış: <strong>{new Date(selectedEnd).toLocaleDateString('az-AZ')}</strong></span>
                  )}
                  {nights > 0 && (
                    <span className="nights-pill">
                      <Moon size={12} /> {nights} gecə
                    </span>
                  )}
                </div>
                {totalPrice > 0 && (
                  <div className="selection-total">
                    Cəmi: <strong>{totalPrice} ₼</strong>
                  </div>
                )}
              </div>
            ) : (
              <p className="no-selection-hint">
                Təqvimdən istədiyiniz giriş və çıxış tarixlərini seçin.
              </p>
            )}
          </div>

          <div className="room-matrix-actions">
            <button type="button" className="btn-cancel" onClick={onClose}>
              Bağla
            </button>
            <button
              type="button"
              className="btn-apply"
              disabled={!selectedStart}
              onClick={handleApply}
            >
              <Check size={16} />
              <span>Bu Tarixləri Tətbiq Et</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
