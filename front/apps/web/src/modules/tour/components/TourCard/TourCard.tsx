import React from 'react';
import { Link } from 'react-router-dom';
import { Star, ShieldCheck, Award, Heart, Bus, PlaneTakeoff, ArrowRight, AlertCircle } from 'lucide-react';
import { Tour } from '@toursales/types';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { useFavorites } from '@/shared/context/FavoritesContext';
import { formatDate } from '@/shared/utils/formatters';
import './TourCard.css';

interface TourCardProps {
  tour: Tour;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
}

export const TourCard: React.FC<TourCardProps> = ({
  tour,
  isFavorite: isFavoriteProp,
  onToggleFavorite: onToggleFavoriteProp,
}) => {
  const { formatPrice } = useCurrency();
  const { isFavorite: checkFavorite, toggleFavorite } = useFavorites();
  
  const effectiveIsFavorite = isFavoriteProp !== undefined ? isFavoriteProp : checkFavorite(tour.id);

  const isDomestic = tour.type === 'DOMESTIC' || tour.category === 'DOMESTIC';
  
  // Smart Yield Pricing Calculation
  const basePrice = tour.basePrice ?? tour.price ?? 0;
  const currentPrice = tour.dynamicPrice ?? tour.price ?? basePrice;
  const hasEarlyBirdDiscount = currentPrice < basePrice;

  const points = Math.max(15, Math.round(currentPrice * 0.05));
  const availableSeats = tour.availableSeats;
  const isLowSeats = availableSeats !== undefined && availableSeats > 0 && availableSeats <= 5;
  const isSoldOut = availableSeats !== undefined && availableSeats === 0;

  const companyName = tour.company?.name || tour.company?.legalName || tour.companyName || 'Lisenziyalı Operator';
  const rating = Number(tour.ratingAvg || tour.rating || tour.company?.rating || 0);

  // Transport Type Label
  const hasFlight = Boolean(tour.flightIncluded || tour.hasFlight);
  const isSprinter = tour.busType === 'SPRINTER' || (tour.capacity && tour.capacity <= 20);
  const isVip30 = tour.busType === 'VIP_30';

  let tourImage = 'https://images.unsplash.com/photo-1548777123-e216912df7d8?auto=format&fit=crop&q=80&w=600';
  if (Array.isArray(tour.images) && tour.images.length > 0 && tour.images[0]) {
    tourImage = tour.images[0];
  } else if (typeof tour.images === 'string') {
    try {
      const parsed = JSON.parse(tour.images);
      if (Array.isArray(parsed) && parsed.length > 0) tourImage = parsed[0];
    } catch {
      if ((tour.images as string).startsWith('http')) tourImage = tour.images;
    }
  }

  const handleFavoriteClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onToggleFavoriteProp) {
      onToggleFavoriteProp();
    } else {
      toggleFavorite(tour);
    }
  };

  return (
    <div className={`web-tour-product-card ${isSoldOut ? 'tour-sold-out' : ''}`}>
      <div className="web-tour-thumbnail-wrapper">
        <img
          src={tourImage}
          alt={tour.title}
          className="web-tour-img"
          loading="lazy"
        />

        {/* Floating Top Left Badge */}
        <div className="web-floating-badges-stack">
          <span className="web-floating-card-badge">
            {isDomestic ? 'Daxili Tur' : 'Xarici Tur'}
          </span>
        </div>

        {/* Wishlist Button */}
        <button
          type="button"
          className={`web-wishlist-btn ${effectiveIsFavorite ? 'web-wishlist-active' : ''}`}
          onClick={handleFavoriteClick}
          aria-label={effectiveIsFavorite ? 'Seçilmişlərdən çıxar' : 'Seçilmişlərə əlavə et'}
        >
          <Heart
            size={17}
            strokeWidth={1.75}
            fill={effectiveIsFavorite ? '#1D4ED8' : 'none'}
            color={effectiveIsFavorite ? '#1D4ED8' : '#0F172A'}
          />
        </button>

        {/* Bottom Thumbnail Overlays: Scarcity / Transport & Loyalty Points */}
        <div className="web-thumbnail-bottom-row">
          {isLowSeats ? (
            <div className="web-scarcity-indicator-badge">
              <span>Son {availableSeats} yer</span>
            </div>
          ) : isSoldOut ? (
            <div className="web-soldout-indicator-badge">
              <AlertCircle size={12} strokeWidth={1.75} />
              <span>Yerlər dolub</span>
            </div>
          ) : (
            <div className="web-transport-badge">
              {hasFlight ? <PlaneTakeoff size={12} strokeWidth={1.75} /> : <Bus size={12} strokeWidth={1.75} />}
              <span>{hasFlight ? 'Uçuş Daxil' : isSprinter ? 'VIP Sprinter' : isVip30 ? 'VIP Neoplan' : 'Komfort Avtobus'}</span>
            </div>
          )}

          <div className="web-loyalty-points-indicator">
            <Award size={12} strokeWidth={1.75} />
            <span>+{points} Xal</span>
          </div>
        </div>
      </div>

      <div className="web-tour-product-meta-body">
        <div className="web-operator-row">
          <div className="web-operator-title-group">
            <ShieldCheck size={14} strokeWidth={1.75} className="web-verified-icon" />
            <span className="web-operator-company-name" title={companyName}>
              {companyName}
            </span>
          </div>
          <div className="web-rating-info-group">
            <Star size={14} strokeWidth={1.75} className="web-star-rating-icon" />
            <span>{rating > 0 ? rating.toFixed(1) : 'Yeni'}</span>
          </div>
        </div>

        <h3 className="web-tour-title-heading" title={tour.title}>
          <Link to={`/tours/${tour.id}`}>{tour.title}</Link>
        </h3>

        <div className="web-tour-calendar-timeline">
          {hasFlight ? <PlaneTakeoff size={14} strokeWidth={1.75} /> : <Bus size={14} strokeWidth={1.75} />}
          <span>{tour.startDate ? formatDate(tour.startDate) : 'Hər həftəsonu'}</span>
          {tour.destination && <span>• {tour.destination}</span>}
        </div>

        <div className="web-tour-price-row">
          <div className="web-price-meta-block">
            {hasEarlyBirdDiscount ? (
              <>
                <div className="web-price-strikethrough-row">
                  <span className="web-original-price">{formatPrice(basePrice)}</span>
                  <span className="web-yield-tag">Erkən endirim</span>
                </div>
                <h4 className="web-discounted-price">{formatPrice(currentPrice)}</h4>
              </>
            ) : (
              <>
                <span>Başlayan qiymətlərlə</span>
                <h4>{formatPrice(currentPrice)}</h4>
              </>
            )}
          </div>

          <Link to={`/tours/${tour.id}`} className="web-btn-product-redirect">
            <span>{isSoldOut ? 'Növbəyə Yazıl' : 'Yer Seç'}</span>
            <ArrowRight size={14} strokeWidth={1.75} />
          </Link>
        </div>
      </div>
    </div>
  );
};
