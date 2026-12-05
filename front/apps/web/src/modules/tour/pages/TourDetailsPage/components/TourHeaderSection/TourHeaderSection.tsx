import React, { useState } from 'react';
import { MapPin, Calendar, Star, Share2, Heart, Check, Plane, Bus, AlertTriangle, Globe } from 'lucide-react';
import { Tour } from '@toursales/types';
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
        <Badge variant="neutral">
          <MapPin size={12} strokeWidth={1.75} /> {tour.region}
        </Badge>
        <Badge variant="info">
          {tour.flightIncluded || tour.hasFlight ? (
            <>
              <Plane size={12} strokeWidth={1.75} /> Aviabilet Daxil
            </>
          ) : (
            <>
              <Bus size={12} strokeWidth={1.75} />{' '}
              {tour.busType === 'SPRINTER' || (tour.capacity && tour.capacity <= 20)
                ? 'VIP Sprinter'
                : tour.busType === 'VIP_30'
                ? 'VIP Neoplan (30 Yer)'
                : 'Komfort Avtobus'}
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
