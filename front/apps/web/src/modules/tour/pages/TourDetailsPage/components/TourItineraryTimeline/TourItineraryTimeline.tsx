'use client';

import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import {
  ItineraryItem,
  Tour,
  buildTourMapPoints,
  formatTourRouteText,
} from '@toursales/types';
import { TourRouteMap } from '@toursales/ui';
import { ItineraryList } from '@/modules/tour/components/ItineraryList/ItineraryList';
import './TourItineraryTimeline.css';

interface TourItineraryTimelineProps {
  itinerary?: ItineraryItem[];
  tour?: Tour;
}

export const TourItineraryTimeline: React.FC<TourItineraryTimelineProps> = ({
  itinerary,
  tour,
}) => {
  const [activePointId, setActivePointId] = useState<string | null>(null);
  const isDomestic = tour?.type === 'DOMESTIC';

  const routeText = useMemo(() => (tour ? formatTourRouteText(tour) : ''), [tour]);

  const routePoints = useMemo(() => {
    if (!isDomestic || !tour) return [];
    return buildTourMapPoints({
      meetingPoint: tour.meetingPoint || tour.meetingPointAddress,
      meetingLat: tour.meetingLat ?? tour.meetingPointLat,
      meetingLng: tour.meetingLng ?? tour.meetingPointLng,
      regions: tour.regions?.length ? tour.regions : (tour.region ? [tour.region] : undefined),
      routeStops: tour.routeStops,
    });
  }, [isDomestic, tour]);

  return (
    <div className="web-tour-itinerary-timeline-wrapper">
      <div className="web-itinerary-intro">
        <div className="web-itinerary-header-row">
          <h3 className="web-section-heading">Səyahət Qrafiki və Proqramı</h3>
          {routeText && (
            <div className="web-itinerary-route-badge">
              <MapPin size={14} />
              <span>{routeText}</span>
            </div>
          )}
        </div>
        <p className="web-itinerary-subtitle">
          Tur zamanı ziyarət ediləcək tarixi məkanlar, istirahət saatları və yemək fasilələri günbəgün qeyd olunmuşdur.
        </p>
      </div>

      {isDomestic && routePoints.length > 0 && (
        <div className="web-itinerary-map-wrap">
          <TourRouteMap
            points={routePoints}
            fallbackAddress={tour?.meetingPoint || tour?.meetingPointAddress}
            title="Proqram üzrə Marşrut Xəritəsi"
            height={280}
            activePointId={activePointId}
            onPointClick={(pt) => setActivePointId(pt.id || null)}
          />
        </div>
      )}

      <ItineraryList
        items={itinerary}
        onRegionSelect={
          isDomestic && routePoints.length > 0
            ? (regionCode) => setActivePointId(`stop-${regionCode}`)
            : undefined
        }
      />
    </div>
  );
};
