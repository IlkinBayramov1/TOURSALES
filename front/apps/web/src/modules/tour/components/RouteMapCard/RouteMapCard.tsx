'use client';

import React, { useMemo } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import {
  TourRouteStop,
  buildTourMapPoints,
  formatTourRouteText,
} from '@toursales/types';
import {
  Card,
  Button,
  TourRouteMap,
  TourRouteMapPoint,
  buildGoogleMapsDirectionsUrl,
} from '@toursales/ui';
import './RouteMapCard.css';

interface RouteMapCardProps {
  meetingPoint: string;
  meetingLat?: number | null;
  meetingLng?: number | null;
  regions?: string[];
  routeStops?: TourRouteStop[];
  points?: TourRouteMapPoint[];
  title?: string;
  height?: number;
}

export const RouteMapCard: React.FC<RouteMapCardProps> = ({
  meetingPoint,
  meetingLat,
  meetingLng,
  regions,
  routeStops,
  points,
  title = 'Toplanış və Marşrut Xəritəsi',
  height = 290,
}) => {
  const resolvedPoints = useMemo<TourRouteMapPoint[]>(() => {
    if (points && points.length > 0) return points;
    return buildTourMapPoints({
      meetingPoint,
      meetingLat,
      meetingLng,
      regions,
      routeStops,
    });
  }, [points, meetingPoint, meetingLat, meetingLng, regions, routeStops]);

  const routeText = useMemo(
    () => formatTourRouteText({ regions, routeStops }),
    [regions, routeStops]
  );

  const mapUrl = useMemo(
    () => buildGoogleMapsDirectionsUrl(resolvedPoints, meetingPoint),
    [resolvedPoints, meetingPoint]
  );

  return (
    <Card variant="default" className="web-route-map-card">
      <div className="web-route-map-header">
        <div className="web-route-map-icon">
          <MapPin size={22} />
        </div>
        <div className="web-route-map-header-info">
          <h4 className="web-route-map-title">Toplanış və Görüş Yeri</h4>
          <p className="web-route-map-address">{meetingPoint || 'Təyin edilməyib'}</p>
          {routeText && (
            <span className="web-route-map-route-pill">Marşrut: {routeText}</span>
          )}
        </div>
      </div>

      <TourRouteMap
        points={resolvedPoints}
        fallbackAddress={meetingPoint}
        title={title}
        height={height}
        showDirectionsLink={false}
        showSummaryStrip={true}
        emptyTitle="Xəritə koordinatları əlavə edilməyib"
        emptySubtitle={
          meetingPoint
            ? `Toplanış ünvanı: ${meetingPoint}`
            : 'Toplanış məntəqəsi və ya marşrut nöqtələri əlavə edildikdə xəritədə görünəcək.'
        }
      />

      <div className="web-route-map-actions">
        <a href={mapUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'none' }}>
          <Button variant="outline" size="sm" leftIcon={<Navigation size={16} />}>
            Google Maps-da aç
          </Button>
        </a>
      </div>
    </Card>
  );
};
