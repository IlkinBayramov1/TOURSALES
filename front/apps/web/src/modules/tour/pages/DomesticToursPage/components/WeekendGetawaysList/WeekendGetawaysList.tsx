'use client';

import React from 'react';
import { Tour } from '@toursales/types';
import { TourCard } from '@/modules/tour/components/TourCard/TourCard';
import { Sparkles, MapPin, Bus, Coffee, CalendarDays, ArrowRight } from 'lucide-react';
import './WeekendGetawaysList.css';

interface WeekendGetawaysListProps {
  tours: Tour[];
  onSelectWeekend?: () => void;
}

export const WeekendGetawaysList: React.FC<WeekendGetawaysListProps> = ({ 
  tours,
  onSelectWeekend 
}) => {
  const weekendTours = tours.filter(
    (t) => !t.isKarabakh && (t.isWeekend || (t.durationDays && t.durationDays <= 2))
  );

  return (
    <section className="web-weekend-getaways">
      <div className="web-weekend-header">
        <div className="web-weekend-title-group">
          <div className="web-weekend-icon-badge">
            <Sparkles size={20} />
          </div>
          <div>
            <h3 className="web-weekend-title">1 Günlük Həftəsonu Səyahətləri</h3>
            <p className="web-weekend-subtitle">
              Şənbə və Bazar günləri Bakıdan birbaşa çıxışlı, istirahət və təbiət qoynunda günübirlik turlar
            </p>
          </div>
        </div>

        {/* Toplanış və xidmət nişanları */}
        <div className="web-weekend-perks-strip">
          <div className="web-weekend-perk">
            <MapPin size={14} className="text-gold" />
            <span>Toplanış: Gənclik m/s (06:30 - 07:00)</span>
          </div>
          <div className="web-weekend-perk">
            <Bus size={14} className="text-cyan" />
            <span>Mercedes Sprinter & Neoplan</span>
          </div>
          <div className="web-weekend-perk">
            <Coffee size={14} className="text-amber" />
            <span>Səhər Yeməyi & Çay Süfrəsi</span>
          </div>
        </div>
      </div>

      {weekendTours.length > 0 ? (
        <div className="web-weekend-grid">
          {weekendTours.slice(0, 4).map((tour) => (
            <TourCard key={tour.id} tour={tour} />
          ))}
        </div>
      ) : (
        <div className="web-weekend-fallback-card">
          <div className="web-weekend-fallback-content">
            <div className="web-weekend-fallback-badge">
              <CalendarDays size={14} />
              <span>Həftəsonu İstirahəti</span>
            </div>
            <h4 className="web-weekend-fallback-title">
              Şənbə və Bazar Günləri Üçün Günübirlik Çıxışlar
            </h4>
            <p className="web-weekend-fallback-desc">
              Quba Qəçrəş meşəsi, Şamaxı Dəmirçi rəsədxanası, İsmayıllı Lahıc qəsəbəsi və Şəki xan sarayına 
              hər həftəsonu səhər tezdən çıxışla unudulmaz təbiət gəzintiləri.
            </p>
            {onSelectWeekend && (
              <button
                type="button"
                onClick={onSelectWeekend}
                className="web-weekend-fallback-btn"
              >
                <span>Bütün Həftəsonu Turlarını Süzgəclə</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
