'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Modal, Button, Badge } from '@toursales/ui';
import { CampaignOffer } from '../../api/campaignApi';
import './PromoCodeModal.css';

interface PromoCodeModalProps {
  offer: CampaignOffer | null;
  isOpen: boolean;
  onClose: () => void;
}

export const PromoCodeModal: React.FC<PromoCodeModalProps> = ({
  offer,
  isOpen,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!offer) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(offer.promoCode);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const discountLabel =
    offer.discountType === 'FIXED' || !offer.discountPercentage
      ? `${offer.discountValue || 20} AZN Xüsusi Endirim`
      : `${offer.discountPercentage}% Xüsusi Endirim`;

  const getCategoryLabel = () => {
    if (offer.targetCategory === 'DOMESTIC') return 'Daxili turlar (Qarabağ və bölgələr)';
    if (offer.targetCategory === 'FOREIGN') return 'Xarici turlar (Türkiyə və BƏƏ)';
    // if (offer.targetCategory === 'HOTEL') return 'Otellər və kurortlar';
    return 'Bütün tur rezervasiyaları';
  };

  const safeTerms = Array.isArray(offer.terms) ? offer.terms : [];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Kampaniya Təfərrüatları və Qaydaları"
      size="md"
    >
      <div className="web-promo-modal-body">
        <div className="web-promo-modal-header">
          <Badge variant="warning" pill>
            {discountLabel}
          </Badge>
          <h3>{offer.title}</h3>
          <p>{offer.subtitle}</p>
        </div>

        <div className="web-promo-code-card">
          <div className="web-code-label">Promo kod:</div>
          <div className="web-code-copy-row">
            <span className="web-modal-code">{offer.promoCode}</span>
            <Button
              variant="primary"
              size="sm"
              onClick={handleCopy}
              className="web-modal-copy-btn"
            >
              <span>{copied ? 'Kopyalandı' : 'Kodu kopyala'}</span>
            </Button>
          </div>
        </div>

        <div className="web-promo-terms-box">
          <h4>İstifadə qaydaları və şərtlər:</h4>
          <ul className="web-promo-terms-list">
            {safeTerms.map((term, i) => (
              <li key={i} className="web-promo-term-item">
                <span className="web-term-bullet">-</span>
                <span>{term}</span>
              </li>
            ))}
            <li className="web-promo-term-item">
              <span className="web-term-bullet">-</span>
              <span>Tətbiq sahəsi: {getCategoryLabel()}</span>
            </li>
            {offer.minOrderAmount && (
              <li className="web-promo-term-item">
                <span className="web-term-bullet">-</span>
                <span>Minimum sifariş məbləği: {offer.minOrderAmount} AZN</span>
              </li>
            )}
            <li className="web-promo-term-item">
              <span className="web-term-bullet">-</span>
              <span>
                Keçərlilik müddəti:{' '}
                {new Date(offer.startDate).toLocaleDateString('az-AZ')} —{' '}
                {new Date(offer.endDate).toLocaleDateString('az-AZ')}
              </span>
            </li>
          </ul>
        </div>
      </div>
    </Modal>
  );
};
