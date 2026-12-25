'use client';

import React from 'react';
import './CampaignResultsBar.css';

interface CampaignResultsBarProps {
  totalResults: number;
  activeCategory: string;
  searchQuery: string;
  sortBy: string;
  onSortChange: (sort: string) => void;
  onResetAll: () => void;
}

export const CampaignResultsBar: React.FC<CampaignResultsBarProps> = ({
  totalResults,
  activeCategory,
  searchQuery,
  sortBy,
  onSortChange,
  onResetAll,
}) => {
  const hasFilter = Boolean(activeCategory !== 'ALL' || searchQuery.trim());

  return (
    <div className="web-campaign-results-bar">
      <div className="web-campaign-results-count-wrap">
        <span className="web-campaign-count-number">{totalResults}</span>
        <span className="web-campaign-count-label">aktiv kampaniya mövcuddur</span>
        {hasFilter && (
          <button
            type="button"
            onClick={onResetAll}
            className="web-campaign-active-reset-btn"
          >
            Filtrləri sıfırla
          </button>
        )}
      </div>

      <div className="web-campaign-sort-wrap">
        <label htmlFor="campaign-sort-select" className="web-campaign-sort-label">
          Sırala:
        </label>
        <select
          id="campaign-sort-select"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value)}
          className="web-campaign-sort-select"
        >
          <option value="latest">Ən son əlavə olunan</option>
          <option value="discount_high">Ən yüksək endirim</option>
          <option value="ending_soon">Tezliklə bitən</option>
        </select>
      </div>
    </div>
  );
};
