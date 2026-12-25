'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type LType from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, ExternalLink, Compass } from 'lucide-react';
import './TourRouteMap.css';

export interface TourRouteMapPoint {
  id?: string;
  code?: string;
  label: string;
  subLabel?: string;
  lat: number;
  lng: number;
  isOrigin?: boolean;
  order?: number;
}

export function calculateRouteDistanceKm(points: TourRouteMapPoint[]): number {
  if (!Array.isArray(points) || points.length < 2) return 0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const p1 = points[i - 1];
    const p2 = points[i];
    const dLat = toRad(Number(p2.lat) - Number(p1.lat));
    const dLng = toRad(Number(p2.lng) - Number(p1.lng));
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(Number(p1.lat))) *
        Math.cos(toRad(Number(p2.lat))) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    total += R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  return Math.round(total);
}

export function buildGoogleMapsDirectionsUrl(
  points: TourRouteMapPoint[],
  fallbackAddress?: string | null
): string {
  const valid = (points || []).filter(
    (p) =>
      Number.isFinite(Number(p.lat)) &&
      Number.isFinite(Number(p.lng)) &&
      Number(p.lat) !== 0 &&
      Number(p.lng) !== 0
  );
  if (valid.length === 0) {
    return fallbackAddress
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fallbackAddress)}`
      : 'https://www.google.com/maps/@40.4093,49.8671,7z';
  }
  if (valid.length === 1) {
    return `https://www.google.com/maps/search/?api=1&query=${valid[0].lat},${valid[0].lng}`;
  }
  const origin = `${valid[0].lat},${valid[0].lng}`;
  const destination = `${valid[valid.length - 1].lat},${valid[valid.length - 1].lng}`;
  const middle = valid.slice(1, -1).map((p) => `${p.lat},${p.lng}`);
  const params = new URLSearchParams({
    api: '1',
    origin,
    destination,
    travelmode: 'driving',
  });
  if (middle.length > 0) {
    params.set('waypoints', middle.join('|'));
  }
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export interface TourRouteMapProps {
  points: TourRouteMapPoint[];
  fallbackAddress?: string | null;
  title?: string;
  height?: number;
  interactive?: boolean;
  showSummaryStrip?: boolean;
  showDirectionsLink?: boolean;
  showCoordinates?: boolean;
  activePointId?: string | null;
  onPointClick?: (point: TourRouteMapPoint) => void;
  className?: string;
  emptyTitle?: string;
  emptySubtitle?: string;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(L: typeof LType, point: TourRouteMapPoint, displayNumber: string, isActive: boolean): LType.DivIcon {
  const variantClass = point.isOrigin ? 'ts-map-pin-origin' : 'ts-map-pin-stop';
  const activeClass = isActive ? 'is-active' : '';
  return L.divIcon({
    className: 'ts-map-div-icon',
    html: `<div class="ts-map-pin ${variantClass} ${activeClass}"><span>${escapeHtml(displayNumber)}</span></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

export const TourRouteMap: React.FC<TourRouteMapProps> = ({
  points,
  fallbackAddress,
  title = 'Marşrut Xəritəsi',
  height = 290,
  interactive = true,
  showSummaryStrip = true,
  showDirectionsLink = true,
  showCoordinates = false,
  activePointId = null,
  onPointClick,
  className = '',
  emptyTitle = 'Xəritə nöqtəsi seçilməyib',
  emptySubtitle = 'Rayon və ya toplanış nöqtəsi əlavə etdikcə marşrut xəritədə görünəcək.',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leafletLibRef = useRef<typeof LType | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<string, LType.Marker>>(new Map());
  const [focusedId, setFocusedId] = useState<string | null>(activePointId);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    setFocusedId(activePointId);
  }, [activePointId]);

  const validPoints = useMemo(() => {
    return (points || []).filter(
      (p) =>
        Number.isFinite(Number(p.lat)) &&
        Number.isFinite(Number(p.lng)) &&
        Number(p.lat) !== 0 &&
        Number(p.lng) !== 0
    );
  }, [points]);

  const totalDistanceKm = useMemo(() => calculateRouteDistanceKm(validPoints), [validPoints]);
  const googleMapsUrl = useMemo(
    () => buildGoogleMapsDirectionsUrl(validPoints, fallbackAddress),
    [validPoints, fallbackAddress]
  );

  // Initialize Leaflet map instance (client-only dynamic import for SSR safety)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || validPoints.length === 0 || typeof window === 'undefined') return;

    let cancelled = false;

    const initMap = async () => {
      if (!leafletLibRef.current) {
        const leafletMod = await import('leaflet');
        leafletLibRef.current = (leafletMod.default || leafletMod) as typeof LType;
      }
      if (cancelled || !containerRef.current) return;
      const L = leafletLibRef.current;

      if (!mapRef.current) {
        const map = L.map(containerRef.current, {
          center: [40.4093, 47.7],
          zoom: 7,
          scrollWheelZoom: false,
          dragging: interactive,
          zoomControl: interactive,
          attributionControl: false,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 18,
        }).addTo(map);

        const group = L.layerGroup().addTo(map);
        mapRef.current = map;
        layerGroupRef.current = group;
        setMapReady(true);

        // Ensure crisp tiles after parent transitions/tabs become visible
        setTimeout(() => {
          try {
            map.invalidateSize();
          } catch {
            // ignore unmounted state
          }
        }, 150);
      }
    };

    initMap();

    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
        markersByIdRef.current.clear();
        setMapReady(false);
      }
    };
  }, [validPoints.length === 0, interactive]);

  // Draw / update markers & directional route polyline
  useEffect(() => {
    const L = leafletLibRef.current;
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!mapReady || !L || !map || !group || validPoints.length === 0) return;

    group.clearLayers();
    markersByIdRef.current.clear();

    const latLngs: LType.LatLngExpression[] = [];
    let stopCounter = 1;

    validPoints.forEach((pt, idx) => {
      const lat = Number(pt.lat);
      const lng = Number(pt.lng);
      const key = pt.id || `${pt.code || pt.label}-${idx}`;
      const badgeText = pt.isOrigin ? 'S' : String(pt.order ?? stopCounter++);
      const isActive = focusedId === key;

      latLngs.push([lat, lng]);

      const marker = L.marker([lat, lng], {
        icon: createPinIcon(L, pt, badgeText, isActive),
      });

      const titlePrefix = pt.isOrigin ? 'Başlanğıc' : `${badgeText}-ci dayanacaq`;
      const popupLines = [
        `<div class="ts-map-popup">`,
        `<div class="ts-map-popup-tag">${escapeHtml(titlePrefix)}</div>`,
        `<strong>${escapeHtml(pt.label)}</strong>`,
        pt.subLabel ? `<div class="ts-map-popup-sub">${escapeHtml(pt.subLabel)}</div>` : '',
        `<div class="ts-map-popup-coords">${lat.toFixed(4)}, ${lng.toFixed(4)}</div>`,
        `</div>`,
      ].join('');

      marker.bindPopup(popupLines);
      marker.bindTooltip(pt.isOrigin ? `Başlanğıc: ${pt.label}` : `${badgeText}. ${pt.label}`, {
        direction: 'top',
        offset: [0, -14],
      });

      marker.on('click', () => {
        setFocusedId(key);
        onPointClick?.(pt);
      });

      marker.addTo(group);
      markersByIdRef.current.set(key, marker);
    });

    if (latLngs.length >= 2) {
      L.polyline(latLngs, {
        color: '#4f46e5',
        weight: 4,
        opacity: 0.85,
        dashArray: '8, 7',
      }).addTo(group);

      // Subtle solid glow under dashed route
      L.polyline(latLngs, {
        color: '#818cf8',
        weight: 8,
        opacity: 0.22,
      }).addTo(group);
    }

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 11, { animate: false });
    } else {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [34, 34], maxZoom: 12, animate: false });
    }

    try {
      map.invalidateSize();
    } catch {
      // ignore
    }
  }, [mapReady, validPoints, focusedId, onPointClick]);

  const handleChipFocus = (pt: TourRouteMapPoint, idx: number) => {
    const key = pt.id || `${pt.code || pt.label}-${idx}`;
    setFocusedId(key);
    const map = mapRef.current;
    const marker = markersByIdRef.current.get(key);
    if (map && marker) {
      map.setView([Number(pt.lat), Number(pt.lng)], Math.max(map.getZoom(), 10), { animate: true });
      marker.openPopup();
    }
    onPointClick?.(pt);
  };

  let chipStopCounter = 1;

  return (
    <div className={`ts-route-map-wrapper ${className}`.trim()}>
      <div className="ts-route-map-header">
        <div className="ts-route-map-title-group">
          <Compass size={16} className="ts-route-map-icon" />
          <span className="ts-route-map-title">{title}</span>
          {validPoints.length > 0 && (
            <span className="ts-route-map-meta-pill">
              {validPoints.filter((p) => !p.isOrigin).length || validPoints.length} nöqtə
              {totalDistanceKm > 0 ? ` · ~${totalDistanceKm} km` : ''}
            </span>
          )}
        </div>

        {showDirectionsLink && (validPoints.length > 0 || fallbackAddress) && (
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="ts-route-map-gmaps-btn"
          >
            <Navigation size={13} />
            <span>Google Maps-da aç</span>
            <ExternalLink size={12} />
          </a>
        )}
      </div>

      {validPoints.length === 0 ? (
        <div className="ts-route-map-empty" style={{ minHeight: `${height}px` }}>
          <div className="ts-route-map-empty-icon">
            <MapPin size={24} />
          </div>
          <strong>{emptyTitle}</strong>
          <p>{emptySubtitle}</p>
        </div>
      ) : (
        <div className="ts-route-map-canvas-shell" style={{ height: `${height}px` }}>
          <div ref={containerRef} className="ts-route-map-canvas" />
        </div>
      )}

      {showSummaryStrip && validPoints.length > 0 && (
        <div className="ts-route-map-stops-strip">
          {validPoints.map((pt, idx) => {
            const key = pt.id || `${pt.code || pt.label}-${idx}`;
            const numLabel = pt.isOrigin ? 'Start' : String(pt.order ?? chipStopCounter++);
            const isActive = focusedId === key;
            return (
              <React.Fragment key={key}>
                {idx > 0 && <span className="ts-route-map-arrow">→</span>}
                <button
                  type="button"
                  className={`ts-route-map-stop-chip ${pt.isOrigin ? 'origin' : ''} ${isActive ? 'active' : ''}`}
                  onClick={() => handleChipFocus(pt, idx)}
                >
                  <span className="ts-route-map-stop-num">{numLabel}</span>
                  <span className="ts-route-map-stop-label">{pt.label}</span>
                  {showCoordinates && (
                    <span className="ts-route-map-stop-coords">
                      ({Number(pt.lat).toFixed(2)}, {Number(pt.lng).toFixed(2)})
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </div>
      )}
    </div>
  );
};
