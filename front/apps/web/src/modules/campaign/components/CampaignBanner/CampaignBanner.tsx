'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Link } from '@/shared/navigation';
import { Button, Badge } from '@toursales/ui';
import { CampaignOffer } from '../../api/campaignApi';
import './CampaignBanner.css';

interface CampaignBannerProps {
  offer: CampaignOffer;
  onOpenDetails?: () => void;
}

export const CampaignBanner: React.FC<CampaignBannerProps> = ({
  offer,
  onOpenDetails,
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

  const handleCopyCode = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(offer.promoCode);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const getTargetUrl = (): string => {
    if (offer.targetCategory === 'DOMESTIC') return '/domestic';
    if (offer.targetCategory === 'FOREIGN') return '/foreign';
    // if (offer.targetCategory === 'HOTEL') return '/hotels';
    return '/tours';
  };

  const getTargetLabel = (): string => {
    if (offer.targetCategory === 'DOMESTIC') return 'Daxili turlara bax';
    if (offer.targetCategory === 'FOREIGN') return 'Xarici turlara bax';
    // if (offer.targetCategory === 'HOTEL') return 'Otellərə bax';
    return 'Bütün turlara bax';
  };

  const discountLabel =
    offer.discountType === 'FIXED' || !offer.discountPercentage
      ? `${offer.discountValue || 20} AZN Endirim`
      : `${offer.discountPercentage}% Endirim`;

  const formattedEndDate = offer.endDate
    ? new Date(offer.endDate).toLocaleDateString('az-AZ')
    : 'Müddətsiz';

  return (
    <div className="web-campaign-banner">
      <div
        className="web-campaign-banner-bg"
        style={{ backgroundImage: `url(${offer.imageUrl})` }}
      />
      <div className="web-campaign-banner-overlay" />

      <div className="web-campaign-banner-content">
        <div className="web-campaign-top-tags">
          <Badge variant="warning" pill>
            <span>{discountLabel}</span>
          </Badge>
          <span className="web-campaign-dates">
            Bitmə tarixi: {formattedEndDate}
          </span>
        </div>

        <h3 className="web-campaign-title">{offer.title}</h3>
        <p className="web-campaign-subtitle">{offer.subtitle}</p>

        <div className="web-campaign-action-row">
          <div
            className="web-campaign-promo-box"
            onClick={handleCopyCode}
            role="button"
            tabIndex={0}
            title="Promo kodu kopyalamaq üçün klikləyin"
          >
            <span className="web-promo-code-title">Promokod:</span>
            <span className="web-promo-text">{offer.promoCode}</span>
            <span className="web-promo-copy-label">
              {copied ? 'Kopyalandı' : 'Kopyala'}
            </span>
          </div>

          <div className="web-campaign-cta-buttons">
            <Link to={getTargetUrl()} className="web-campaign-target-btn">
              {getTargetLabel()}
            </Link>

            {onOpenDetails && (
              <Button
                variant="outline"
                size="md"
                className="web-terms-btn"
                onClick={onOpenDetails}
              >
                Qaydalar
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
