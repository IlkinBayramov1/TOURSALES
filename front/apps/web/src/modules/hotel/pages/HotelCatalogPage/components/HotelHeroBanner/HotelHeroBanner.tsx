'use client';

import React from 'react';
import './HotelHeroBanner.css';

export interface HotelHeroSearchFilters {
  keyword: string;
  city: string;
  category: string;
  checkIn: string;
  checkOut: string;
  guests: string;
}

interface HotelHeroBannerProps {
  filters: HotelHeroSearchFilters;
  onFilterChange: (newFilters: Partial<HotelHeroSearchFilters>) => void;
  onSearch: () => void;
  onReset: () => void;
  selectedCity: string;
  onCitySelect: (city: string) => void;
}

const POPULAR_CITIES = [
  'Bütün Şəhərlər',
  'Qəbələ',
  'Quba',
  'Şuşa',
  'Lənkəran',
  'Bakı',
  'Şəki',
  'Naftalan',
  'Qusar',
  'Şamaxı'
];

const HOTEL_CATEGORIES = [
  { id: '', label: 'Bütün Kateqoriyalar' },
  { id: 'LUXURY', label: 'Lüks və Premium' },
  { id: 'RESORT', label: 'Kurort və Dağ İstirahəti' },
  { id: 'BOUTIQUE', label: 'Butik Otel' },
  { id: 'SPA', label: 'Sağlamlıq və SPA' },
  { id: 'BUSINESS', label: 'Biznes və Şəhər' },
  { id: 'BUDGET', label: 'Büdcəli / Ailəvi' }
];

export const HotelHeroBanner: React.FC<HotelHeroBannerProps> = ({
  filters,
  onFilterChange,
  onSearch,
  onReset,
  selectedCity,
  onCitySelect,
}) => {
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch();
  };

  const hasActiveFilters = Boolean(
    filters.keyword.trim() ||
    (filters.city && filters.city !== 'Bütün Şəhərlər') ||
    filters.category ||
    filters.checkIn ||
    filters.checkOut ||
    filters.guests
  );

  return (
    <div className="web-hotel-hero-container">
      <div className="web-hotel-hero-card">
        {/* Əsas başlıq və sadə izah mətni */}
        <div className="web-hotel-hero-header">
          <h1 className="web-hotel-hero-title">Azərbaycan Otelləri və İstirahət Mərkəzləri</h1>
          <p className="web-hotel-hero-subtitle">
            Ölkə üzrə seçilmiş otellər, dağ kurortları və istirahət mərkəzləri. 30% ilkin ödəniş və 12 ayadək faizsiz taksit imkanı.
          </p>

          {/* Sadə mətn nişanları - ikonsuz */}
          <div className="web-hotel-badges-row">
            <span className="web-hotel-badge-pill">4 və 5 Ulduzlu Otellər</span>
            <span className="web-hotel-badge-pill">12 Ayadək Taksit</span>
            <span className="web-hotel-badge-pill">30% İlkin Ödəniş</span>
            <span className="web-hotel-badge-pill">Pulsuz Ləğvetmə</span>
          </div>

          {/* Sürətli şəhər seçimi - ikonsuz */}
          <div className="web-hotel-cities-row">
            <span className="web-hotel-cities-label">Populyar şəhərlər:</span>
            <div className="web-hotel-cities-chips">
              {POPULAR_CITIES.map((city) => {
                const isActive = (selectedCity || 'Bütün Şəhərlər') === city;
                return (
                  <button
                    key={city}
                    type="button"
                    onClick={() => onCitySelect(city)}
                    className={`web-hotel-city-chip ${isActive ? 'is-active' : ''}`}
                  >
                    {city}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sadə və aydın Axtarış Konsolu - ikonsuz */}
        <form className="web-hotel-search-console" onSubmit={handleSubmit}>
          <div className="web-hotel-search-grid">
            {/* Sahə 1: Otel və ya məkan */}
            <div className="web-hotel-field web-hotel-field-keyword">
              <label htmlFor="hotel-keyword-input" className="web-hotel-label">
                Otel və ya məkan
              </label>
              <div className="web-hotel-input-wrapper">
                <input
                  id="hotel-keyword-input"
                  type="text"
                  placeholder="Məsələn: Tufandağ, Marxal, Qafqaz..."
                  value={filters.keyword}
                  onChange={(e) => onFilterChange({ keyword: e.target.value })}
                  className="web-hotel-input"
                />
                {filters.keyword && (
                  <button
                    type="button"
                    onClick={() => onFilterChange({ keyword: '' })}
                    className="web-hotel-clear-text-btn"
                    title="Təmizlə"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>

            {/* Sahə 2: Şəhər */}
            <div className="web-hotel-field">
              <label htmlFor="hotel-city-select" className="web-hotel-label">
                Şəhər
              </label>
              <select
                id="hotel-city-select"
                value={filters.city || 'Bütün Şəhərlər'}
                onChange={(e) => onFilterChange({ city: e.target.value })}
                className="web-hotel-select"
              >
                {POPULAR_CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Sahə 3: Kateqoriya */}
            <div className="web-hotel-field">
              <label htmlFor="hotel-category-select" className="web-hotel-label">
                Kateqoriya
              </label>
              <select
                id="hotel-category-select"
                value={filters.category}
                onChange={(e) => onFilterChange({ category: e.target.value })}
                className="web-hotel-select"
              >
                {HOTEL_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Sahə 4: Giriş tarixi */}
            <div className="web-hotel-field">
              <label htmlFor="hotel-checkin-input" className="web-hotel-label">
                Giriş tarixi
              </label>
              <input
                id="hotel-checkin-input"
                type="date"
                value={filters.checkIn}
                onChange={(e) => onFilterChange({ checkIn: e.target.value })}
                className="web-hotel-input"
              />
            </div>

            {/* Sahə 5: Çıxış tarixi */}
            <div className="web-hotel-field">
              <label htmlFor="hotel-checkout-input" className="web-hotel-label">
                Çıxış tarixi
              </label>
              <input
                id="hotel-checkout-input"
                type="date"
                value={filters.checkOut}
                min={filters.checkIn || undefined}
                onChange={(e) => onFilterChange({ checkOut: e.target.value })}
                className="web-hotel-input"
              />
            </div>

            {/* Sahə 6: Qonaq sayı */}
            <div className="web-hotel-field">
              <label htmlFor="hotel-guests-select" className="web-hotel-label">
                Qonaq sayı
              </label>
              <select
                id="hotel-guests-select"
                value={filters.guests}
                onChange={(e) => onFilterChange({ guests: e.target.value })}
                className="web-hotel-select"
              >
                <option value="">Bütün qonaqlar</option>
                <option value="1">1 qonaq</option>
                <option value="2">2 qonaq</option>
                <option value="3">3 qonaq</option>
                <option value="4">4 və daha çox qonaq</option>
              </select>
            </div>
          </div>

          {/* Əməliyyat düymələri */}
          <div className="web-hotel-search-actions">
            <button type="submit" className="web-hotel-btn-submit">
              Axtar
            </button>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={onReset}
                className="web-hotel-btn-reset"
              >
                Filtrləri sıfırla
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
