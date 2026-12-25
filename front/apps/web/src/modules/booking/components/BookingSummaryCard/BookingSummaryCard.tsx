'use client';

import React from 'react';
import { Tour, TourPackage, PriceCalculationResult, formatTourRouteText } from '@toursales/types';
import { Card, Badge, extractImageList } from '@toursales/ui';
import { MapPin, Calendar, Users, Layers, CheckCircle2 } from 'lucide-react';
import { formatDate } from '@/shared/utils/formatters';
import { getPackageInclusions } from '@/modules/tour/utils/packageHelpers';
import { DynamicPriceBreakdown } from '../DynamicPriceBreakdown/DynamicPriceBreakdown';
import './BookingSummaryCard.css';

interface BookingSummaryCardProps {
  tour: Tour;
  selectedSeats: number[];
  priceBreakdown: PriceCalculationResult | null;
  passengersCount?: number;
  selectedPackage?: TourPackage | null;
}

export const BookingSummaryCard: React.FC<BookingSummaryCardProps> = ({
  tour,
  selectedSeats,
  priceBreakdown,
  passengersCount,
  selectedPackage,
}) => {
  const isForeign = tour.type === 'FOREIGN';
  const effectiveSeatsCount = isForeign
    ? (passengersCount || priceBreakdown?.seatsCount || 1)
    : selectedSeats.length;

  const pkgName = selectedPackage?.name || priceBreakdown?.packageName || null;
  const pkgInclusions = selectedPackage
    ? getPackageInclusions(selectedPackage)
    : Array.isArray(priceBreakdown?.packageInclusions)
    ? priceBreakdown!.packageInclusions
    : [];

  const routeText = formatTourRouteText(tour) || tour.destinationCountry || tour.region;
  const FALLBACK = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=600&q=80';
  const image = extractImageList(tour.images, [FALLBACK])[0];

  return (
    <Card variant="glass" className="web-booking-summary-card">
      <div className="web-summary-tour-preview">
        <img src={image} alt={tour.title} className="web-summary-img" />
        <div className="web-summary-tour-info">
          <div className="web-summary-badges-row">
            <Badge variant={isForeign ? 'info' : 'primary'} size="sm" pill>
              {isForeign ? 'Xarici Tur' : 'Daxili Tur'}
            </Badge>
            {pkgName && (
              <Badge variant="info" size="sm" pill>
                <Layers size={11} /> Paket: {pkgName}
              </Badge>
            )}
          </div>
          <h4 className="web-summary-title">{tour.title}</h4>
          {routeText && (
            <span className="web-summary-region">
              <MapPin size={13} /> {routeText}
            </span>
          )}
        </div>
      </div>

      <div className="web-summary-details">
        <div className="web-summary-row">
          <Calendar size={15} />
          <span>{formatDate(tour.startDate)}</span>
        </div>
        <div className="web-summary-row">
          <Users size={15} />
          <span>
            {isForeign
              ? `Sərnişin sayı: ${effectiveSeatsCount} nəfər`
              : selectedSeats.length > 0
              ? `Seçilən yerlər: ${selectedSeats.join(', ')}`
              : 'Oturacaq seçilməyib'}
          </span>
        </div>
      </div>

      {pkgName && (
        <div className="web-summary-package-box">
          <div className="web-summary-package-head">
            <Layers size={14} />
            <span>{pkgName} paketinə daxildir</span>
          </div>
          {pkgInclusions.length > 0 ? (
            <ul className="web-summary-package-list">
              {pkgInclusions.map((item, idx) => (
                <li key={idx}>
                  <CheckCircle2 size={13} className="web-summary-package-check" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="web-summary-package-empty">Standart tur xidmətləri daxildir</span>
          )}
        </div>
      )}

      <DynamicPriceBreakdown
        breakdown={priceBreakdown}
        seatsCount={effectiveSeatsCount}
        packageName={pkgName}
      />
    </Card>
  );
};
