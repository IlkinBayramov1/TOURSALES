'use client';

import React from 'react';
// import { Link } from '@/shared/navigation';
import { Button } from '@toursales/ui';
import './CampaignEmptyState.css';

interface CampaignEmptyStateProps {
  searchQuery?: string;
  activeCategory?: string;
  onReset: () => void;
}

export const CampaignEmptyState: React.FC<CampaignEmptyStateProps> = ({
  searchQuery,
  activeCategory,
  onReset,
}) => {
  const hasActiveFilter = Boolean(
    (activeCategory && activeCategory !== 'ALL') || (searchQuery && searchQuery.trim())
  );

  return (
    <div className="web-campaign-empty-container">
      <div className="web-campaign-empty-badge">Məlumat</div>
      <h3 className="web-campaign-empty-title">
        Axtarışınıza uyğun aktiv kampaniya tapılmadı
      </h3>
      <p className="web-campaign-empty-desc">
        {hasActiveFilter
          ? 'Tətbiq edilmiş süzgəc və ya axtarış sorğusuna uyğun heç bir kampaniya mövcud deyil. Filtrləri sıfırlayaraq bütün aktiv təkliflərlə tanış ola bilərsiniz.'
          : 'Hazırda bu kateqoriyada aktiv kampaniya yoxdur. Tezliklə yeni endirim kampaniyaları elan ediləcək.'}
      </p>

      <div className="web-campaign-empty-actions">
        {hasActiveFilter && (
          <Button variant="primary" size="md" onClick={onReset}>
            Filtrləri sıfırla
          </Button>
        )}
        {/* <Link to="/custom-tour" className="web-campaign-empty-link">
          <Button variant={hasActiveFilter ? 'outline' : 'primary'} size="md">
            Fərdi tur sifarişi et
          </Button>
        </Link> */}
      </div>
    </div>
  );
};
