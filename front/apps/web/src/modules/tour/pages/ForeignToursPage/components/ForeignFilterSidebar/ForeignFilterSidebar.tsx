'use client';

import React from 'react';
import './ForeignFilterSidebar.css';

export interface ForeignSidebarFilters {
  selectedCountries: string[];
  minPrice: string;
  maxPrice: string;
  selectedDurations: string[];
  selectedHotelCategories: string[];
  flightOnly: boolean;
  visaFree: boolean;
  allowDeposit: boolean;
  allowInstallments: boolean;
}

interface ForeignFilterSidebarProps {
  filters: ForeignSidebarFilters;
  onChange: (newFilters: Partial<ForeignSidebarFilters>) => void;
  onReset: () => void;
  totalResults: number;
}

const COUNTRY_OPTIONS = [
  { id: 'Turkey', label: 'Türkiyə' },
  { id: 'Georgia', label: 'Gürcüstan' },
  { id: 'UAE', label: 'BƏƏ (Dubay)' },
  { id: 'Europe', label: 'Avropa' },
  { id: 'Egypt', label: 'Misir' },
  { id: 'Russia', label: 'Rusiya' },
];

const DURATION_OPTIONS = [
  { id: '2-3', label: '2-3 Gün' },
  { id: '4-7', label: '4-7 Gün' },
  { id: '7+', label: '7+ Gün' },
];

const HOTEL_CATEGORY_OPTIONS = [
  { id: '5*', label: '5 Ulduzlu' },
  { id: '4*', label: '4 Ulduzlu' },
  { id: '3*', label: '3 Ulduzlu' },
];

const toggleArrayItem = (list: string[], value: string): string[] =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

export const ForeignFilterSidebar: React.FC<ForeignFilterSidebarProps> = ({
  filters,
  onChange,
  onReset,
  totalResults,
}) => {
  const hasActiveFilters = Boolean(
    filters.selectedCountries.length > 0 ||
      filters.minPrice ||
      filters.maxPrice ||
      filters.selectedDurations.length > 0 ||
      filters.selectedHotelCategories.length > 0 ||
      filters.flightOnly ||
      filters.visaFree ||
      filters.allowDeposit ||
      filters.allowInstallments
  );

  return (
    <aside className="web-foreign-filter-sidebar">
      <div className="web-foreign-sidebar-header">
        <div>
          <span className="web-foreign-sidebar-title">Filtrlər</span>
          <span className="web-foreign-sidebar-counter">({totalResults} tur)</span>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            className="web-foreign-sidebar-reset-btn"
            onClick={onReset}
          >
            Sıfırla
          </button>
        )}
      </div>

      {/* Section 1: Ölkə / İstiqamət */}
      <div className="web-foreign-sidebar-section">
        <div className="web-foreign-section-label">Ölkə / İstiqamət</div>
        <div className="web-foreign-checkbox-list">
          {COUNTRY_OPTIONS.map((country) => (
            <label key={country.id} className="web-foreign-checkbox-row">
              <input
                type="checkbox"
                checked={filters.selectedCountries.includes(country.id)}
                onChange={() =>
                  onChange({
                    selectedCountries: toggleArrayItem(
                      filters.selectedCountries,
                      country.id
                    ),
                  })
                }
                className="web-foreign-checkbox-input"
              />
              <span className="web-foreign-checkbox-text">{country.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Section 2: Büdcə (AZN) */}
      <div className="web-foreign-sidebar-section">
        <div className="web-foreign-section-label">Büdcə (AZN)</div>
        <div className="web-foreign-price-inputs">
          <div className="web-foreign-price-field">
            <span className="web-foreign-price-prefix">Min</span>
            <input
              type="number"
              placeholder="0"
              min="0"
              value={filters.minPrice}
              onChange={(e) => onChange({ minPrice: e.target.value })}
              className="web-foreign-price-input"
            />
          </div>
          <span className="web-foreign-price-separator">-</span>
          <div className="web-foreign-price-field">
            <span className="web-foreign-price-prefix">Max</span>
            <input
              type="number"
              placeholder="5000"
              min="0"
              value={filters.maxPrice}
              onChange={(e) => onChange({ maxPrice: e.target.value })}
              className="web-foreign-price-input"
            />
          </div>
        </div>
      </div>

      {/* Section 3: Tur Müddəti */}
      <div className="web-foreign-sidebar-section">
        <div className="web-foreign-section-label">Tur Müddəti</div>
        <div className="web-foreign-checkbox-list">
          {DURATION_OPTIONS.map((dur) => (
            <label key={dur.id} className="web-foreign-checkbox-row">
              <input
                type="checkbox"
                checked={filters.selectedDurations.includes(dur.id)}
                onChange={() =>
                  onChange({
                    selectedDurations: toggleArrayItem(
                      filters.selectedDurations,
                      dur.id
                    ),
                  })
                }
                className="web-foreign-checkbox-input"
              />
              <span className="web-foreign-checkbox-text">{dur.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Section 4: Otel Kateqoriyası */}
      <div className="web-foreign-sidebar-section">
        <div className="web-foreign-section-label">Otel Kateqoriyası</div>
        <div className="web-foreign-checkbox-list">
          {HOTEL_CATEGORY_OPTIONS.map((cat) => (
            <label key={cat.id} className="web-foreign-checkbox-row">
              <input
                type="checkbox"
                checked={filters.selectedHotelCategories.includes(cat.id)}
                onChange={() =>
                  onChange({
                    selectedHotelCategories: toggleArrayItem(
                      filters.selectedHotelCategories,
                      cat.id
                    ),
                  })
                }
                className="web-foreign-checkbox-input"
              />
              <span className="web-foreign-checkbox-text">{cat.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Section 5: Paket və Viza */}
      <div className="web-foreign-sidebar-section">
        <div className="web-foreign-section-label">Paket və Viza</div>
        <div className="web-foreign-checkbox-list">
          <label className="web-foreign-checkbox-row">
            <input
              type="checkbox"
              checked={filters.flightOnly}
              onChange={(e) => onChange({ flightOnly: e.target.checked })}
              className="web-foreign-checkbox-input"
            />
            <span className="web-foreign-checkbox-text">Aviabilet Daxildir</span>
          </label>

          <label className="web-foreign-checkbox-row">
            <input
              type="checkbox"
              checked={filters.visaFree}
              onChange={(e) => onChange({ visaFree: e.target.checked })}
              className="web-foreign-checkbox-input"
            />
            <span className="web-foreign-checkbox-text">Vizasız Səyahət</span>
          </label>
        </div>
      </div>

      {/* Section 6: Ödəniş Qaydası */}
      <div className="web-foreign-sidebar-section">
        <div className="web-foreign-section-label">Ödəniş Qaydası</div>
        <div className="web-foreign-checkbox-list">
          <label className="web-foreign-checkbox-row">
            <input
              type="checkbox"
              checked={filters.allowDeposit}
              onChange={(e) => onChange({ allowDeposit: e.target.checked })}
              className="web-foreign-checkbox-input"
            />
            <span className="web-foreign-checkbox-text">30% İlkin Ödənişlə</span>
          </label>

          <label className="web-foreign-checkbox-row">
            <input
              type="checkbox"
              checked={filters.allowInstallments}
              onChange={(e) => onChange({ allowInstallments: e.target.checked })}
              className="web-foreign-checkbox-input"
            />
            <span className="web-foreign-checkbox-text">Birkart / Tamkart Taksit</span>
          </label>
        </div>
      </div>
    </aside>
  );
};
