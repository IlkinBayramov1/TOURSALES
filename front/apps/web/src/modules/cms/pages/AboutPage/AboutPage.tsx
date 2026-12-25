'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import {
  ShieldCheck,
  Award,
  Sparkles,
  Bus,
  CheckCircle2,
  TrendingUp,
  ArrowRight
} from 'lucide-react';
import './AboutPage.css';

export const AboutPage: React.FC = () => {
  return (
    <div className="web-about-page">
      {/* Hero Section */}
      <section className="web-about-hero">
        <div className="web-about-hero-badge">
          <Sparkles size={16} />
          <span>RƏQƏMSAL TURİZM BAZARI</span>
        </div>
        <h1>
          Azərbaycanın Ən İnnovativ <span>Səyahət Ekosistemi</span>
        </h1>
        <p>
          TOURSALES — minlərlə səyahətçini dövlət lisenziyalı turizm agentlikləri və təcrübəli bələdçilərlə bir araya gətirən müasir platformadır.
        </p>

        <div className="web-about-hero-actions">
          <Link to="/tours" className="web-about-btn-primary">
            <span>Turları Kəşf Et</span>
            <ArrowRight size={16} />
          </Link>
          {/* <Link to="/custom-tour" className="web-about-btn-secondary">
            <span>Öz Fərdi Turunu Yarat</span>
          </Link> */}
        </div>
      </section>

      {/* Metrics Banner */}
      <section className="web-about-metrics-wrap">
        <div className="web-about-metric-card">
          <div className="web-metric-number">15,000+</div>
          <div className="web-metric-label">Xoşbəxt Səyahətçi</div>
        </div>
        <div className="web-about-metric-card">
          <div className="web-metric-number">40+</div>
          <div className="web-metric-label">Lisenziyalı Tur Şirkəti</div>
        </div>
        <div className="web-about-metric-card">
          <div className="web-metric-number">120+</div>
          <div className="web-metric-label">Daxili və Xarici Marşrut</div>
        </div>
        <div className="web-about-metric-card">
          <div className="web-metric-number">99.4%</div>
          <div className="web-metric-label">Müştəri Məmnuniyyəti</div>
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="web-about-mission-section">
        <div className="web-about-mission-text">
          <span className="web-about-sub-tag">MİSSİYAMIZ</span>
          <h2>Səyahəti Şəffaf, Rahat və Əlçatan Edirik</h2>
          <p>
            Məqsədimiz köhnəlmiş vərəq biletləri və qeyri-müəyyən yer bölgülərini tamamilə aradan qaldırmaqdır. TOURSALES ilə hər bir vətəndaş və xarici qonaq avtobusdakı oturacağını interaktiv olaraq seçir, rəsmi QR vauçerini əldə edir və ödənişini 0% taksit və ya 30% depozitlə təhlükəsiz həyata keçirir.
          </p>

          <div className="web-about-features-list">
            <div className="web-about-feat-item">
              <CheckCircle2 size={20} color="#22c55e" />
              <div>
                <strong>Dövlət Reyestri və Təhlükəsizlik:</strong> Yalnız rəsmi lisenziyaya və sərnişin sığortasına malik agentliklər platformada fəaliyyət göstərir.
              </div>
            </div>
            <div className="web-about-feat-item">
              <CheckCircle2 size={20} color="#22c55e" />
              <div>
                <strong>Canlı Oturacaq Kilidi:</strong> Avtobusda yeriniz real-vaxtda WebSocket texnologiyası ilə 10 dəqiqə sizin adınıza bloklanır.
              </div>
            </div>
            {/* <div className="web-about-feat-item">
              <CheckCircle2 size={20} color="#22c55e" />
              <div>
                <strong>B2B Tender Sistemi:</strong> Şirkətlər və ailələr fərdi tur istəklərini daxil edərək agentliklərin ən sərfəli təkliflərini yarışdırır.
              </div>
            </div> */}
          </div>
        </div>

        <div className="web-about-mission-image-card">
          <img
            src="https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=800&q=80"
            alt="Azərbaycan Təbiəti"
            className="web-about-img"
          />
          <div className="web-about-img-badge">
            <ShieldCheck size={20} color="#2563eb" />
            <div>
              <strong>100% Zəmanətli Rezervasiya</strong>
              <span>Təsdiqlənmiş bilet və operativ müştəri dəstəyi</span>
            </div>
          </div>
        </div>
      </section>

      {/* Values Grid */}
      <section className="web-about-values-section">
        <div className="web-about-section-header">
          <h2>Bizi Fərqləndirən Üstünlüklər</h2>
          <p>Niyə minlərlə istifadəçi məhz TOURSALES platformasına etibar edir?</p>
        </div>

        <div className="web-about-values-grid">
          <div className="web-about-value-card">
            <div className="web-value-icon-box blue">
              <Bus size={24} />
            </div>
            <h3>İnteraktiv Avtobus Xəritəsi</h3>
            <p>Oturacaq yerinizi əvvəlcədən dəqiqliklə seçin. Pəncərə kənarı, ön və ya arxa sıra — seçim tamamilə sizindir.</p>
          </div>

          <div className="web-about-value-card">
            <div className="web-value-icon-box purple">
              <Sparkles size={24} />
            </div>
            <h3>AI Səyahət Köməkçisi</h3>
            <p>Büdcənizi və istəklərinizi öz sözlərinizlə yazın, süni intellekt qrupunuz üçün saniyələr ərzində 3 ən uyğun paketi təklif etsin.</p>
          </div>

          <div className="web-about-value-card">
            <div className="web-value-icon-box green">
              <TrendingUp size={24} />
            </div>
            <h3>FinTech Çevikliyi</h3>
            <p>30% ilkin depozitlə bron edin və ya yerli bank kartları (Birkart, Tamkart) ilə 0% komissiyasız taksitlə ödəyin.</p>
          </div>

          <div className="web-about-value-card">
            <div className="web-value-icon-box amber">
              <Award size={24} />
            </div>
            <h3>Loyallıq və Keşbek</h3>
            <p>Hər səfərdən qazandığınız balları toplayaraq VIP status əldə edin və partnyor hədiyyə vauçerlərinə dəyişdirin.</p>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="web-about-cta-banner">
        <h2>Unudulmaz Səyahətə Bu Gün Başlayın</h2>
        <p>Qarabağdan Şahdağa, Qəbələdən İstanbula qədər yüzlərlə tur sizi gözləyir.</p>
        <Link to="/tours" className="web-about-cta-btn">
          <span>İndi Tur Seç</span>
          <ArrowRight size={18} />
        </Link>
      </section>
    </div>
  );
};
