'use client';

import React from 'react';
import { ShieldCheck, FileCheck, HelpCircle, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { Card } from '@toursales/ui';
import { Link } from '@/shared/navigation';
import './VisaSupportNotice.css';

const VISA_GUIDE_ITEMS = [
  {
    flag: 'TR',
    country: 'Türkiyə',
    status: '90 Gün Vizasız',
    badgeClass: 'visa-free',
    details: 'Yeni nəsil şəxsiyyət vəsiqəsi və ya xarici pasportla maneəsiz giriş.',
  },
  {
    flag: 'GE',
    country: 'Gürcüstan',
    status: '365 Gün Vizasız',
    badgeClass: 'visa-free',
    details: '1 il müddətinə tam vizasız rejim və asan sərhəd keçidi.',
  },
  {
    flag: 'AE',
    country: 'BƏƏ (Dubay)',
    status: '3-5 Günə e-Viza',
    badgeClass: 'visa-evisa',
    details: 'Tur agentliklərimiz tərəfindən sürətli onlayn rəsmiləşdirmə və dəstək.',
  },
  {
    flag: 'EU',
    country: 'Avropa Şengen',
    status: 'Tam Viza Dəstəyi',
    badgeClass: 'visa-support',
    details: 'Səfirlik görüşü, anket, otel/bilet bron təsdiqi və səyahət sığortası.',
  },
];

export const VisaSupportNotice: React.FC = () => {
  return (
    <div className="web-visa-guide-container">
      <Card variant="glass" className="web-visa-guide-card">
        {/* Başlıq və Məlumat */}
        <div className="web-visa-header">
          <div className="web-visa-icon-badge">
            <ShieldCheck size={26} />
          </div>
          <div className="web-visa-title-box">
            <div className="web-visa-tagline">
              <FileCheck size={14} />
              <span>Rəsmi Səyahət Zəmanəti</span>
            </div>
            <h4 className="web-visa-heading">Beynəlxalq Səyahət & Viza Dəstək Mərkəzi</h4>
            <p className="web-visa-subtext">
              TOURSALES partnyor tur operatorları seçdiyiniz ölkə üzrə sənədlərin hazırlanması, otel/bilet bronlarının təsdiqi və konsulluq müraciətlərində tam dəstək göstərir.
            </p>
          </div>
        </div>

        {/* 4 Ölkə üzrə Viza Bələdçisi Kartları */}
        <div className="web-visa-grid">
          {VISA_GUIDE_ITEMS.map((item, idx) => (
            <div key={idx} className="web-visa-item-card">
              <div className="web-visa-item-header">
                <span className="web-visa-flag">{item.flag}</span>
                <span className="web-visa-country">{item.country}</span>
              </div>
              <div className={`web-visa-status-badge ${item.badgeClass}`}>
                <CheckCircle2 size={13} />
                <span>{item.status}</span>
              </div>
              <p className="web-visa-item-details">{item.details}</p>
            </div>
          ))}
        </div>

        {/* Pasport Qaydası Xatırlatması və Əlaqə */}
        <div className="web-visa-footer">
          <div className="web-visa-passport-rule">
            <AlertCircle size={16} className="text-amber-400 flex-shrink-0" />
            <span>
              <strong>Xarici Pasport Qaydası:</strong> Beynəlxalq turlara qatılmaq üçün pasportunuzun bitmə tarixinə ən azı <strong>6 ay</strong> qalmalıdır.
            </span>
          </div>

          <Link to="/contact" className="web-visa-consult-btn">
            <HelpCircle size={15} />
            <span>Viza Məsləhəti Al</span>
          </Link>
        </div>
      </Card>
    </div>
  );
};
