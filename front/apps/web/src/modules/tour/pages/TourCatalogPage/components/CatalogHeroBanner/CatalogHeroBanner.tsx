'use client';

import React, { useState } from 'react';
import { Globe, Search } from 'lucide-react';
import './CatalogHeroBanner.css';

interface CatalogHeroBannerProps {
  totalCount: number;
  searchValue?: string;
  onSearch?: (value: string) => void;
}

export const CatalogHeroBanner: React.FC<CatalogHeroBannerProps> = ({
  totalCount,
  searchValue = '',
  onSearch,
}) => {
  const [localSearch, setLocalSearch] = useState(searchValue);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) {
      onSearch(localSearch);
    }
  };

  return (
    <header className="web-collection-banner">
      <div className="web-collection-banner-content">
        <div className="web-collection-title-wrap">
          <div className="web-collection-icon-wrap">
            <Globe size={26} strokeWidth={1.75} className="web-collection-banner-icon" />
          </div>
          <div>
            <div className="web-collection-badge-promo">
              <span>Bütün Turlar Kataloqu</span>
            </div>
            <h1 className="web-collection-page-title">Kəşf Etməyə Başlayın</h1>
            <p className="web-collection-page-subtitle">
              Hazırda sistemdə <strong>{totalCount} aktiv tur</strong> mövcuddur. Filtrlərlə sizə uyğun turları saniyələr içində tapın.
            </p>
          </div>
        </div>
      </div>

      {/* Embedded Search Bar */}
      <form className="web-collection-search-bar-floating" onSubmit={handleSubmit}>
        <Search size={18} strokeWidth={1.75} className="web-collection-search-icon" />
        <input
          type="text"
          placeholder="İstiqamət, şəhər, təcrübə və ya tur şirkəti axtarın..."
          value={localSearch}
          onChange={(e) => setLocalSearch(e.target.value)}
        />
        <button type="submit" className="web-btn-collection-search">
          Axtar
        </button>
      </form>
    </header>
  );
};
