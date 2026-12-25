'use client';

import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, Sparkles, X, Check } from 'lucide-react';
import './TourMultiDateCalendar.css';

const AZ_MONTHS = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
  'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr',
];

const AZ_MONTHS_SHORT = [
  'Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn',
  'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek',
];

const AZ_WEEKDAYS_SHORT = ['B.e', 'Ç.a', 'Ç', 'C.a', 'C', 'Ş', 'B'];

export function formatLocalYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalYmd(ymd: string): Date | null {
  if (!ymd || typeof ymd !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day, 12, 0, 0, 0);
  if (d.getFullYear() !== year || d.getMonth() !== month || d.getDate() !== day) return null;
  return d;
}

export function addDaysYmd(ymd: string, deltaDays: number): string {
  const d = parseLocalYmd(ymd);
  if (!d) return ymd;
  d.setDate(d.getDate() + deltaDays);
  return formatLocalYmd(d);
}

export function formatShortAzYmd(ymd: string): string {
  const d = parseLocalYmd(ymd);
  if (!d) return ymd;
  return `${d.getDate()} ${AZ_MONTHS_SHORT[d.getMonth()]}`;
}

export interface TourMultiDateCalendarProps {
  selectedDates: string[];
  onChange: (dates: string[]) => void;
  existingDates?: string[];
  minDate?: string;
  durationDays?: number;
  maxDates?: number;
  singleSelect?: boolean;
  showPresets?: boolean;
  showSelectedSummary?: boolean;
  initialMonth?: string;
  className?: string;
  existingBadgeLabel?: string;
}

export const TourMultiDateCalendar: React.FC<TourMultiDateCalendarProps> = ({
  selectedDates,
  onChange,
  existingDates = [],
  minDate,
  durationDays = 1,
  maxDates = 30,
  singleSelect = false,
  showPresets = true,
  showSelectedSummary = true,
  initialMonth,
  className = '',
  existingBadgeLabel = 'Artıq açıqdır',
}) => {
  const todayYmd = useMemo(() => formatLocalYmd(new Date()), []);
  const effectiveMinDate = minDate || todayYmd;

  const [viewCursor, setViewCursor] = useState<{ year: number; month: number }>(() => {
    const seed = parseLocalYmd(initialMonth || selectedDates[0] || effectiveMinDate) || new Date();
    return { year: seed.getFullYear(), month: seed.getMonth() };
  });

  const selectedSet = useMemo(() => new Set(selectedDates), [selectedDates]);
  const existingSet = useMemo(() => new Set(existingDates), [existingDates]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewCursor.year, viewCursor.month, 1, 12, 0, 0, 0);
    // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(viewCursor.year, viewCursor.month + 1, 0, 12, 0, 0, 0).getDate();

    const cells: Array<{
      key: string;
      ymd: string | null;
      dayNum: number | null;
      isPast: boolean;
      isToday: boolean;
      isWeekend: boolean;
      isSelected: boolean;
      isExisting: boolean;
    }> = [];

    for (let i = 0; i < startOffset; i++) {
      cells.push({
        key: `empty-start-${i}`,
        ymd: null,
        dayNum: null,
        isPast: false,
        isToday: false,
        isWeekend: false,
        isSelected: false,
        isExisting: false,
      });
    }

    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const cellDate = new Date(viewCursor.year, viewCursor.month, dayNum, 12, 0, 0, 0);
      const ymd = formatLocalYmd(cellDate);
      const dayOfWeek = cellDate.getDay();
      const isPast = ymd < effectiveMinDate;
      cells.push({
        key: ymd,
        ymd,
        dayNum,
        isPast,
        isToday: ymd === todayYmd,
        isWeekend: dayOfWeek === 0 || dayOfWeek === 6,
        isSelected: selectedSet.has(ymd),
        isExisting: existingSet.has(ymd),
      });
    }

    return cells;
  }, [viewCursor, effectiveMinDate, todayYmd, selectedSet, existingSet]);

  const commitDates = (nextList: string[]) => {
    const normalized = Array.from(new Set(nextList))
      .filter((d) => d >= effectiveMinDate)
      .sort((a, b) => a.localeCompare(b))
      .slice(0, maxDates);
    onChange(normalized);
  };

  const handleToggleDate = (ymd: string, isPast: boolean) => {
    if (isPast) return;
    if (singleSelect) {
      onChange([ymd]);
      return;
    }
    if (selectedSet.has(ymd)) {
      commitDates(selectedDates.filter((d) => d !== ymd));
    } else {
      if (selectedDates.length >= maxDates) return;
      commitDates([...selectedDates, ymd]);
    }
  };

  const handleSelectWeekendsInMonth = (target: 'SAT' | 'SUN' | 'BOTH') => {
    const matching: string[] = [];
    for (const cell of calendarCells) {
      if (!cell.ymd || cell.isPast || cell.isExisting) continue;
      const d = parseLocalYmd(cell.ymd);
      if (!d) continue;
      const dow = d.getDay();
      if (
        (target === 'SAT' && dow === 6) ||
        (target === 'SUN' && dow === 0) ||
        (target === 'BOTH' && (dow === 6 || dow === 0))
      ) {
        matching.push(cell.ymd);
      }
    }
    commitDates([...selectedDates, ...matching]);
  };

  const handleSelectNextFourWeeks = () => {
    const anchor = selectedDates[selectedDates.length - 1] || addDaysYmd(effectiveMinDate, 1);
    const weekly = [0, 7, 14, 21, 28]
      .map((offset) => addDaysYmd(anchor, offset))
      .filter((d) => !existingSet.has(d));
    commitDates([...selectedDates, ...weekly]);
  };

  const handlePrevMonth = () => {
    setViewCursor((prev) =>
      prev.month === 0 ? { year: prev.year - 1, month: 11 } : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setViewCursor((prev) =>
      prev.month === 11 ? { year: prev.year + 1, month: 0 } : { year: prev.year, month: prev.month + 1 }
    );
  };

  const normalizedDuration = Math.max(1, Number(durationDays) || 1);

  return (
    <div className={`ts-multi-calendar ${className}`.trim()}>
      {showPresets && !singleSelect && (
        <div className="ts-cal-presets-bar">
          <div className="ts-cal-presets-label">
            <Sparkles size={13} />
            <span>Sürətli seçim:</span>
          </div>
          <div className="ts-cal-presets-btns">
            <button
              type="button"
              className="ts-cal-preset-btn"
              onClick={() => handleSelectWeekendsInMonth('SAT')}
            >
              Şənbə günləri
            </button>
            <button
              type="button"
              className="ts-cal-preset-btn"
              onClick={() => handleSelectWeekendsInMonth('BOTH')}
            >
              Həftəsonları (Ş+B)
            </button>
            <button
              type="button"
              className="ts-cal-preset-btn"
              onClick={() => handleSelectWeekendsInMonth('SUN')}
            >
              Bazar günləri
            </button>
            <button
              type="button"
              className="ts-cal-preset-btn"
              onClick={handleSelectNextFourWeeks}
            >
              +4 Həftəlik seriya
            </button>
            {selectedDates.length > 0 && (
              <button
                type="button"
                className="ts-cal-preset-btn clear"
                onClick={() => onChange([])}
              >
                Təmizlə
              </button>
            )}
          </div>
        </div>
      )}

      <div className="ts-cal-card">
        <div className="ts-cal-nav">
          <button
            type="button"
            className="ts-cal-nav-btn"
            onClick={handlePrevMonth}
            aria-label="Əvvəlki ay"
          >
            <ChevronLeft size={17} />
          </button>
          <div className="ts-cal-month-title">
            <Calendar size={15} />
            <span>
              {AZ_MONTHS[viewCursor.month]} {viewCursor.year}
            </span>
          </div>
          <button
            type="button"
            className="ts-cal-nav-btn"
            onClick={handleNextMonth}
            aria-label="Növbəti ay"
          >
            <ChevronRight size={17} />
          </button>
        </div>

        <div className="ts-cal-weekdays">
          {AZ_WEEKDAYS_SHORT.map((wd, idx) => (
            <div key={wd} className={`ts-cal-weekday ${idx >= 5 ? 'weekend' : ''}`}>
              {wd}
            </div>
          ))}
        </div>

        <div className="ts-cal-days-grid">
          {calendarCells.map((cell) => {
            if (!cell.ymd || cell.dayNum === null) {
              return <div key={cell.key} className="ts-cal-day empty" />;
            }

            return (
              <button
                key={cell.key}
                type="button"
                disabled={cell.isPast}
                onClick={() => handleToggleDate(cell.ymd!, cell.isPast)}
                title={
                  cell.isPast
                    ? 'Keçmiş tarix seçilə bilməz'
                    : cell.isExisting
                    ? `${cell.ymd} — ${existingBadgeLabel}`
                    : cell.ymd
                }
                className={[
                  'ts-cal-day',
                  cell.isPast ? 'past' : '',
                  cell.isWeekend ? 'weekend' : '',
                  cell.isToday ? 'today' : '',
                  cell.isSelected ? 'selected' : '',
                  cell.isExisting ? 'existing' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                <span className="ts-cal-day-num">{cell.dayNum}</span>
                {cell.isExisting && <span className="ts-cal-existing-dot" />}
                {cell.isSelected && (
                  <span className="ts-cal-selected-check">
                    <Check size={10} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="ts-cal-legend">
          <span className="ts-cal-legend-item">
            <span className="ts-cal-legend-dot selected" />
            <span>Seçilmiş tarix ({selectedDates.length})</span>
          </span>
          {existingDates.length > 0 && (
            <span className="ts-cal-legend-item">
              <span className="ts-cal-legend-dot existing" />
              <span>{existingBadgeLabel}</span>
            </span>
          )}
          <span className="ts-cal-legend-item">
            <span className="ts-cal-legend-dot weekend" />
            <span>Həftəsonu</span>
          </span>
        </div>
      </div>

      {showSelectedSummary && selectedDates.length > 0 && (
        <div className="ts-cal-selected-summary">
          <div className="ts-cal-selected-summary-head">
            <strong>
              Seçilmiş Çıxış Tarixləri ({selectedDates.length} ədəd)
            </strong>
            <span>Müddət: {normalizedDuration} gün</span>
          </div>
          <div className="ts-cal-selected-chips">
            {selectedDates.map((ymd) => {
              const endYmd =
                normalizedDuration > 1 ? addDaysYmd(ymd, normalizedDuration - 1) : ymd;
              return (
                <div key={ymd} className="ts-cal-date-chip">
                  <span>
                    {formatShortAzYmd(ymd)}
                    {endYmd !== ymd ? ` → ${formatShortAzYmd(endYmd)}` : ''}
                  </span>
                  {!singleSelect && (
                    <button
                      type="button"
                      className="ts-cal-chip-remove"
                      onClick={() => commitDates(selectedDates.filter((d) => d !== ymd))}
                      aria-label={`${ymd} tarixini sil`}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
