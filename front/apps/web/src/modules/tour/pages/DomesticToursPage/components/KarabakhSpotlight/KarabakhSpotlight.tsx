'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import { Tour } from '@toursales/types';
import { TourCard } from '@/modules/tour/components/TourCard/TourCard';
import { ShieldCheck, Award, MapPin, Compass, ArrowRight, Sparkles } from 'lucide-react';
import './KarabakhSpotlight.css';

interface KarabakhSpotlightProps {
  tours: Tour[];
  onSelectRegion?: (region: string) => void;
}

export const KarabakhSpotlight: React.FC<KarabakhSpotlightProps> = ({ 
  tours,
  onSelectRegion 
}) => {
  const KARABAKH_TERMS = [
    'şuşa', 'shusha', 'susa', 'xankəndi', 'khankendi', 'laçın', 'lachin',
    'ağdam', 'aghdam', 'kəlbəcər', 'kalbajar', 'füzuli', 'fuzuli',
    'zəngilan', 'zangilan', 'cəbrayıl', 'jabrayil', 'qubadlı', 'gubadly',
    'xocavənd', 'khojavend', 'xocalı', 'khojaly', 'qarabağ', 'karabakh'
  ];

  const karabakhTours = tours.filter((t) => {
    if (t.isKarabakh) return true;
    const rNames = (t.regions || []).map((r) => r.toLowerCase());
    const regStr = (t.region || '').toLowerCase();
    const titleStr = (t.title || '').toLowerCase();
    const descStr = (t.description || '').toLowerCase();

    return KARABAKH_TERMS.some(
      (k) =>
        rNames.some((rn) => rn.includes(k)) ||
        regStr.includes(k) ||
        titleStr.includes(k) ||
        descStr.includes(k)
    );
  });

  return (
    <section className="web-karabakh-spotlight">
      <div className="web-karabakh-spotlight-header">
        <div className="web-karabakh-header-left">
          <div className="web-karabakh-icon-badge">
            <Award size={22} />
          </div>
          <div>
            <div className="web-karabakh-tagline">
              <Sparkles size={13} />
              <span>Milli İrs & Qürur Marşrutları</span>
            </div>
            <h2 className="web-karabakh-section-title">Qarabağ Tarixi & Zəfər Marşrutları</h2>
            <p className="web-karabakh-section-desc">
              Şuşa, Xankəndi, Ağdam və Laçına rəsmi portaldan qeydiyyat və icazə dəstəyi ilə təşkil olunan turlar.
            </p>
          </div>
        </div>

        <div className="web-karabakh-permit-note">
          <ShieldCheck size={18} />
          <span>Rəsmi Giriş İcazəsi Dəstəyi Daxildir</span>
        </div>
      </div>

      {karabakhTours.length > 0 ? (
        <div className="web-karabakh-grid">
          {karabakhTours.slice(0, 3).map((tour) => (
            <TourCard key={tour.id} tour={tour} />
          ))}
        </div>
      ) : (
        /* Əgər aktiv filtr üzrə Şuşa turu tapılmayıbsa, VIP İlkin Sifariş və Zəfər Kartı */
        <div className="web-karabakh-pre-reg-banner">
          <div className="web-karabakh-pre-reg-content">
            <div className="web-karabakh-pre-badge">
              <Compass size={14} />
              <span>Növbəti Şuşa Zəfər Qrupuna Qoşulun</span>
            </div>
            <h3 className="web-karabakh-pre-title">
              Şuşa, Xankəndi & Cıdır Düzü Ekspedisiyası
            </h3>
            <p className="web-karabakh-pre-desc">
              Qarabağın azad edilmiş şəhərlərinə fərdi ailəvi və ya korporativ qrup səfərləri üçün 
              portal qeydiyyatı, sertifikatlı bələdçilər və komfortlu nəqliyyat sifarişi göndərin.
            </p>

            <div className="web-karabakh-highlights">
              <div className="web-karabakh-highlight-item">
                <MapPin size={14} />
                <span>Cıdır Düzü & Şuşa Qalası</span>
              </div>
              <div className="web-karabakh-highlight-item">
                <MapPin size={14} />
                <span>Yuxarı Gövhər Ağa Məscidi</span>
              </div>
              <div className="web-karabakh-highlight-item">
                <MapPin size={14} />
                <span>Xankəndi Mərkəzi & İsa Bulağı</span>
              </div>
            </div>

            <div className="web-karabakh-actions">
              <Link to="/custom-tour" className="web-karabakh-primary-action">
                <span>Fərdi / Qrup Qarabağ Turu Sifariş Edin</span>
                <ArrowRight size={15} />
              </Link>
              {onSelectRegion && (
                <button
                  type="button"
                  onClick={() => onSelectRegion('Shusha')}
                  className="web-karabakh-secondary-action"
                >
                  Bütün Qarabağ Turlarını Süzgəclə
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
