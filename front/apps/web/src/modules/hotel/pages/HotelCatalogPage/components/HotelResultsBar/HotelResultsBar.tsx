'use client';

import React from 'react';
import './HotelResultsBar.css';

interface HotelResultsBarProps {
  totalResults: number;
  sortBy: string;
  onSortChange: (newSort: string) => void;
  activeFilterCount: number;
  onResetFilters: () => void;
}

export const HotelResultsBar: React.FC<HotelResultsBarProps> = ({
  totalResults,
  sortBy,
  onSortChange,
  activeFilterCount,
  onResetFilters,
}) => {
  return (
    <div className="web-hotel-results-bar">
      <div className="web-hotel-results-count-wrap">
        <span className="web-hotel-count-number">{totalResults}</span>
        <span className="web-hotel-count-label">otel təklifi tapıldı</span>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            className="web-hotel-active-filter-tag"
            title="Bütün filtrləri sıfırla"
          >
            {activeFilterCount} filtr tətbiq olunub (sıfırla)
          </button>
        )}
      </div>

      <div className="web-hotel-sort-wrap">
        <label htmlFor="hotel-sort-select" className="web-hotel-sort-label">
          Sırala:
        </label>
        <select
          id="hotel-sort-select"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value)}
          className="web-hotel-sort-select"
        >
          <option value="popular">Ən çox seçilən</option>
          <option value="price_asc">Qiymət: Ucuzdan bahaya</option>
          <option value="price_desc">Qiymət: Bahadan ucuza</option>
          <option value="rating_desc">Reytinq: Ən yüksək</option>
        </select>
      </div>
    </div>
  );
};
