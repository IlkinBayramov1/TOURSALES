'use client';

import React from 'react';
import './ForeignResultsBar.css';

interface ForeignResultsBarProps {
  totalResults: number;
  sortBy: string;
  onSortChange: (newSort: string) => void;
  activeFilterCount: number;
  onResetFilters: () => void;
}

export const ForeignResultsBar: React.FC<ForeignResultsBarProps> = ({
  totalResults,
  sortBy,
  onSortChange,
  activeFilterCount,
  onResetFilters,
}) => {
  return (
    <div className="web-foreign-results-bar">
      <div className="web-foreign-results-count-wrap">
        <span className="web-foreign-count-number">{totalResults}</span>
        <span className="web-foreign-count-label">tur tapıldı</span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            className="web-foreign-active-filter-tag"
            title="Bütün filtrləri sıfırla"
          >
            {activeFilterCount} filtr tətbiq olunub (sıfırla)
          </button>
        )}
      </div>

      <div className="web-foreign-sort-wrap">
        <label htmlFor="foreign-sort-select" className="web-foreign-sort-label">
          Sırala:
        </label>
        <select
          id="foreign-sort-select"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value)}
          className="web-foreign-sort-select"
        >
          <option value="newest">Ən yenilər</option>
          <option value="popular">Ən çox seçilən</option>
          <option value="price_asc">Qiymət: Ucuzdan bahaya</option>
          <option value="price_desc">Qiymət: Bahadan ucuza</option>
          <option value="rating">Reytinq: Ən yüksək</option>
          <option value="date_asc">Tarix: Ən yaxın</option>
        </select>
      </div>
    </div>
  );
};
