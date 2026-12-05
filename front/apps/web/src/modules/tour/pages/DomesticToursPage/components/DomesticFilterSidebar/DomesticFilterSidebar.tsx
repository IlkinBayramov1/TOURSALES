import React from 'react';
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

const REGION_OPTIONS = [
  { id: 'Shusha', label: 'Şuşa & Qarabağ' },
  { id: 'Qusar', label: 'Şahdağ & Qusar' },
  { id: 'Sheki', label: 'Şəki & Qəbələ' },
  { id: 'Quba', label: 'Quba & Xınalıq' },
  { id: 'Lankaran', label: 'Lənkəran & Lerik' },
  { id: 'Shamakhi', label: 'Şamaxı & İsmayıllı' },
  { id: 'Goygol', label: 'Göygöl & Gəncə' },
];

const DURATION_OPTIONS = [
  { id: '1', label: '1 Günlük' },
  { id: 'weekend', label: 'Həftəsonu (1-2 gün)' },
  { id: 'multi', label: 'Çoxgünlük (3+ gün)' },
];

const TRANSPORT_OPTIONS = [
  { id: 'SPRINTER', label: 'VIP Sprinter' },
  { id: 'STANDARD_48', label: 'Komfortlu Avtobus' },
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
            onClick={onReset}
          >
            Sıfırla
          </button>
        )}
      </div>

      {/* Bölgə */}
      <div className="web-domestic-sidebar-section">
        <div className="web-domestic-section-label">Bölgə</div>
        <div className="web-domestic-checkbox-list">
          {REGION_OPTIONS.map((region) => {
            const isChecked = filters.selectedRegions.includes(region.id);
            return (
              <label key={region.id} className="web-domestic-checkbox-row">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() =>
                    toggleArrayValue(filters.selectedRegions, region.id, 'selectedRegions')
                  }
                  className="web-domestic-checkbox-input"
                />
                <span className="web-domestic-checkbox-text">{region.label}</span>
              </label>
            );
          })}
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
