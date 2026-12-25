'use client';

import React, { useState, useMemo } from 'react';
import { AZ_REGION_GROUPS, findAzRegion, getAzRegionLabel } from '@toursales/types';
import './DomesticFilterSidebar.css';

export interface DomesticSidebarFilters {
  selectedRegions: string[];
  minPrice: string;
  maxPrice: string;
  selectedDurations: string[];
  selectedTransportTypes: string[];
  allowDeposit: boolean;
  allowInstallments: boolean;
  minRating?: number;
}

interface DomesticFilterSidebarProps {
  filters: DomesticSidebarFilters;
  onChange: (newFilters: Partial<DomesticSidebarFilters>) => void;
  onReset: () => void;
  totalResults: number;
}

const DURATION_OPTIONS = [
  { id: '1', label: '1 Günlük' },
  { id: 'weekend', label: 'Həftəsonu (1-2 gün)' },
  { id: 'multi', label: 'Çoxgünlük (3+ gün)' },
];

const TRANSPORT_OPTIONS = [
  { id: 'MINI', label: 'Mini Transfer (Vito 7 / Sedan 4)' },
  { id: 'SPRINTER', label: 'Mikroavtobus (Sprinter / Viano 18-20)' },
  { id: 'ISUZU_28', label: 'Midibus (Isuzu 28 Yer)' },
  { id: 'VIP_30', label: 'VIP Avtobus (2+1 · 30 Yer)' },
  { id: 'STANDARD_48', label: 'Böyük Avtobus (40-54 Yer)' },
];

const RATING_OPTIONS = [
  { value: 4.5, label: '4.5+ Reytinq' },
  { value: 4.0, label: '4.0+ Reytinq' },
];

export const DomesticFilterSidebar: React.FC<DomesticFilterSidebarProps> = ({
  filters,
  onChange,
  onReset,
  totalResults,
}) => {
  const [regionQuery, setRegionQuery] = useState('');

  const filteredRegionGroups = useMemo(() => {
    const q = regionQuery.trim().toLowerCase();
    if (!q) return AZ_REGION_GROUPS;

    return AZ_REGION_GROUPS.map((group) => ({
      ...group,
      options: group.options.filter(
        (region) =>
          region.nameAz.toLowerCase().includes(q) ||
          region.code.toLowerCase().includes(q) ||
          group.group.toLowerCase().includes(q) ||
          (region.popularSpot || '').toLowerCase().includes(q) ||
          region.aliases.some((alias) => alias.toLowerCase().includes(q))
      ),
    })).filter((group) => group.options.length > 0);
  }, [regionQuery]);

  const normalizedSelectedCodes = useMemo(
    () =>
      filters.selectedRegions.map((item) => {
        const matched = findAzRegion(item);
        return (matched ? matched.code : item).toLowerCase();
      }),
    [filters.selectedRegions]
  );

  const isRegionChecked = (code: string) =>
    normalizedSelectedCodes.includes(code.toLowerCase());

  const toggleRegionCode = (code: string) => {
    const canonicalTarget = (findAzRegion(code)?.code || code).toLowerCase();
    const exists = normalizedSelectedCodes.includes(canonicalTarget);
    const next = exists
      ? filters.selectedRegions.filter(
          (item) => (findAzRegion(item)?.code || item).toLowerCase() !== canonicalTarget
        )
      : [...filters.selectedRegions, code];
    onChange({ selectedRegions: next });
  };

  const toggleArrayValue = (list: string[], value: string, key: keyof DomesticSidebarFilters) => {
    const next = list.includes(value)
      ? list.filter((item) => item !== value)
      : [...list, value];
    onChange({ [key]: next });
  };

  const hasActiveFilters = Boolean(
    filters.selectedRegions.length > 0 ||
    filters.minPrice ||
    filters.maxPrice ||
    filters.selectedDurations.length > 0 ||
    filters.selectedTransportTypes.length > 0 ||
    filters.allowDeposit ||
    filters.allowInstallments ||
    filters.minRating !== undefined
  );

  const handleResetAll = () => {
    setRegionQuery('');
    onReset();
  };

  return (
    <aside className="web-domestic-filter-sidebar">
      <div className="web-domestic-sidebar-header">
        <div>
          <span className="web-domestic-sidebar-title">Filtrlər</span>
          <span className="web-domestic-sidebar-counter">({totalResults} tur)</span>
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            className="web-domestic-sidebar-reset-btn"
            onClick={handleResetAll}
          >
            Sıfırla
          </button>
        )}
      </div>

      {/* Bölgə */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-header-row">
          <div className="web-domestic-section-label">Bölgə</div>
          {filters.selectedRegions.length > 0 && (
            <button
              type="button"
              className="web-domestic-clear-regions-btn"
              onClick={() => onChange({ selectedRegions: [] })}
            >
              Təmizlə ({filters.selectedRegions.length})
            </button>
          )}
        </div>

        {filters.selectedRegions.length > 0 && (
          <div className="web-domestic-selected-chips">
            {filters.selectedRegions.map((item) => {
              const label = getAzRegionLabel(item) || item;
              return (
                <button
                  key={item}
                  type="button"
                  className="web-domestic-selected-chip"
                  onClick={() => toggleRegionCode(item)}
                  title={`${label} seçimini sil`}
                >
                  <span>{label}</span>
                  <span aria-hidden="true">×</span>
                </button>
              );
            })}
          </div>
        )}

        <div className="web-domestic-region-search-wrap">
          <input
            type="text"
            placeholder="Rayon, şəhər və ya məkan axtar..."
            value={regionQuery}
            onChange={(e) => setRegionQuery(e.target.value)}
            className="web-domestic-region-search-input"
            aria-label="Bölgə axtarışı"
          />
          {regionQuery && (
            <button
              type="button"
              onClick={() => setRegionQuery('')}
              className="web-domestic-region-search-clear"
              aria-label="Bölgə axtarışını təmizlə"
            >
              ×
            </button>
          )}
        </div>

        <div className="web-domestic-region-scroll">
          {filteredRegionGroups.length === 0 ? (
            <div className="web-domestic-region-empty">
              "{regionQuery}" üzrə bölgə tapılmadı
            </div>
          ) : (
            filteredRegionGroups.map((group) => (
              <div key={group.group} className="web-domestic-region-group">
                <div className="web-domestic-region-group-title">{group.group}</div>
                <div className="web-domestic-checkbox-list">
                  {group.options.map((region) => {
                    const checked = isRegionChecked(region.code);
                    return (
                      <label
                        key={region.code}
                        className="web-domestic-checkbox-row"
                        title={region.popularSpot ? `${region.nameAz} — ${region.popularSpot}` : region.nameAz}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRegionCode(region.code)}
                          className="web-domestic-checkbox-input"
                        />
                        <span className="web-domestic-checkbox-text">{region.nameAz}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Büdcə */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-label">Büdcə (AZN)</div>
        <div className="web-domestic-price-inputs">
          <div className="web-domestic-price-field">
            <span className="web-domestic-price-prefix">Min</span>
            <input
              type="number"
              placeholder="0"
              min="0"
              value={filters.minPrice}
              onChange={(e) => onChange({ minPrice: e.target.value })}
              className="web-domestic-price-input"
            />
          </div>
          <span className="web-domestic-price-separator">-</span>
          <div className="web-domestic-price-field">
            <span className="web-domestic-price-prefix">Max</span>
            <input
              type="number"
              placeholder="1000"
              min="0"
              value={filters.maxPrice}
              onChange={(e) => onChange({ maxPrice: e.target.value })}
              className="web-domestic-price-input"
            />
          </div>
        </div>
      </div>

      {/* Tur Müddəti */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-label">Tur Müddəti</div>
        <div className="web-domestic-checkbox-list">
          {DURATION_OPTIONS.map((dur) => {
            const isChecked = filters.selectedDurations.includes(dur.id);
            return (
              <label key={dur.id} className="web-domestic-checkbox-row">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() =>
                    toggleArrayValue(filters.selectedDurations, dur.id, 'selectedDurations')
                  }
                  className="web-domestic-checkbox-input"
                />
                <span className="web-domestic-checkbox-text">{dur.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Nəqliyyat Növü */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-label">Nəqliyyat Növü</div>
        <div className="web-domestic-checkbox-list">
          {TRANSPORT_OPTIONS.map((transport) => {
            const isChecked = filters.selectedTransportTypes.includes(transport.id);
            return (
              <label key={transport.id} className="web-domestic-checkbox-row">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() =>
                    toggleArrayValue(
                      filters.selectedTransportTypes,
                      transport.id,
                      'selectedTransportTypes'
                    )
                  }
                  className="web-domestic-checkbox-input"
                />
                <span className="web-domestic-checkbox-text">{transport.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Ödəniş Qaydası */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-label">Ödəniş Qaydası</div>
        <div className="web-domestic-checkbox-list">
          <label className="web-domestic-checkbox-row">
            <input
              type="checkbox"
              checked={filters.allowDeposit}
              onChange={(e) => onChange({ allowDeposit: e.target.checked })}
              className="web-domestic-checkbox-input"
            />
            <span className="web-domestic-checkbox-text">30% İlkin Ödənişlə</span>
          </label>

          <label className="web-domestic-checkbox-row">
            <input
              type="checkbox"
              checked={filters.allowInstallments}
              onChange={(e) => onChange({ allowInstallments: e.target.checked })}
              className="web-domestic-checkbox-input"
            />
            <span className="web-domestic-checkbox-text">Birkart / Tamkart Taksit</span>
          </label>
        </div>
      </div>

      {/* Minimum Reytinq */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-label">Minimum Reytinq</div>
        <div className="web-domestic-checkbox-list">
          {RATING_OPTIONS.map((opt) => {
            const isChecked = filters.minRating === opt.value;
            return (
              <label key={opt.value} className="web-domestic-checkbox-row">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() =>
                    onChange({ minRating: isChecked ? undefined : opt.value })
                  }
                  className="web-domestic-checkbox-input"
                />
                <span className="web-domestic-checkbox-text">{opt.label}</span>
              </label>
            );
          })}
        </div>
      </div>
    </aside>
  );
};
