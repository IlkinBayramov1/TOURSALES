'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import { Hotel, RoomType } from '@toursales/types';
import { resolveMediaUrl, extractImageList } from '@toursales/ui';
import { useCurrency } from '../../../../../../shared/context/CurrencyContext';
import './HotelCard.css';

interface HotelCardProps {
  hotel: Hotel;
}

const getCategoryLabel = (category?: string) => {
  switch (category) {
    case 'LUXURY':
      return 'Lüks və Premium';
    case 'RESORT':
      return 'Kurort';
    case 'BOUTIQUE':
      return 'Butik';
    case 'SPA':
      return 'Sağlamlıq və SPA';
    case 'BUSINESS':
      return 'Biznes';
    case 'BUDGET':
      return 'Büdcəli / Ailəvi';
    default:
      return category || 'Otel';
  }
};

export const HotelCard: React.FC<HotelCardProps> = ({ hotel }) => {
  const { formatPrice } = useCurrency();
  const FALLBACK_HOTEL_IMAGE = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=800&q=80';
  const mainImage =
    resolveMediaUrl(hotel.featuredImage) ||
    extractImageList(hotel.images, [FALLBACK_HOTEL_IMAGE])[0];

  // Otaqların ən aşağı baza qiyməti
  const minPrice =
    hotel.roomTypes && hotel.roomTypes.length > 0
      ? Math.min(...hotel.roomTypes.map((r: RoomType) => Number(r.basePrice)))
      : (hotel.minPrice ? Number(hotel.minPrice) : 120);

  // Xidmətlərin təhlükəsiz massivə çevrilməsi
  let amenitiesList: string[] = [];
  const rawAmenities: unknown = hotel.amenities;
  if (Array.isArray(rawAmenities)) {
    amenitiesList = rawAmenities.filter((a): a is string => typeof a === 'string');
  } else if (typeof rawAmenities === 'string') {
    try {
      const parsed = JSON.parse(rawAmenities);
      amenitiesList = Array.isArray(parsed) ? parsed : [rawAmenities];
    } catch {
      amenitiesList = rawAmenities.split(',').map((a: string) => a.trim());
    }
  }

  const monthlyPrice = Math.round(minPrice / 12);

  return (
    <div className="web-hotel-card">
      <div className="web-hotel-card-media">
        <img
          src={mainImage}
          alt={hotel.name}
          className="web-hotel-card-img"
          loading="lazy"
        />
        <div className="web-hotel-card-badges">
          {hotel.starRating && (
            <span className="web-hotel-card-badge web-hotel-badge-star">
              {hotel.starRating} Ulduzlu
            </span>
          )}
          <span className="web-hotel-card-badge web-hotel-badge-cat">
            {getCategoryLabel(hotel.category)}
          </span>
        </div>
      </div>

      <div className="web-hotel-card-body">
        {/* Məkan */}
        <div className="web-hotel-card-location">
          {hotel.city}, {hotel.region || 'Azərbaycan'}
        </div>

        {/* Otel adı */}
        <h2 className="web-hotel-card-name" title={hotel.name}>
          {hotel.name}
        </h2>

        {/* Xidmətlər (ikonsuz, sadə etiketlər) */}
        {amenitiesList.length > 0 && (
          <div className="web-hotel-card-amenities">
            {amenitiesList.slice(0, 4).map((amenity, idx) => (
              <span key={idx} className="web-hotel-amenity-tag">
                {amenity}
              </span>
            ))}
          </div>
        )}

        {/* Ödəniş üstünlükləri qeydi */}
        <div className="web-hotel-card-perks">
          {hotel.allowDeposit && (
            <span className="web-hotel-perk-text">30% İlkin Ödəniş</span>
          )}
          {hotel.allowInstallments && (
            <span className="web-hotel-perk-text">Birkart ilə {formatPrice(monthlyPrice)}/ay</span>
          )}
        </div>

        {/* Alt hissə: Qiymət və keçid düyməsi */}
        <div className="web-hotel-card-footer">
          <div className="web-hotel-card-price-wrap">
            <span className="web-hotel-card-price-label">Gecəlik qiymət</span>
            <div className="web-hotel-card-price-val">
              {formatPrice(minPrice)} <span className="web-hotel-price-unit">/ gecə</span>
            </div>
          </div>

          <Link
            to={`/hotels/${hotel.id}`}
            className="web-hotel-card-action-btn"
          >
            Otaqları seç
          </Link>
        </div>
      </div>
    </div>
  );
};
