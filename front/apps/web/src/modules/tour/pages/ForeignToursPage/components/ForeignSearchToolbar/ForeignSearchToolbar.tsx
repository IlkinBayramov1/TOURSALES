'use client';

import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Calendar, 
  Plane, 
  Building2, 
  ArrowUpDown, 
  X, 
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react';
import './ForeignSearchToolbar.css';

export interface ForeignSearchFilters {
  search: string;
  startDate: string;
  flightOnly: boolean;
  hotelOnly: boolean;
  hotelCategory: string;
  sortBy: string;
}

interface ForeignSearchToolbarProps {
  filters: ForeignSearchFilters;
  onChange: (newFilters: Partial<ForeignSearchFilters>) => void;
  onReset: () => void;
  activeFilterCount: number;
}

export const ForeignSearchToolbar: React.FC<ForeignSearchToolbarProps> = ({
  filters,
  onChange,
  onReset,
  activeFilterCount,
}) => {
  const [searchInput, setSearchInput] = useState(filters.search || '');

  useEffect(() => {
    setSearchInput(filters.search || '');
  }, [filters.search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (filters.search !== searchInput) {
        onChange({ search: searchInput });
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  return (
    <div className="web-foreign-search-toolbar">
      <div className="web-foreign-search-grid">
        {/* Açar söz, ölkə və otel axtarışı */}
        <div className="web-foreign-search-field web-search-field-main">
          <label className="web-foreign-field-label">
            <Search size={14} className="web-field-icon" />
            <span>Şəhər / Ölkə / Otel</span>
          </label>
          <div className="web-foreign-input-wrapper">
            <input
              type="text"
              placeholder="Antalya, Dubay, Roma, Ramada Plaza..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="web-foreign-input"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  onChange({ search: '' });
                }}
                className="web-foreign-clear-btn"
                title="Təmizlə"
                aria-label="Axtarışı təmizlə"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Çıxış Tarixi */}
        <div className="web-foreign-search-field">
          <label className="web-foreign-field-label">
            <Calendar size={14} className="web-field-icon" />
            <span>Uçuş / Çıxış Tarixi</span>
          </label>
          <div className="web-foreign-input-wrapper">
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => onChange({ startDate: e.target.value })}
              className="web-foreign-input web-date-input"
            />
            {filters.startDate && (
              <button
                type="button"
                onClick={() => onChange({ startDate: '' })}
                className="web-foreign-clear-btn"
                title="Tarixi təmizlə"
                aria-label="Tarixi təmizlə"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Aviabilet daxil filtri */}
        <div className="web-foreign-search-field">
          <label className="web-foreign-field-label">
            <Plane size={14} className="web-field-icon" />
            <span>Uçuş Növü</span>
          </label>
          <div className="web-foreign-select-wrapper">
            <select
              value={filters.flightOnly ? 'flight' : 'all'}
              onChange={(e) => onChange({ flightOnly: e.target.value === 'flight' })}
              className="web-foreign-select"
            >
              <option value="all">Bütün Beynəlxalq Turlar</option>
              <option value="flight">Aviabilet Daxil Paketlər</option>
            </select>
          </div>
        </div>

        {/* Otel Yerləşməsi və Standartı */}
        <div className="web-foreign-search-field">
          <label className="web-foreign-field-label">
            <Building2 size={14} className="web-field-icon" />
            <span>Otel Standartı</span>
          </label>
          <div className="web-foreign-select-wrapper">
            <select
              value={filters.hotelCategory || (filters.hotelOnly ? 'luxury' : 'all')}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'all') {
                  onChange({ hotelOnly: false, hotelCategory: '' });
                } else if (val === 'luxury') {
                  onChange({ hotelOnly: true, hotelCategory: '' });
                } else {
                  onChange({ hotelOnly: true, hotelCategory: val });
                }
              }}
              className="web-foreign-select"
            >
              <option value="all">Bütün Otel Kateqoriyaları</option>
              <option value="luxury">4 və 5 ulduzlu Lüks Yerləşmə</option>
              <option value="5*">5 ulduzlu Ultra Resort</option>
              <option value="4*">4 ulduzlu Komfort Otellər</option>
            </select>
          </div>
        </div>

        {/* Sıralama */}
        <div className="web-foreign-search-field">
          <label className="web-foreign-field-label">
            <ArrowUpDown size={14} className="web-field-icon" />
            <span>Sıralama</span>
          </label>
          <div className="web-foreign-select-wrapper">
            <select
              value={filters.sortBy}
              onChange={(e) => onChange({ sortBy: e.target.value })}
              className="web-foreign-select"
            >
              <option value="newest">Ən Yeni Turlar</option>
              <option value="price_asc">Qiymət: Ən Ucuz</option>
              <option value="price_desc">Qiymət: Ən Yüksək</option>
              <option value="rating">Reytinqə Görə</option>
              <option value="popular">Ən Populyar</option>
            </select>
          </div>
        </div>
      </div>

      {/* Aktiv filtrlər və Sıfırlama sətri */}
      {activeFilterCount > 0 && (
        <div className="web-foreign-toolbar-footer">
          <div className="web-foreign-active-badge">
            <SlidersHorizontal size={13} />
            <span>{activeFilterCount} filtr tətbiq edilib</span>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="web-foreign-reset-btn"
          >
            <RotateCcw size={13} />
            <span>Filtrləri Sıfırla</span>
          </button>
        </div>
      )}
    </div>
  );
};
