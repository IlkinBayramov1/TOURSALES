'use client';

import React, { useState } from 'react';
import { Link } from '@/shared/navigation';
import {
  Phone,
  Mail,
  MapPin,
  Clock,
  MessageCircle,
  Send,
  Loader2,
  CheckCircle2,
  LifeBuoy,
  ExternalLink
} from 'lucide-react';
import { SUPPORT_CONTACTS } from '@/shared/constants/contacts';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import { cmsApi } from '../../api/cmsApi';
import './ContactPage.css';

export const ContactPage: React.FC = () => {
  const { success, error: showError } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Ümumi Məlumat və Suallar');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;

    setSubmitting(true);
    try {
      await cmsApi.submitContact({
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        subject,
        message: message.trim(),
      });
      setSubmitted(true);
      success('Müraciətiniz qeydə alındı! Menecerlərimiz tezliklə sizinlə əlaqə saxlayacaq.');
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
    } catch (err: unknown) {
      showError(
        parseApiError(err, 'Müraciət göndərilərkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="web-contact-page">
      {/* Header */}
      <div className="web-contact-header">
        <div className="web-contact-badge">
          <MessageCircle size={16} />
          <span>7/24 ƏLAQƏ VƏ DƏSTƏK</span>
        </div>
        <h1>Bizimlə Əlaqə Saxlayın</h1>
        <p>
          Səyahətinizlə bağlı hər hansı sualınız, tərəfdaşlıq təklifiniz və ya köməyə ehtiyacınız varsa, komandamız operativ cavab verməyə hazırdır.
        </p>
      </div>

      <div className="web-contact-layout-grid">
        {/* Left: Contact Info & Cards */}
        <div className="web-contact-info-col">
          <div className="web-contact-cards-stack">
            {/* Phone */}
            <div className="web-contact-card">
              <div className="web-contact-icon-box blue">
                <Phone size={22} />
              </div>
              <div className="web-contact-card-content">
                <h4>Qaynar Xətt və Məlumat</h4>
                <p>Həftənin 7 günü operativ dəstək</p>
                <a href={`tel:${SUPPORT_CONTACTS.phoneRaw}`} className="web-contact-link">
                  {SUPPORT_CONTACTS.phoneDisplay}
                </a>
              </div>
            </div>

            {/* WhatsApp */}
            <div className="web-contact-card">
              <div className="web-contact-icon-box green">
                <MessageCircle size={22} />
              </div>
              <div className="web-contact-card-content">
                <h4>Canlı WhatsApp Əlaqəsi</h4>
                <p>Təcili suallar və sənəd göndərişi üçün</p>
                <a
                  href={SUPPORT_CONTACTS.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="web-contact-link wa"
                >
                  WhatsApp-da Yazın
                  <ExternalLink size={14} />
                </a>
              </div>
            </div>

            {/* Email */}
            <div className="web-contact-card">
              <div className="web-contact-icon-box purple">
                <Mail size={22} />
              </div>
              <div className="web-contact-card-content">
                <h4>Rəsmi E-poçt</h4>
                <p>Rəsmi sorğular və korporativ əməkdaşlıq</p>
                <a href={`mailto:${SUPPORT_CONTACTS.email}`} className="web-contact-link">
                  {SUPPORT_CONTACTS.email}
                </a>
              </div>
            </div>

            {/* Address */}
            <div className="web-contact-card">
              <div className="web-contact-icon-box amber">
                <MapPin size={22} />
              </div>
              <div className="web-contact-card-content">
                <h4>Mərkəzi Ofis</h4>
                <p>{SUPPORT_CONTACTS.address}</p>
                <div className="web-contact-hours">
                  <Clock size={14} />
                  <span>İş saatları: Hər gün 09:00 – 21:00</span>
                </div>
              </div>
            </div>
          </div>

          {/* Direct Ticket Help Box */}
          <div className="web-contact-ticket-banner">
            <LifeBuoy size={24} color="#2563eb" />
            <div>
              <strong>Aktiv sifarişinizlə bağlı problem var?</strong>
              <p>Müştəri kabinetinizdən rəsmi dəstək bileti aça və statusunu izləyə bilərsiniz.</p>
              <Link to="/account/tickets" className="web-ticket-banner-link">
                <span>Dəstək Biletlərinə Keç</span>
                <ExternalLink size={13} />
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Interactive Contact Form */}
        <div className="web-contact-form-col">
          <div className="web-contact-form-card">
            <h3>Bizə Mesaj Göndərin</h3>
            <p>Formu doldurun, mütəxəssislərimiz ən qısa zamanda sizinlə əlaqə saxlasın.</p>

            {submitted && (
              <div className="web-contact-success-box">
                <CheckCircle2 size={20} color="#16a34a" />
                <span>Müraciətiniz qeydə alındı! Ən qısa zamanda cavablandırılacaq.</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="web-contact-form">
              <div className="web-form-group">
                <label>Ad və Soyadınız *</label>
                <input
                  type="text"
                  required
                  placeholder="Məs: Əli Əliyev"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <div className="web-form-row">
                <div className="web-form-group">
                  <label>E-poçt Ünvanı *</label>
                  <input
                    type="email"
                    required
                    placeholder="ali@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                  />
                </div>
                <div className="web-form-group">
                  <label>Əlaqə Nömrəsi</label>
                  <input
                    type="tel"
                    placeholder="+994 50 000 00 00"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={submitting}
                  />
                </div>
              </div>

              <div className="web-form-group">
                <label>Mövzu *</label>
                <select
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  disabled={submitting}
                >
                  <option value="Ümumi Məlumat və Suallar">Ümumi Məlumat və Suallar</option>
                  <option value="Tur Rezervasiyası və Oturacaq">Tur Rezervasiyası və Oturacaq</option>
                  <option value="B2B Agentlik Tərəfdaşlığı">B2B Agentlik Tərəfdaşlığı</option>
                  <option value="Fərdi Qrup / Korporativ Səfər">Fərdi Qrup / Korporativ Səfər</option>
                  <option value="Təklif və Şikayət">Təklif və Şikayət</option>
                </select>
              </div>

              <div className="web-form-group">
                <label>Mesajınız *</label>
                <textarea
                  rows={5}
                  required
                  placeholder="Sualınızı və ya tələbinizi ətraflı qeyd edin..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  disabled={submitting}
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !name.trim() || !message.trim()}
                className="web-contact-submit-btn"
              >
                {submitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>Göndərilir...</span>
                  </>
                ) : (
                  <>
                    <Send size={18} />
                    <span>Mesajı Göndər</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
