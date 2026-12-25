'use client';

import React from 'react';
import './CampaignHeroBanner.css';

interface CampaignHeroBannerProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  onResetSearch: () => void;
  onQuickCodeSelect: (code: string) => void;
  totalActiveCount: number;
  quickCodes?: string[];
}

export const CampaignHeroBanner: React.FC<CampaignHeroBannerProps> = ({
  searchQuery,
  onSearchChange,
  onResetSearch,
  onQuickCodeSelect,
  totalActiveCount,
  quickCodes = [],
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
  };

  return (
    <div className="web-campaign-hero-container">
      <div className="web-campaign-hero-card">
        {/* Başlıq və sadə izah */}
        <div className="web-campaign-hero-header">
          <h1 className="web-campaign-hero-title">Xüsusi Təkliflər və Kampaniyalar</h1>
          <p className="web-campaign-hero-subtitle">
            Mövsümi endirimlər, rəsmi promo kodlar və sərfəli səyahət fürsətləri. Kodları rezervasiya zamanı tətbiq edərək dərhal endirim əldə edin.
          </p>

          {/* Sadə mətn nişanları - ikonsuz */}
          <div className="web-campaign-badges-row">
            <span className="web-campaign-badge-pill">Rəsmi Promo Kodlar</span>
            <span className="web-campaign-badge-pill">12 Ayadək Taksit</span>
            <span className="web-campaign-badge-pill">Mövsümi Endirimlər</span>
            <span className="web-campaign-badge-pill">Ani Aktivləşmə</span>
            <span className="web-campaign-badge-pill">{totalActiveCount} Aktiv Təklif</span>
          </div>

          {/* Sürətli populyar promokod seçimi */}
          {quickCodes.length > 0 && (
            <div className="web-campaign-quick-codes-row">
              <span className="web-campaign-quick-label">Aktiv kodlar:</span>
              <div className="web-campaign-quick-chips">
                {quickCodes.map((code) => {
                  const isActive = searchQuery.toUpperCase() === code.toUpperCase();
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => onQuickCodeSelect(isActive ? '' : code)}
                      className={`web-campaign-quick-chip ${isActive ? 'is-active' : ''}`}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sadə və aydın Axtarış Konsolu - ikonsuz */}
        <form className="web-campaign-search-form" onSubmit={handleSubmit}>
          <div className="web-campaign-search-field">
            <label htmlFor="campaign-search-input" className="web-campaign-label">
              Promo kod və ya açar söz axtarışı
            </label>
            <div className="web-campaign-input-wrapper">
              <input
                id="campaign-search-input"
                type="text"
                placeholder="Məsələn: YAY15, QARABAG15, Şuşa, Antalya..."
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                className="web-campaign-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={onResetSearch}
                  className="web-campaign-clear-btn"
                  title="Axtarışı təmizlə"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
