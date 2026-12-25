'use client';

import React from 'react';
import './HotelFilterSidebar.css';

export interface HotelSidebarFilters {
  selectedStars: number[];
  minPrice: string;
  maxPrice: string;
  selectedAmenities: string[];
  allowDepositOnly: boolean;
  allowInstallmentsOnly: boolean;
}

interface HotelFilterSidebarProps {
  filters: HotelSidebarFilters;
  onChange: (newFilters: Partial<HotelSidebarFilters>) => void;
  onReset: () => void;
  totalResults: number;
}

const AMENITY_OPTIONS = [
  { id: 'Hovuz', label: 'Hovuz (Açıq / Bağlı)' },
  { id: 'SPA', label: 'SPA və Sağlamlıq' },
  { id: 'Restoran', label: 'Restoran və Bar' },
  { id: 'Wi-Fi', label: 'Pulsuz Wi-Fi' },
  { id: 'Parkinq', label: 'Avtomobil Parkinqi' },
];

export const HotelFilterSidebar: React.FC<HotelFilterSidebarProps> = ({
  filters,
  onChange,
  onReset,
  totalResults,
}) => {
  const toggleStar = (star: number) => {
    if (filters.selectedStars.includes(star)) {
      onChange({ selectedStars: filters.selectedStars.filter((s) => s !== star) });
    } else {
      onChange({ selectedStars: [...filters.selectedStars, star] });
    }
  };

  const toggleAmenity = (amenityId: string) => {
    if (filters.selectedAmenities.includes(amenityId)) {
      onChange({
        selectedAmenities: filters.selectedAmenities.filter((a) => a !== amenityId),
      });
    } else {
      onChange({
        selectedAmenities: [...filters.selectedAmenities, amenityId],
      });
    }
  };

  const hasActiveFilters = Boolean(
    filters.selectedStars.length > 0 ||
    filters.minPrice ||
    filters.maxPrice ||
    filters.selectedAmenities.length > 0 ||
    filters.allowDepositOnly ||
    filters.allowInstallmentsOnly
  );

  return (
    <aside className="web-hotel-filter-sidebar">
      {/* Başlıq və sıfırlama */}
      <div className="web-hotel-sidebar-header">
        <div>
          <span className="web-hotel-sidebar-title">Filtrlər</span>
          <span className="web-hotel-sidebar-counter">({totalResults} otel)</span>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            className="web-hotel-sidebar-reset-btn"
            onClick={onReset}
          >
            Sıfırla
          </button>
        )}
      </div>

      {/* Ulduz Sayı */}
      <div className="web-hotel-sidebar-section">
        <div className="web-hotel-section-label">Ulduz sayı</div>
        <div className="web-hotel-checkbox-list">
          {[5, 4, 3].map((star) => {
            const isChecked = filters.selectedStars.includes(star);
            return (
              <label key={star} className="web-hotel-checkbox-row">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleStar(star)}
                  className="web-hotel-checkbox-input"
                />
                <span className="web-hotel-checkbox-text">{star} Ulduzlu</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Qiymət Aralığı */}
      <div className="web-hotel-sidebar-section">
        <div className="web-hotel-section-label">Gecəlik büdcə (AZN)</div>
        <div className="web-hotel-price-inputs">
          <div className="web-hotel-price-field">
            <span className="web-hotel-price-prefix">Min</span>
            <input
              type="number"
              placeholder="0"
              min="0"
              value={filters.minPrice}
              onChange={(e) => onChange({ minPrice: e.target.value })}
              className="web-hotel-price-input"
            />
          </div>
          <span className="web-hotel-price-separator">-</span>
          <div className="web-hotel-price-field">
            <span className="web-hotel-price-prefix">Max</span>
            <input
              type="number"
              placeholder="1000"
              min="0"
              value={filters.maxPrice}
              onChange={(e) => onChange({ maxPrice: e.target.value })}
              className="web-hotel-price-input"
            />
          </div>
        </div>
      </div>

      {/* Otel Rahatlıqları & Xidmətlər */}
      <div className="web-hotel-sidebar-section">
        <div className="web-hotel-section-label">Xidmətlər və Rahatlıqlar</div>
        <div className="web-hotel-checkbox-list">
          {AMENITY_OPTIONS.map((amenity) => {
            const isChecked = filters.selectedAmenities.includes(amenity.id);
            return (
              <label key={amenity.id} className="web-hotel-checkbox-row">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleAmenity(amenity.id)}
                  className="web-hotel-checkbox-input"
                />
                <span className="web-hotel-checkbox-text">{amenity.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Ödəniş Üstünlükləri */}
      <div className="web-hotel-sidebar-section">
        <div className="web-hotel-section-label">Ödəniş qaydası</div>
        <div className="web-hotel-checkbox-list">
          <label className="web-hotel-checkbox-row">
            <input
              type="checkbox"
              checked={filters.allowDepositOnly}
              onChange={(e) => onChange({ allowDepositOnly: e.target.checked })}
              className="web-hotel-checkbox-input"
            />
            <span className="web-hotel-checkbox-text">30% İlkin Ödənişlə</span>
          </label>

          <label className="web-hotel-checkbox-row">
            <input
              type="checkbox"
              checked={filters.allowInstallmentsOnly}
              onChange={(e) => onChange({ allowInstallmentsOnly: e.target.checked })}
              className="web-hotel-checkbox-input"
            />
            <span className="web-hotel-checkbox-text">Birkart / Tamkart Taksit</span>
          </label>
        </div>
      </div>
    </aside>
  );
};
