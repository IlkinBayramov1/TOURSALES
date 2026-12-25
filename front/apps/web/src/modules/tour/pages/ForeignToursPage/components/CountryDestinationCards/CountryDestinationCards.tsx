'use client';

import React from 'react';
import { Card } from '@toursales/ui';
import { Tour } from '@toursales/types';
import { Globe, Check, Compass, Sparkles } from 'lucide-react';
import './CountryDestinationCards.css';

interface CountryDestinationCardsProps {
  selectedCountry: string;
  onSelectCountry: (country: string) => void;
  allTours?: Tour[];
}

export interface DestinationCountryItem {
  id: string;
  name: string;
  cities: string;
  flag: string;
  image: string;
  visaBadge: string;
  badgeType: 'free' | 'evisa' | 'support';
}

const COUNTRIES: DestinationCountryItem[] = [
  {
    id: 'Turkey',
    name: 'Türkiyə',
    cities: 'Antalya, İstanbul, Kapadokya, Trabzon',
    flag: 'TR',
    image: 'https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?auto=format&fit=crop&w=600&q=80',
    visaBadge: 'Vizasız Giriş',
    badgeType: 'free',
  },
  {
    id: 'Georgia',
    name: 'Gürcüstan',
    cities: 'Tbilisi, Batumi, Kazbegi',
    flag: 'GE',
    image: 'https://images.unsplash.com/photo-1565008447742-97f6f38c985c?auto=format&fit=crop&w=600&q=80',
    visaBadge: '1 İl Vizasız',
    badgeType: 'free',
  },
  {
    id: 'UAE',
    name: 'BƏƏ (Dubay)',
    cities: 'Dubay, Abu Dabi, Şarja',
    flag: 'AE',
    image: 'https://images.unsplash.com/photo-1512453979798-5ea266f8880c?auto=format&fit=crop&w=600&q=80',
    visaBadge: 'Asan e-Viza',
    badgeType: 'evisa',
  },
  {
    id: 'Europe',
    name: 'Avropa Şengen',
    cities: 'İtaliya, Fransa, Çexiya, Almaniya',
    flag: 'EU',
    image: 'https://images.unsplash.com/photo-1499856871958-5b9627545d1a?auto=format&fit=crop&w=600&q=80',
    visaBadge: 'Tam Viza Dəstəyi',
    badgeType: 'support',
  },
  {
    id: 'Egypt',
    name: 'Misir',
    cities: 'Şarm əl-Şeyx, Qahirə, Hurgada',
    flag: 'EG',
    image: 'https://images.unsplash.com/photo-1539650116574-8efeb43e2750?auto=format&fit=crop&w=600&q=80',
    visaBadge: 'Sinay Vizasız',
    badgeType: 'free',
  },
];

const COUNTRY_SYNONYM_MAP: Record<string, string[]> = {
  turkey: ['türkiyə', 'turkey', 'turkiye', 'antalya', 'istanbul', 'kapadokya', 'trabzon', 'bodrum', 'izmir'],
  georgia: ['gürcüstan', 'georgia', 'gurcustan', 'tbilisi', 'batumi', 'kazbegi'],
  uae: ['bəə', 'uae', 'dubay', 'dubai', 'abu dabi', 'sharjah'],
  europe: ['avropa', 'europe', 'i̇taliya', 'italy', 'fransa', 'france', 'çexiya', 'czech', 'roma', 'paris', 'praqa'],
  egypt: ['misir', 'egypt', 'şarm', 'sharm', 'qahirə', 'cairo', 'hurgada'],
};

export const CountryDestinationCards: React.FC<CountryDestinationCardsProps> = ({
  selectedCountry,
  onSelectCountry,
  allTours = [],
}) => {
  const getCountryTourCount = (countryId: string): number => {
    const synonyms = COUNTRY_SYNONYM_MAP[countryId.toLowerCase()] || [countryId.toLowerCase()];
    return allTours.filter((t) => {
      const textToMatch = `${t.title || ''} ${t.region || ''} ${t.destinationCountry || ''} ${t.hotelName || ''}`.toLowerCase();
      return synonyms.some((syn) => textToMatch.includes(syn));
    }).length;
  };

  const totalToursCount = allTours.length;

  return (
    <div className="web-country-cards-wrapper">
      <div className="web-country-cards-header">
        <div>
          <h3 className="web-section-heading">
            <Compass size={20} className="inline mr-2 text-cyan" />
            Populyar Xarici İstiqamətlər
          </h3>
          <p className="web-section-subheading">
            Ən çox seçilən ölkə və kurortlar üzrə paketlər
          </p>
        </div>

        <button
          type="button"
          className={`web-country-all-btn ${!selectedCountry ? 'active' : ''}`}
          onClick={() => onSelectCountry('')}
        >
          <Globe size={15} />
          <span>Bütün Ölkələr ({totalToursCount})</span>
        </button>
      </div>

      <div className="web-country-cards-grid">
        {COUNTRIES.map((c) => {
          const count = getCountryTourCount(c.id);
          const isSelected = selectedCountry.toLowerCase() === c.id.toLowerCase();

          return (
            <Card
              key={c.id}
              variant="default"
              hoverable
              className={`web-country-card ${isSelected ? 'active' : ''}`}
              onClick={() => onSelectCountry(isSelected ? '' : c.id)}
            >
              <div className="web-country-card-img-box">
                <img src={c.image} alt={c.name} loading="lazy" />
                <div className="web-country-card-overlay" />
                
                {/* Bayraq */}
                <span className="web-country-flag" title={c.name}>
                  {c.flag}
                </span>

                {/* Viza Statusu Nişanı */}
                <span className={`web-country-visa-tag badge-${c.badgeType}`}>
                  {c.visaBadge}
                </span>

                {/* Seçilibsə Aktiv İndikator */}
                {isSelected && (
                  <div className="web-country-selected-mark">
                    <Check size={14} />
                    <span>Seçildi</span>
                  </div>
                )}
              </div>

              <div className="web-country-card-info">
                <div className="web-country-card-top-row">
                  <h4 className="web-country-name">{c.name}</h4>
                  <span className="web-country-tour-count">
                    {count > 0 ? (
                      <span className="count-available">{count} aktiv tur</span>
                    ) : (
                      <span className="count-soon">Qaynar təklif</span>
                    )}
                  </span>
                </div>
                <span className="web-country-cities">{c.cities}</span>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
