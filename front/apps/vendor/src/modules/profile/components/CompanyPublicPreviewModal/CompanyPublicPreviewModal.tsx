import React, { useState } from 'react';
import {
  Eye,
  Check,
  Link2,
  X,
  Star,
  MapPin,
  Building2,
  FileText,
  Phone,
  AlertCircle,
  Mail,
  Clock,
  Globe,
  Share2
} from 'lucide-react';
import { resolveMediaUrl } from '@toursales/ui';
import { Company, CompanySocialLinks } from '@toursales/types';
import './CompanyPublicPreviewModal.css';

interface CompanyPublicPreviewModalProps {
  company: Company;
  isOpen: boolean;
  onClose: () => void;
}

export const CompanyPublicPreviewModal: React.FC<CompanyPublicPreviewModalProps> = ({
  company,
  isOpen,
  onClose
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  let social: CompanySocialLinks = {};
  if (typeof company.socialLinks === 'string') {
    try {
      social = JSON.parse(company.socialLinks);
    } catch {
      social = {};
    }
  } else if (company.socialLinks) {
    social = company.socialLinks;
  }

  const defaultCover = resolveMediaUrl(
    company.coverUrl,
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=1200&auto=format&fit=crop&q=80'
  );
  const defaultLogo = resolveMediaUrl(
    company.logoUrl,
    'https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=300&auto=format&fit=crop&q=80'
  );

  const handleCopyLink = () => {
    const webBaseUrl = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';
    const url = `${webBaseUrl}/agencies/${company.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  };

  return (
    <div className="preview-modal-overlay" onClick={onClose}>
      <div className="preview-modal-container" onClick={(e) => e.stopPropagation()}>
        {/* Modal Top Bar */}
        <div className="preview-modal-topbar">
          <div className="preview-badge-group">
            <span className="live-preview-tag" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Eye size={14} strokeWidth={1.75} />
              Müştəri Gözü ilə Canlı Baxış
            </span>
            <span className="preview-mode-tag">İctimai Profil Vitrini</span>
          </div>
          <div className="preview-actions-group">
            <button
              type="button"
              className="copy-public-link-btn"
              onClick={handleCopyLink}
              title="Müştərilərlə paylaşmaq üçün ictimai linki kopyala"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {copied ? <Check size={14} strokeWidth={1.75} /> : <Link2 size={14} strokeWidth={1.75} />}
              <span>{copied ? 'Link Kopyalandı' : 'Linki Kopyala'}</span>
            </button>
            <button
              type="button"
              className="preview-close-btn"
              onClick={onClose}
              aria-label="Bağla"
            >
              <X size={16} strokeWidth={1.75} />
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="preview-modal-scroll">
          {/* Public Agency Hero Header */}
          <div
            className="public-preview-hero"
            style={{ backgroundImage: `url(${defaultCover})` }}
          >
            <div className="public-hero-overlay" />
            <div className="public-hero-content">
              <img src={defaultLogo} alt={company.name} className="public-agency-logo" />
              <div className="public-agency-info">
                <div className="public-agency-title-row">
                  <h2 className="public-agency-name">{company.name}</h2>
                  <span className="public-verified-pill">
                    Lisenziyalı Turoperator
                  </span>
                </div>
                <p className="public-agency-legal">{company.legalName || 'Rəsmi Turizm və Səyahət Agentliyi'}</p>
                <div className="public-meta-chips">
                  <span className="meta-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Star size={13} strokeWidth={1.75} />
                    {company.rating ? `${Number(company.rating).toFixed(1)} / 5.0` : 'Yeni Tərəfdaş'}
                  </span>
                  <span className="meta-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={13} strokeWidth={1.75} />
                    {company.city || 'Bakı, Azərbaycan'}
                  </span>
                  {social.dtaRegistry && (
                    <span className="meta-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Building2 size={13} strokeWidth={1.75} />
                      {social.dtaRegistry}
                    </span>
                  )}
                  <span className="meta-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <FileText size={13} strokeWidth={1.75} />
                    VÖEN: {company.voen || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Main Grid: Info + Contact */}
          <div className="public-preview-grid">
            {/* Left Column: Bio */}
            <div className="public-left-col">
              <div className="public-card">
                <h3 className="public-card-title">Agentlik Haqqında</h3>
                <p className="public-bio-text">
                  {company.description ||
                    'Azərbaycanın dilbər guşələrinə yüksək komfortlu və peşəkar turlar təşkil edən rəsmi turizm şirkəti.'}
                </p>
              </div>
            </div>

            {/* Right Column: Contact, Working Hours & Socials */}
            <div className="public-right-col">
              <div className="public-card">
                <h3 className="public-card-title">Əlaqə & Qəbul Saatları</h3>
                
                <div className="contact-list">
                  <div className="contact-entry">
                    <span className="entry-icon"><Phone size={15} strokeWidth={1.75} /></span>
                    <div>
                      <span className="entry-label">Əsas Telefon</span>
                      <strong className="entry-val">{company.phone || company.phoneNumber || '—'}</strong>
                    </div>
                  </div>

                  {social.hotline && (
                    <div className="contact-entry">
                      <span className="entry-icon"><AlertCircle size={15} strokeWidth={1.75} /></span>
                      <div>
                        <span className="entry-label">24/7 Qaynar Xətt</span>
                        <strong className="entry-val hotline-highlight">{social.hotline}</strong>
                      </div>
                    </div>
                  )}

                  <div className="contact-entry">
                    <span className="entry-icon"><Mail size={15} strokeWidth={1.75} /></span>
                    <div>
                      <span className="entry-label">Rəsmi E-poçt</span>
                      <span className="entry-val">{company.email || '—'}</span>
                    </div>
                  </div>

                  <div className="contact-entry">
                    <span className="entry-icon"><Building2 size={15} strokeWidth={1.75} /></span>
                    <div>
                      <span className="entry-label">Ofis Ünvanı</span>
                      <span className="entry-val">{company.address || '—'}</span>
                    </div>
                  </div>

                  <div className="contact-entry">
                    <span className="entry-icon"><Clock size={15} strokeWidth={1.75} /></span>
                    <div>
                      <span className="entry-label">İş Rejimi</span>
                      <span className="entry-val">{company.workingHours || '09:00 - 19:00'}</span>
                    </div>
                  </div>

                  {company.website && (
                    <div className="contact-entry">
                      <span className="entry-icon"><Globe size={15} strokeWidth={1.75} /></span>
                      <div>
                        <span className="entry-label">Vebsayt</span>
                        <a href={company.website} target="_blank" rel="noreferrer" className="entry-link">
                          {company.website.replace(/^https?:\/\//, '')}
                        </a>
                      </div>
                    </div>
                  )}
                </div>

                {/* Social Networks Row */}
                <div className="public-socials-section">
                  <span className="socials-label">Sosial Şəbəkələr:</span>
                  <div className="socials-btns-row">
                    {social.instagram && (
                      <a href={social.instagram} target="_blank" rel="noreferrer" className="social-pill-btn ig">
                        <Share2 size={13} strokeWidth={1.75} /> Instagram
                      </a>
                    )}
                    {social.whatsapp && (
                      <a href={`https://wa.me/${social.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="social-pill-btn wa">
                        <Phone size={13} strokeWidth={1.75} /> WhatsApp
                      </a>
                    )}
                    {social.facebook && (
                      <a href={social.facebook} target="_blank" rel="noreferrer" className="social-pill-btn fb">
                        <Globe size={13} strokeWidth={1.75} /> Facebook
                      </a>
                    )}
                    {social.telegram && (
                      <a href={social.telegram} target="_blank" rel="noreferrer" className="social-pill-btn tg">
                        <Share2 size={13} strokeWidth={1.75} /> Telegram
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default CompanyPublicPreviewModal;
