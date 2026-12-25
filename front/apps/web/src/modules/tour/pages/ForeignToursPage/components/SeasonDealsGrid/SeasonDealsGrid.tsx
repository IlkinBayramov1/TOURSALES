'use client';

import React from 'react';
import { Tour } from '@toursales/types';
import { TourCard } from '@/modules/tour/components/TourCard/TourCard';
import { Flame, Sparkles, Percent, CalendarCheck, ArrowRight } from 'lucide-react';
import './SeasonDealsGrid.css';

interface SeasonDealsGridProps {
  tours: Tour[];
  onSelectDestination?: (dest: string) => void;
}

const CAMPAIGN_CARDS = [
  {
    icon: <Percent size={24} color="#b45309" strokeWidth={1.75} />,
    title: 'Türkiyə Kurortları Erkən Rezervasiya',
    badge: '30%-dək Endirim',
    destId: 'Turkey',
    desc: 'Antalya, Bodrum və Alanyanın ultra lüks otelləri üçün erkən bron fürsətləri. 30% depozitlə yerinizi ayırın.',
    tag: 'All Inclusive',
  },
  {
    icon: <Sparkles size={24} color="#1d4ed8" strokeWidth={1.75} />,
    title: 'Dubay & BƏƏ Lüks Turları',
    badge: '12 Ay 0% Taksit',
    destId: 'UAE',
    desc: 'Bütün xarici pasport sahibləri üçün asan e-Viza dəstəyi, 5 ulduzlu şəhər və çimərlik otellərində unudulmaz tətil.',
    tag: 'Lüks & Alış-Veriş',
  },
  {
    icon: <CalendarCheck size={24} color="#047857" strokeWidth={1.75} />,
    title: 'Klassik Avropa Şengen Qrup Turları',
    badge: 'Viza Dəstəyi Daxil',
    destId: 'Europe',
    desc: 'İtaliya, Fransa və Çexiya şəhərlərini əhatə edən zəngin ekskursiya proqramı, aviabilet və sığorta təminatı.',
    tag: 'Tarix & Mədəniyyət',
  },
];

export const SeasonDealsGrid: React.FC<SeasonDealsGridProps> = ({ 
  tours, 
  onSelectDestination 
}) => {
  return (
    <section className="web-season-deals">
      {/* Kampaniya və Erkən Rezervasiya Vitrini */}
      <div className="web-season-campaign-card">
        <div className="web-season-campaign-header">
          <div className="web-season-campaign-badge">
            <Flame size={16} />
            <span>2026 Mövsümi Kampaniyalar & Erkən Rezervasiya</span>
          </div>
          <h3 className="web-season-deals-title">
            Beynəlxalq Səyahətlərdə <span className="text-cyan-gradient">Erkən Rezervasiya Fürsətləri</span>
          </h3>
          <p className="web-season-deals-subtitle">
            Uçuş tarixinə 30-90 gün qalmış bron edərək 30%-dək qənaət edin və cəmi 30% ilkin depozitlə yerinizi zəmanətə alın.
          </p>
        </div>

        <div className="web-season-campaign-grid">
          {CAMPAIGN_CARDS.map((card, idx) => (
            <div 
              key={idx} 
              className="web-season-card-tile"
              onClick={() => onSelectDestination && onSelectDestination(card.destId)}
            >
              <div className="web-season-card-top">
                <div className="web-season-card-icon-box">{card.icon}</div>
                <span className="web-season-card-badge">{card.badge}</span>
              </div>
              <h4 className="web-season-card-title">{card.title}</h4>
              <p className="web-season-card-desc">{card.desc}</p>
              <div className="web-season-card-footer">
                <span className="web-season-card-tag">{card.tag}</span>
                <span className="web-season-card-link" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  Turlara Bax <ArrowRight size={14} strokeWidth={1.75} />
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Mövcud Turlar Varsa Göstər */}
      {tours.length > 0 && (
        <div className="web-season-tours-wrapper">
          <div className="web-season-tours-header">
            <div className="web-season-deals-title-group">
              <Flame className="text-cyan" size={22} />
              <h4 className="web-season-tours-title">Xüsusi Seçilmiş Paketlər</h4>
            </div>
            <span className="web-season-tours-count">{tours.length} tur mövcuddur</span>
          </div>

          <div className="web-season-deals-grid">
            {tours.map((tour) => (
              <TourCard key={tour.id} tour={tour} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
