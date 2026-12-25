'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import './HotelEmptyState.css';

interface HotelEmptyStateProps {
  onReset: () => void;
  searchQuery?: string;
  selectedCity?: string;
}

export const HotelEmptyState: React.FC<HotelEmptyStateProps> = ({
  onReset,
  searchQuery,
  selectedCity,
}) => {
  const hasSpecificFilter = Boolean(
    searchQuery || (selectedCity && selectedCity !== 'Bütün Şəhərlər')
  );

  return (
    <div className="web-hotel-empty-state">
      <h3 className="web-hotel-empty-title">
        {hasSpecificFilter
          ? 'Axtarışa uyğun otel tapılmadı'
          : 'Hazırda aktiv otel təklifi tapılmadı'}
      </h3>

      <p className="web-hotel-empty-desc">
        {hasSpecificFilter
          ? 'Seçdiyiniz axtarış meyarlarına və ya filtrlərə uyğun otel tapılmadı. Süzgəcləri sıfırlayaraq bütün otelləri nəzərdən keçirə və ya istədiyiniz tələblərə uyğun fərdi rezervasiya sifarişi göndərə bilərsiniz.'
          : 'Otellər siyahısı yenilənir. Zəhmət olmasa bir qədər sonra yenidən yoxlayın və ya fərdi sifariş üçün bizimlə əlaqə saxlayın.'}
      </p>

      <div className="web-hotel-empty-actions">
        <button
          type="button"
          onClick={onReset}
          className="web-hotel-empty-btn-reset"
        >
          Filtrləri sıfırla
        </button>

        <Link to="/custom-tour" className="web-hotel-empty-btn-custom">
          Fərdi otel sifarişi göndər
        </Link>
      </div>
    </div>
  );
};
