'use client';

import React, { useState } from 'react';
import { MapPin, Calendar, Star, Share2, Heart, Check, Plane, Bus, AlertTriangle, Globe } from 'lucide-react';
import {
  Tour,
  formatTourRouteText,
  formatVehicleDisplayName,
  resolveVehicleSpec,
} from '@toursales/types';
import { Badge, Button } from '@toursales/ui';
import { formatDate } from '@/shared/utils/formatters';
import { useToast } from '@/shared/context/ToastContext';
import { useFavorites } from '@/shared/context/FavoritesContext';
import './TourHeaderSection.css';

interface TourHeaderSectionProps {
  tour: Tour;
}

export const TourHeaderSection: React.FC<TourHeaderSectionProps> = ({ tour }) => {
  const { isFavorite: checkFavorite, toggleFavorite } = useFavorites();
  const isFav = checkFavorite(tour.id);
  const [copied, setCopied] = useState(false);
  const { info } = useToast();

  const routeText = formatTourRouteText(tour) || tour.destinationCountry || tour.region;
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

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    info('Tur linki kopyalandı!', 'Paylaş');
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="web-tour-header-section">
      <div className="web-tour-header-badges">
        <Badge variant={tour.type === 'DOMESTIC' ? 'primary' : 'info'} pill>
          {tour.type === 'DOMESTIC' ? (
            <>
              <MapPin size={12} strokeWidth={1.75} /> Daxili Tur
            </>
          ) : (
            <>
              <Globe size={12} strokeWidth={1.75} /> Xarici Tur
            </>
          )}
        </Badge>
        {tour.isKarabakh && (
          <Badge variant="gold" pill>
            Qarabağ Tarixi Marşrutu
          </Badge>
        )}
        {routeText && (
          <Badge variant="neutral">
            <MapPin size={12} strokeWidth={1.75} /> {routeText}
          </Badge>
        )}
        <Badge variant="info">
          {hasFlight ? (
            <>
              <Plane size={12} strokeWidth={1.75} />{' '}
              {tour.flightDetails?.outbound?.airline?.trim()
                ? `Aviabilet Daxil · ${tour.flightDetails.outbound.airline.trim()}`
                : 'Aviabilet Daxil'}
            </>
          ) : (
            <>
              <Bus size={12} strokeWidth={1.75} /> {vehicleLabel}
              {vendorHoldCount > 0 ? ` · ${sellableCapacity} satış yeri` : ''}
            </>
          )}
        </Badge>
        {tour.availableSeats !== undefined && tour.availableSeats <= 5 && tour.availableSeats > 0 && (
          <Badge variant="error" pill>
            <AlertTriangle size={12} strokeWidth={1.75} /> Son {tour.availableSeats} yer qaldı
          </Badge>
        )}
      </div>

      <h1 className="web-tour-header-title">{tour.title}</h1>

      <div className="web-tour-header-meta">
        <div className="web-tour-meta-item">
          <Calendar size={16} className="meta-icon" />
          <span>
            {tour.startDate ? formatDate(tour.startDate) : 'Hər həftəsonu'}
            {tour.endDate && formatDate(tour.endDate) !== formatDate(tour.startDate)
              ? ` — ${formatDate(tour.endDate)}`
              : ''}
          </span>
        </div>

        {tour.rating && (
          <div className="web-tour-meta-item">
            <Star size={16} className="star-icon-filled" />
            <strong>{tour.rating.toFixed(1)}</strong>
            <span>({tour.reviewsCount || 0} rəy)</span>
          </div>
        )}

        <div className="web-tour-header-actions">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={copied ? <Check size={16} /> : <Share2 size={16} />}
            onClick={handleShare}
          >
            {copied ? 'Kopyalandı' : 'Paylaş'}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Heart size={16} fill={isFav ? '#ff385c' : 'none'} color={isFav ? '#ff385c' : 'currentColor'} />}
            onClick={() => toggleFavorite(tour)}
          >
            {isFav ? 'Bəyənildi' : 'Yadda saxla'}
          </Button>
        </div>
      </div>
    </div>
  );
};
