'use client';

import React, { useEffect, useState } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { Spinner, Card } from '@toursales/ui';
import { cmsApi, FAQItem } from '../../api/cmsApi';
import { FAQAccordion } from '../../components/FAQAccordion/FAQAccordion';
import { SUPPORT_CONTACTS } from '@/shared/constants/contacts';
import './FAQPage.css';

export const FAQPage: React.FC = () => {
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  useEffect(() => {
    const fetchFaqs = async () => {
      try {
        setLoading(true);
        const res = await cmsApi.getFaqs();
        setFaqs(res.data || []);
      } catch {
        setFaqs([]);
      } finally {
        setLoading(false);
      }
    };

    fetchFaqs();
  }, []);

  const categories = [
    'ALL',
    ...Array.from(
      new Set(
        faqs
          .map((item) => (item.category || '').trim() || 'Ümumi')
          .filter(Boolean)
      )
    ),
  ];

  const filteredFaqs =
    selectedCategory === 'ALL'
      ? faqs
      : faqs.filter(
          (item) => ((item.category || '').trim() || 'Ümumi') === selectedCategory
        );

  return (
    <div className="web-faq-page">
      <div className="web-faq-hero">
        <div className="web-faq-hero-badge">MÜŞTƏRİ DƏSTƏK MƏRKƏZİ</div>
        <h1>Tez-tez Verilən Suallar</h1>
        <p>
          Səyahətiniz, rezervasiya qaydaları və ödənişlə bağlı ən çox soruşulan sualların cavabları.
        </p>
      </div>

      <div className="web-faq-container">
        <div className="web-faq-category-row">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`web-faq-category-btn ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat === 'ALL' ? 'Bütün Suallar' : cat}
            </button>
          ))}
        </div>

        <div className="web-faq-accordion-wrapper">
          {loading ? (
            <div className="web-faq-loading">
              <Spinner size="lg" />
              <p>Məlumatlar hazırlanır...</p>
            </div>
          ) : (
            <FAQAccordion items={filteredFaqs} />
          )}
        </div>

        <Card variant="default" className="web-faq-support-card">
          <div className="web-support-icon">
            <MessageCircle size={28} strokeWidth={1.75} />
          </div>
          <div className="web-support-content">
            <h3>Sualınıza cavab tapmadınız?</h3>
            <p>
              Müştəri xidmətləri komandamız həftənin 7 günü 09:00 - 21:00 arası sizə kömək etməyə hazırdır.
            </p>
          </div>
          <div className="web-support-actions">
            <a
              href={SUPPORT_CONTACTS.whatsappUrlWithText('Salam, TOURSALES platforması ilə bağlı sualım var.')}
              target="_blank"
              rel="noopener noreferrer"
              className="web-faq-wa-btn"
            >
              <Phone size={16} strokeWidth={1.75} />
              <span>WhatsApp Dəstək ({SUPPORT_CONTACTS.phoneDisplay})</span>
            </a>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default FAQPage;
