'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import { MapPin, Phone, Mail, ShieldCheck, MessageCircle, Globe, Share2 } from 'lucide-react';
import { SUPPORT_CONTACTS } from '@/shared/constants/contacts';
import './Footer.css';

const VENDOR_PORTAL_URL = process.env.NEXT_PUBLIC_VENDOR_URL || '/vendor/';

export const Footer: React.FC = () => {
  return (
    <footer className="web-footer">
      <div className="web-footer-container">
        <div className="web-footer-grid">
          
          {/* Col 1: Brand & Trust */}
          <div className="web-footer-col">
            <div className="web-footer-logo">
              <MapPin size={24} className="web-footer-pin" /> TOUR<span>SALES</span>
            </div>
            <p className="web-footer-desc">
              Azərbaycanın və dünyanın ən etibarlı turizm platforması. Biz sadəcə bilet satmırıq, unudulmaz xatirələr yaradırıq.
            </p>
            <div className="web-trust-badge">
              <ShieldCheck size={18} className="web-text-success" />
              <span>Dövlət Lisenziyalı Tərəfdaşlar</span>
            </div>
          </div>

          {/* Col 2: Destinations */}
          <div className="web-footer-col">
            <h4 className="web-footer-col-title">İstiqamətlər</h4>
            <ul className="web-footer-links">
              <li><Link to="/domestic?region=Shahdag">Şahdağ və Tufandağ</Link></li>
              <li><Link to="/domestic?region=Quba">Quba və Qusar</Link></li>
              <li><Link to="/domestic?region=Ismayilli">İsmayıllı və Qəbələ</Link></li>
              <li><Link to="/foreign?country=Turkey">İstanbul və Kapadokya</Link></li>
              <li><Link to="/foreign?country=Europe">Avropa Turları</Link></li>
            </ul>
          </div>

          {/* Col 3: Ecosystem */}
          <div className="web-footer-col">
            <h4 className="web-footer-col-title">Ekosistem</h4>
            <ul className="web-footer-links">
              <li><Link to="/about">Haqqımızda və Missiya</Link></li>
              <li><Link to="/contact">Əlaqə və Dəstək Mərkəzi</Link></li>
              <li><Link to="/account/loyalty">Səyahət Xalları (Rewards)</Link></li>
              <li><Link to="/terms">Ödəniş və Qaytarma Şərtləri</Link></li>
              <li><Link to="/privacy">Məxfilik Siyasəti</Link></li>
              <li><Link to="/faq">Tez-tez Verilən Suallar</Link></li>
              <li><Link to="/blog">Səyahət Bələdçisi</Link></li>
              <li><a href={VENDOR_PORTAL_URL} target="_blank" rel="noopener noreferrer">Turizm Şirkətləri üçün (B2B)</a></li>
            </ul>
          </div>

          {/* Col 4: Central Office & Support */}
          <div className="web-footer-col">
            <h4 className="web-footer-col-title">Mərkəzi Ofis</h4>
            <ul className="web-contact-list">
              <li>
                <Phone size={16} /> 
                <a href={`tel:${SUPPORT_CONTACTS.phoneRaw}`} className="web-footer-contact-link">
                  {SUPPORT_CONTACTS.phoneDisplay}
                </a>
              </li>
              <li>
                <MessageCircle size={16} color="#22c55e" /> 
                <a 
                  href={SUPPORT_CONTACTS.whatsappUrl} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="web-footer-contact-link web-footer-wa-link"
                >
                  WhatsApp: {SUPPORT_CONTACTS.phoneDisplay}
                </a>
              </li>
              <li>
                <Mail size={16} /> 
                <a href={`mailto:${SUPPORT_CONTACTS.email}`} className="web-footer-contact-link">
                  {SUPPORT_CONTACTS.email}
                </a>
              </li>
              <li><MapPin size={16} /> <span>{SUPPORT_CONTACTS.address}</span></li>
            </ul>
          </div>

        </div>

        <div className="web-footer-bottom">
          <div className="web-footer-copyright">
            © {new Date().getFullYear()} TOURSALES Marketplace. Bütün hüquqlar qorunur.
          </div>
          <div className="web-footer-socials">
            <Link to="/contact" className="web-social-btn" aria-label="Rəsmi Portal">
              <Globe size={18} strokeWidth={1.75} />
            </Link>
            <a
              href={SUPPORT_CONTACTS.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="web-social-btn"
              aria-label="WhatsApp Dəstək"
            >
              <MessageCircle size={18} strokeWidth={1.75} />
            </a>
            <Link to="/offers" className="web-social-btn" aria-label="Kampaniyalar">
              <Share2 size={18} strokeWidth={1.75} />
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
};
