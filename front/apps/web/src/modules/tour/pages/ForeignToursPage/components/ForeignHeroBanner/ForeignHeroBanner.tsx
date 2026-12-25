'use client';

import React from 'react';
import './ForeignHeroBanner.css';

export interface ForeignHeroSearchFilters {
  keyword: string;
  startDate: string;
}

interface ForeignHeroBannerProps {
  filters: ForeignHeroSearchFilters;
  onFilterChange: (newFilters: Partial<ForeignHeroSearchFilters>) => void;
  onSearch: () => void;
  onReset: () => void;
  selectedCountries: string[];
  onCountrySelect: (countryId: string) => void;
  hasActiveFilters: boolean;
}

const QUICK_COUNTRY_CHIPS = [
  { id: '', label: 'Bütün Ölkələr' },
  { id: 'Turkey', label: 'Türkiyə' },
  { id: 'Georgia', label: 'Gürcüstan' },
  { id: 'UAE', label: 'BƏƏ' },
  { id: 'Europe', label: 'Avropa' },
  { id: 'Egypt', label: 'Misir' },
  { id: 'Russia', label: 'Rusiya' },
];

export const ForeignHeroBanner: React.FC<ForeignHeroBannerProps> = ({
  filters,
  onFilterChange,
  onSearch,
  onReset,
  selectedCountries,
  onCountrySelect,
  hasActiveFilters,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  return (
    <div className="web-foreign-hero-container">
      <div className="web-foreign-hero-card">
        <div className="web-foreign-hero-header">
          <h1 className="web-foreign-hero-title">
            Xarici Turlar və Beynəlxalq Paketlər
          </h1>
          <p className="web-foreign-hero-subtitle">
            Türkiyə, Gürcüstan, BƏƏ, Avropa, Misir və Rusiya istiqamətlərinə birbaşa aviabilet, 3–5 ulduzlu otel seçimi və rəsmi viza dəstəyi ilə səyahət edin.
          </p>

          <div className="web-foreign-chips-row">
            <span className="web-foreign-chips-label">Populyar ölkələr:</span>
            <div className="web-foreign-chips-list">
              {QUICK_COUNTRY_CHIPS.map((chip) => {
                const isActive =
                  chip.id === ''
                    ? selectedCountries.length === 0
                    : selectedCountries.includes(chip.id);
                return (
                  <button
                    key={chip.id || 'all'}
                    type="button"
                    onClick={() => onCountrySelect(chip.id)}
                    className={`web-foreign-chip ${isActive ? 'is-active' : ''}`}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <form className="web-foreign-search-console" onSubmit={handleSubmit}>
          <div className="web-foreign-search-grid">
            <div className="web-foreign-field web-foreign-field-keyword">
              <label htmlFor="foreign-keyword-input" className="web-foreign-label">
                Açar söz / Ölkə
              </label>
              <div className="web-foreign-input-wrapper">
                <input
                  id="foreign-keyword-input"
                  type="text"
                  placeholder="Məsələn: Antalya, Dubay, Şengen..."
                  value={filters.keyword}
                  onChange={(e) => onFilterChange({ keyword: e.target.value })}
                  className="web-foreign-input"
                />
                {filters.keyword && (
                  <button
                    type="button"
                    onClick={() => onFilterChange({ keyword: '' })}
                    className="web-foreign-clear-text-btn"
                    title="Təmizlə"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="web-foreign-field">
              <label htmlFor="foreign-startdate-input" className="web-foreign-label">
                Çıxış Tarixi
              </label>
              <input
                id="foreign-startdate-input"
                type="date"
                value={filters.startDate}
                onChange={(e) => onFilterChange({ startDate: e.target.value })}
                className="web-foreign-input"
              />
            </div>

            <div className="web-foreign-search-actions">
              <button type="submit" className="web-foreign-btn-submit">
                Axtar
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onReset}
                  className="web-foreign-btn-reset"
                >
                  Sıfırla
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
