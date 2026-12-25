'use client';

import React from 'react';
import { Clock, MapPin } from 'lucide-react';
import { ItineraryItem, findAzRegion, getAzRegionLabel } from '@toursales/types';
import './ItineraryList.css';

interface ItineraryListProps {
  items?: ItineraryItem[];
  routeText?: string;
  onRegionSelect?: (regionCode: string) => void;
}

export const ItineraryList: React.FC<ItineraryListProps> = ({
  items = [],
  routeText,
  onRegionSelect,
}) => {
  if (!items || items.length === 0) {
    return (
      <p className="web-itinerary-empty">
        Bu tur üçün ətraflı günbəgün proqram tezliklə əlavə olunacaqdır.
      </p>
    );
  }

  // Group items by day
  const grouped = items.reduce((acc, item) => {
    const day = item.day || 1;
    if (!acc[day]) acc[day] = [];
    acc[day].push(item);
    return acc;
  }, {} as Record<number, ItineraryItem[]>);

  return (
    <div className="web-itinerary-timeline">
      {routeText && (
        <div className="web-itinerary-list-route-header">
          <MapPin size={14} />
          <span>{routeText}</span>
        </div>
      )}

      {Object.entries(grouped).map(([day, dayItems]) => (
        <div key={day} className="web-itinerary-day-group">
          <div className="web-itinerary-day-header">
            <span className="web-itinerary-day-badge">Gün {day}</span>
          </div>

          <div className="web-itinerary-step-list">
            {dayItems.map((item, idx) => {
              const regionLabel =
                item.regionName?.trim() ||
                (item.regionCode ? getAzRegionLabel(item.regionCode) : '');
              const matchedRegion = findAzRegion(item.regionCode || item.regionName);
              const regionTargetCode = matchedRegion?.code || item.regionCode;

              return (
                <div key={item.id || idx} className="web-itinerary-step">
                  <div className="web-itinerary-step-marker" />
                  <div className="web-itinerary-step-content">
                    <div className="web-itinerary-step-meta">
                      <div className="web-itinerary-time">
                        <Clock size={14} /> {item.time}
                      </div>
                      {regionLabel &&
                        (onRegionSelect && regionTargetCode ? (
                          <button
                            type="button"
                            className="web-itinerary-region-badge is-clickable"
                            onClick={() => onRegionSelect(regionTargetCode)}
                            title={`${regionLabel} nöqtəsini xəritədə göstər`}
                          >
                            <MapPin size={12} />
                            <span>{regionLabel}</span>
                          </button>
                        ) : (
                          <span className="web-itinerary-region-badge">
                            <MapPin size={12} />
                            <span>{regionLabel}</span>
                          </span>
                        ))}
                    </div>
                    <h4 className="web-itinerary-step-title">{item.title}</h4>
                    <p className="web-itinerary-step-desc">{item.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
