'use client';

import React, { useState, useEffect } from 'react';
import { Link } from '@/shared/navigation';
import { Building, MapPin, Star, ArrowRight } from 'lucide-react';
import { hotelApi } from '../../api/hotelApi';
import { TourHotelCrossSellItem } from '@toursales/types';
import { extractImageList } from '@toursales/ui';
import { useCurrency } from '../../../../shared/context/CurrencyContext';
import './TourHotelCrossSell.css';

interface TourHotelCrossSellProps {
  tourId: string;
}

export const TourHotelCrossSell: React.FC<TourHotelCrossSellProps> = ({ tourId }) => {
  const [recommendations, setRecommendations] = useState<TourHotelCrossSellItem[]>([]);
  const [loading, setLoading] = useState(true);
  const { formatPrice } = useCurrency();

  useEffect(() => {
    let isMounted = true;
    const loadRecommendations = async () => {
      try {
        const data = await hotelApi.getTourRecommendedHotels(tourId);
        if (isMounted) {
          setRecommendations(data || []);
        }
      } catch {
        if (isMounted) {
          setRecommendations([]);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadRecommendations();
    return () => {
      isMounted = false;
    };
  }, [tourId]);

  if (loading || recommendations.length === 0) {
    return null;
  }

  return (
    <section className="tour-hotel-cross-sell-section">
      <div className="tour-cross-sell-header">
        <div className="tour-cross-sell-title-wrap">
          <div className="tour-cross-sell-icon">
            <Building size={22} strokeWidth={1.75} />
          </div>
          <div>
            <h3 className="tour-cross-sell-title">Bu Tur Üçün Seçilmiş Otellər</h3>
            <p className="tour-cross-sell-subtitle">
              Turla birlikdə sifariş edin, xüsusi 10% paket endirimi və 30% ilkin depozit üstünlüyü əldə edin.
            </p>
          </div>
        </div>

        <span className="tour-cross-sell-badge">Paket Endirimi</span>
      </div>

      <div className="tour-cross-sell-grid">
        {recommendations.map((rec) => {
          const targetHotelId = rec.id || rec.hotelId;
          if (!targetHotelId) return null;

          const hotelName = rec.name || rec.hotelName || 'Seçilmiş Otel';
          const hotelCity = rec.city || rec.hotelCity || 'Azərbaycan';
          const starRating = rec.starRating || rec.hotelStarRating || 5;
          const FALLBACK_HOTEL_IMAGE = 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=600&q=80';
          const resolvedRecImages = extractImageList(rec.images);
          const hotelImg =
            resolvedRecImages.length > 0
              ? resolvedRecImages[0]
              : extractImageList(rec.hotelImages, [FALLBACK_HOTEL_IMAGE])[0];

          const discountPct = rec.packageDiscountPercent || 10;
          const baseRate = Number(rec.minPrice || rec.basePrice || 120);
          const discountedPrice = Math.round(baseRate * (1 - discountPct / 100));

          return (
            <div key={targetHotelId} className="tour-cross-sell-card">
              <div className="tour-cross-sell-img-wrap">
                <img
                  src={hotelImg}
                  alt={hotelName}
                  className="tour-cross-sell-img"
                  loading="lazy"
                />
              </div>

              <div className="tour-cross-sell-card-body">
                <div className="tour-cross-sell-stars-row">
                  {Array.from({ length: starRating }).map((_, i) => (
                    <Star key={i} size={12} strokeWidth={1.75} className="tour-cross-sell-star" />
                  ))}
                  <span className="tour-cross-sell-discount-label">
                    -{discountPct}% Paket
                  </span>
                </div>

                <h4 className="tour-cross-sell-hotel-name">{hotelName}</h4>

                <div className="tour-cross-sell-location">
                  <MapPin size={13} strokeWidth={1.75} />
                  <span>{hotelCity}</span>
                </div>

                <div className="tour-cross-sell-pricing-row">
                  <div className="tour-cross-sell-prices">
                    <span className="tour-cross-sell-old-price">{formatPrice(baseRate)}</span>
                    <span className="tour-cross-sell-new-price">{formatPrice(discountedPrice)} / gecə</span>
                  </div>

                  <Link
                    to={`/hotels/${targetHotelId}?fromTour=${tourId}`}
                    className="tour-cross-sell-add-btn"
                  >
                    <span>Otelə Bax</span>
                    <ArrowRight size={14} strokeWidth={1.75} />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
