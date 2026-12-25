'use client';

import React from 'react';
import './DomesticResultsBar.css';

export type DomesticSortOption =
  | 'newest'
  | 'popular'
  | 'price_asc'
  | 'price_desc'
  | 'rating'
  | 'date_asc';

interface DomesticResultsBarProps {
  totalResults: number;
  sortBy: DomesticSortOption;
  onSortChange: (newSort: DomesticSortOption) => void;
  activeFilterCount: number;
  onResetFilters: () => void;
}

export const DomesticResultsBar: React.FC<DomesticResultsBarProps> = ({
  totalResults,
  sortBy,
  onSortChange,
  activeFilterCount,
  onResetFilters,
}) => {
  return (
    <div className="web-domestic-results-bar">
      <div className="web-domestic-results-count-wrap">
        <span className="web-domestic-count-number">{totalResults}</span>
        <span className="web-domestic-count-label">tur tapıldı</span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            className="web-domestic-active-filter-tag"
            title="Bütün filtrləri sıfırla"
          >
            {activeFilterCount} filtr tətbiq olunub (sıfırla)
          </button>
        )}
      </div>

      <div className="web-domestic-sort-wrap">
        <label htmlFor="domestic-sort-select" className="web-domestic-sort-label">
          Sırala:
        </label>
        <select
          id="domestic-sort-select"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as DomesticSortOption)}
          className="web-domestic-sort-select"
        >
          <option value="newest">Ən yenilər</option>
          <option value="popular">Ən populyar</option>
          <option value="price_asc">Qiymət: Ucuzdan bahaya</option>
          <option value="price_desc">Qiymət: Bahadan ucuza</option>
          <option value="rating">Reytinq: Ən yüksək</option>
          <option value="date_asc">Çıxış tarixi: Yaxından uzağa</option>
        </select>
      </div>
    </div>
  );
};
