'use client';

import React, { useState, useEffect } from 'react';
import { 
  Search, 
  Calendar, 
  Clock, 
  Bus, 
  ArrowUpDown, 
  X, 
  RotateCcw,
  SlidersHorizontal
} from 'lucide-react';
import './DomesticSearchToolbar.css';

export interface DomesticSearchFilters {
  search: string;
  startDate: string;
  duration: string;
  transportType: string;
  sortBy: string;
}

interface DomesticSearchToolbarProps {
  filters: DomesticSearchFilters;
  onChange: (newFilters: Partial<DomesticSearchFilters>) => void;
  onReset: () => void;
  activeFilterCount: number;
}

export const DomesticSearchToolbar: React.FC<DomesticSearchToolbarProps> = ({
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
    <div className="web-domestic-search-toolbar">
      <div className="web-domestic-search-grid">
        {/* Açar söz və məkan axtarışı */}
        <div className="web-domestic-search-field web-search-field-main">
          <label className="web-domestic-field-label">
            <Search size={14} className="web-field-icon" />
            <span>Açar Söz / Məkan</span>
          </label>
          <div className="web-domestic-input-wrapper">
            <input
              type="text"
              placeholder="Tur adı, rayon və ya məkan axtarın..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="web-domestic-input"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  onChange({ search: '' });
                }}
                className="web-domestic-clear-btn"
                title="Təmizlə"
                aria-label="Açar sözü təmizlə"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Tarix seçimi */}
        <div className="web-domestic-search-field">
          <label className="web-domestic-field-label">
            <Calendar size={14} className="web-field-icon" />
            <span>Çıxış Tarixi</span>
          </label>
          <div className="web-domestic-input-wrapper">
            <input
              type="date"
              value={filters.startDate}
              onChange={(e) => onChange({ startDate: e.target.value })}
              className="web-domestic-input web-date-input"
            />
            {filters.startDate && (
              <button
                type="button"
                onClick={() => onChange({ startDate: '' })}
                className="web-domestic-clear-btn"
                title="Tarixi təmizlə"
                aria-label="Tarixi təmizlə"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Müddət filtri */}
        <div className="web-domestic-search-field">
          <label className="web-domestic-field-label">
            <Clock size={14} className="web-field-icon" />
            <span>Müddət</span>
          </label>
          <div className="web-domestic-select-wrapper">
            <select
              value={filters.duration}
              onChange={(e) => onChange({ duration: e.target.value })}
              className="web-domestic-select"
            >
              <option value="">Bütün Müddətlər</option>
              <option value="1">1 Günlük (Günübirlik)</option>
              <option value="weekend">Həftəsonu (Şənbə/Bazar)</option>
              <option value="multi">Çoxgünlük (Gecələmə ilə)</option>
            </select>
          </div>
        </div>

        {/* Nəqliyyat növü */}
        <div className="web-domestic-search-field">
          <label className="web-domestic-field-label">
            <Bus size={14} className="web-field-icon" />
            <span>Nəqliyyat Növü</span>
          </label>
          <div className="web-domestic-select-wrapper">
            <select
              value={filters.transportType}
              onChange={(e) => onChange({ transportType: e.target.value })}
              className="web-domestic-select"
            >
              <option value="">Bütün Nəqliyyat</option>
              <option value="MINI">Mini Transfer (Vito / Sedan 4-7 yer)</option>
              <option value="SPRINTER">Mikroavtobus (Sprinter / Viano 18-20 yer)</option>
              <option value="ISUZU_28">Midibus (Isuzu 28 yer)</option>
              <option value="VIP_30">VIP Komfort Avtobus (2+1 · 30 yer)</option>
              <option value="STANDARD_48">Böyük Avtobus (Travego / Setra 40-54 yer)</option>
            </select>
          </div>
        </div>

        {/* Sıralama */}
        <div className="web-domestic-search-field">
          <label className="web-domestic-field-label">
            <ArrowUpDown size={14} className="web-field-icon" />
            <span>Sıralama</span>
          </label>
          <div className="web-domestic-select-wrapper">
            <select
              value={filters.sortBy}
              onChange={(e) => onChange({ sortBy: e.target.value })}
              className="web-domestic-select"
            >
              <option value="newest">Ən Yenilər</option>
              <option value="price_asc">Qiymət: Ucuzdan Bahaya</option>
              <option value="price_desc">Qiymət: Bahadan Ucuza</option>
              <option value="rating">Reytinqə Görə</option>
              <option value="popular">Ən Populyar</option>
              <option value="soonest">Tarix: Ən Yaxın Çıxış</option>
            </select>
          </div>
        </div>
      </div>

      {/* Süzgəclərin aktivlik bildirişi və Sıfırlama düyməsi */}
      {activeFilterCount > 0 && (
        <div className="web-domestic-filters-summary">
          <div className="web-active-filters-tag">
            <SlidersHorizontal size={13} />
            <span>{activeFilterCount} süzgəc aktivdir</span>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="web-domestic-reset-all-btn"
          >
            <RotateCcw size={13} />
            <span>Bütün filtrləri sıfırla</span>
          </button>
        </div>
      )}
    </div>
  );
};
