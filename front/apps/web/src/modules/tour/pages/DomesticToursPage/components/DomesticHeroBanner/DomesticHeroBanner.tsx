'use client';

import React from 'react';
import { findAzRegion, getAzRegionLabel } from '@toursales/types';
import './DomesticHeroBanner.css';

export interface DomesticHeroSearchFilters {
  keyword: string;
  startDate: string;
}

interface DomesticHeroBannerProps {
  filters: DomesticHeroSearchFilters;
  onFilterChange: (newFilters: Partial<DomesticHeroSearchFilters>) => void;
  onSearch: () => void;
  onReset: () => void;
  selectedRegion: string;
  selectedRegions?: string[];
  onRegionSelect: (region: string) => void;
  hasActiveFilters: boolean;
}

const POPULAR_REGION_CODES = [
  'Shusha',
  'Qusar',
  'Gabala',
  'Sheki',
  'Quba',
  'Ismayilli',
  'Qakh',
  'Lankaran',
  'Shamakhi',
  'Goygol',
];

const QUICK_REGIONS = [
  { id: '', label: 'Bütün Bölgələr' },
  ...POPULAR_REGION_CODES.map((code) => ({
    id: code,
    label: getAzRegionLabel(code) || code,
  })),
];

export const DomesticHeroBanner: React.FC<DomesticHeroBannerProps> = ({
  filters,
  onFilterChange,
  onSearch,
  onReset,
  selectedRegion,
  selectedRegions,
  onRegionSelect,
  hasActiveFilters,
}) => {
  const activeRegionSet = new Set(
    (selectedRegions && selectedRegions.length > 0
      ? selectedRegions
      : selectedRegion
      ? [selectedRegion]
      : []
    ).map((item) => (findAzRegion(item)?.code || item).toLowerCase())
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  return (
    <div className="web-domestic-hero-container">
      <div className="web-domestic-hero-card">
        <div className="web-domestic-hero-header">
          <h1 className="web-domestic-hero-title">Azərbaycanın Daxili Turları</h1>
          <p className="web-domestic-hero-subtitle">
            Şuşa, Şahdağ, Qəbələ, Şəki, İsmayıllı, Qax və digər bölgələrə canlı oturacaq seçimi, 30% ilkin ödəniş və rəsmi operator zəmanəti ilə səyahət edin.
          </p>

          <div className="web-domestic-regions-row">
            <span className="web-domestic-regions-label">Populyar bölgələr:</span>
            <div className="web-domestic-regions-chips">
              {QUICK_REGIONS.map((region) => {
                const isActive = region.id
                  ? activeRegionSet.has(region.id.toLowerCase())
                  : activeRegionSet.size === 0;
                return (
                  <button
                    key={region.id || 'all'}
                    type="button"
                    onClick={() => onRegionSelect(region.id)}
                    className={`web-domestic-region-chip ${isActive ? 'is-active' : ''}`}
                  >
                    {region.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <form className="web-domestic-search-console" onSubmit={handleSubmit}>
          <div className="web-domestic-search-grid">
            <div className="web-domestic-field web-domestic-field-keyword">
              <label htmlFor="domestic-keyword-input" className="web-domestic-label">
                Açar söz / Məkan
              </label>
              <div className="web-domestic-input-wrapper">
                <input
                  id="domestic-keyword-input"
                  type="text"
                  placeholder="Məsələn: Şuşa, Şahdağ, Qəbələ, Xınalıq..."
                  value={filters.keyword}
                  onChange={(e) => onFilterChange({ keyword: e.target.value })}
                  className="web-domestic-input"
                />
                {filters.keyword && (
                  <button
                    type="button"
                    onClick={() => onFilterChange({ keyword: '' })}
                    className="web-domestic-clear-text-btn"
                    aria-label="Axtarışı təmizlə"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            <div className="web-domestic-field">
              <label htmlFor="domestic-date-input" className="web-domestic-label">
                Çıxış Tarixi
              </label>
              <input
                id="domestic-date-input"
                type="date"
                value={filters.startDate}
                onChange={(e) => onFilterChange({ startDate: e.target.value })}
                className="web-domestic-input"
              />
            </div>

            <div className="web-domestic-search-actions">
              <button type="submit" className="web-domestic-btn-submit">
                Axtar
              </button>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={onReset}
                  className="web-domestic-btn-reset"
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
