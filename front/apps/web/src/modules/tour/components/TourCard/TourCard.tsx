'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import { Star, ShieldCheck, Award, Heart, Bus, PlaneTakeoff, ArrowRight, AlertCircle, Layers, MapPin } from 'lucide-react';
import {
  Tour,
  getTourRouteRegionLabels,
  formatTourRouteText,
  formatVehicleDisplayName,
  resolveVehicleSpec,
} from '@toursales/types';
import { extractImageList } from '@toursales/ui';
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
  const isForeign = tour.type === 'FOREIGN' || tour.category === 'FOREIGN';
  const tourForRoute = tour.type ? tour : { ...tour, type: tour.category };
  const routeLabels = getTourRouteRegionLabels(tourForRoute);
  const showMultiRouteSubtitle = (isDomestic || isForeign) && routeLabels.length > 1;
  const multiRouteText = showMultiRouteSubtitle ? formatTourRouteText(tourForRoute, 3) : '';
  const fullRouteTitle = showMultiRouteSubtitle ? formatTourRouteText(tourForRoute) : '';
  
  // Smart Yield Pricing Calculation
  const isPackagesMode = tour.pricingMode === 'PACKAGES' && Boolean(tour.packages?.length);
  const basePrice = tour.basePrice ?? tour.price ?? 0;
  const currentPrice = tour.dynamicPrice ?? tour.price ?? basePrice;
  const minPackagePrice = isPackagesMode
    ? Math.min(...tour.packages!.map((pkg) => Number(pkg.dynamicPrice ?? pkg.price ?? 0)))
    : undefined;
  const startingPrice = isPackagesMode
    ? (tour.minPrice ?? minPackagePrice ?? currentPrice)
    : currentPrice;
  const hasEarlyBirdDiscount = !isPackagesMode && currentPrice < basePrice;

  const points = Math.max(15, Math.round(startingPrice * 0.05));
  const availableSeats = tour.availableSeats;
  const isLowSeats = availableSeats !== undefined && availableSeats > 0 && availableSeats <= 5;
  const isSoldOut = availableSeats !== undefined && availableSeats === 0;

  const companyName = tour.company?.name || tour.company?.legalName || tour.companyName || 'Lisenziyalı Operator';
  const rating = Number(tour.ratingAvg || tour.rating || tour.company?.rating || 0);

  // Transport Type Label
  const hasFlight = Boolean(tour.flightIncluded || tour.hasFlight);
  const isGenericTransport =
    !tour.transportType || ['bus', 'flight'].includes(tour.transportType.trim().toLowerCase());
  const rawTransport = !isGenericTransport
    ? tour.transportType
    : tour.busCapacity
    ? undefined
    : tour.busType;
  const vendorHoldCount =
    tour.vendorHoldCount ?? (Array.isArray(tour.vendorHoldSeats) ? tour.vendorHoldSeats.length : 0);
  const vehicleSpec = resolveVehicleSpec(
    rawTransport,
    tour.busCapacity || tour.capacity || tour.maxParticipants
  );
  const rawCapacity = tour.capacity ?? tour.maxParticipants;
  const totalBusSeats =
    tour.busCapacity && tour.busCapacity > 0
      ? tour.busCapacity
      : rawCapacity !== undefined
      ? rawCapacity + vendorHoldCount
      : vehicleSpec.defaultCapacity;
  const sellableCapacity =
    tour.busCapacity && tour.busCapacity > 0
      ? Math.max(0, tour.busCapacity - vendorHoldCount)
      : (rawCapacity ?? Math.max(0, totalBusSeats - vendorHoldCount));
  const dynamicVehicleLabel = formatVehicleDisplayName(vehicleSpec, sellableCapacity, true);
  const vehicleLabel =
    vendorHoldCount > 0 || sellableCapacity !== vehicleSpec.defaultCapacity || !tour.vehicleLabel
      ? dynamicVehicleLabel
      : tour.vehicleLabel;
  const outboundAirline = tour.flightDetails?.outbound?.airline?.trim();
  const flightBadgeText = outboundAirline ? `Uçuş Daxil · ${outboundAirline}` : 'Uçuş Daxil';
  const transportTitle = hasFlight
    ? flightBadgeText
    : vendorHoldCount > 0
    ? `${vehicleLabel} · ${sellableCapacity} satış yeri (${vendorHoldCount} xidməti yer)`
    : vehicleLabel;

  const FALLBACK_TOUR_IMAGE = 'https://images.unsplash.com/photo-1548777123-e216912df7d8?auto=format&fit=crop&q=80&w=600';
  const tourImage = extractImageList(tour.images, [FALLBACK_TOUR_IMAGE])[0];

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
          onError={(e) => {
            const img = e.currentTarget;
            if (img.src !== FALLBACK_TOUR_IMAGE) {
              img.src = FALLBACK_TOUR_IMAGE;
            }
          }}
        />

        {/* Floating Top Left Badge */}
        <div className="web-floating-badges-stack">
          <span className="web-floating-card-badge">
            {isDomestic ? 'Daxili Tur' : 'Xarici Tur'}
          </span>
          {isPackagesMode && (
            <span className="web-floating-card-badge web-floating-packages-badge">
              <Layers size={11} strokeWidth={2} />
              <span>{tour.packages!.length} paket</span>
            </span>
          )}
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
            <div className="web-transport-badge" title={transportTitle}>
              {hasFlight ? <PlaneTakeoff size={12} strokeWidth={1.75} /> : <Bus size={12} strokeWidth={1.75} />}
              <span>{hasFlight ? flightBadgeText : vehicleLabel}</span>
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

        {showMultiRouteSubtitle && multiRouteText && (
          <div className="web-tour-route-subtitle" title={fullRouteTitle}>
            <MapPin size={13} strokeWidth={1.85} />
            <span>{multiRouteText}</span>
          </div>
        )}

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
                <h4>{formatPrice(startingPrice)}</h4>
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
