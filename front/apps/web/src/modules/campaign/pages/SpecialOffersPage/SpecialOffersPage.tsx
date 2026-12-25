'use client';

import React, { useEffect, useState } from 'react';
import { Spinner } from '@toursales/ui';
import { campaignApi, CampaignOffer } from '../../api/campaignApi';
import { CampaignBanner } from '../../components/CampaignBanner/CampaignBanner';
import { PromoCodeModal } from '../../components/PromoCodeModal/PromoCodeModal';
import { CampaignHeroBanner } from '../../components/CampaignHeroBanner/CampaignHeroBanner';
import { CampaignCategoryTabs, CampaignCategoryTab } from '../../components/CampaignCategoryTabs/CampaignCategoryTabs';
import { CampaignResultsBar } from '../../components/CampaignResultsBar/CampaignResultsBar';
import { CampaignEmptyState } from '../../components/CampaignEmptyState/CampaignEmptyState';
import './SpecialOffersPage.css';

export const SpecialOffersPage: React.FC = () => {
  const [offers, setOffers] = useState<CampaignOffer[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<CampaignCategoryTab>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<string>('latest');
  const [selectedOffer, setSelectedOffer] = useState<CampaignOffer | null>(null);

  useEffect(() => {
    const fetchOffers = async () => {
      try {
        setLoading(true);
        const res = await campaignApi.getSpecialOffers();
        setOffers(res.data || []);
      } catch (err) {
        console.error('Kampaniyalar yüklənərkən xəta:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchOffers();
  }, []);

  const filteredOffers = offers.filter((offer) => {
    if (activeTab !== 'ALL' && offer.targetCategory !== activeTab && offer.targetCategory !== 'ALL') {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const matchCode = offer.promoCode?.toLowerCase().includes(q);
      const matchTitle = offer.title?.toLowerCase().includes(q);
      const matchSub = offer.subtitle?.toLowerCase().includes(q);
      if (!matchCode && !matchTitle && !matchSub) return false;
    }
    return true;
  });

  const sortedOffers = [...filteredOffers].sort((a, b) => {
    if (sortBy === 'discount_high') {
      const aVal = a.discountPercentage || a.discountValue || 0;
      const bVal = b.discountPercentage || b.discountValue || 0;
      return bVal - aVal;
    }
    if (sortBy === 'ending_soon') {
      return new Date(a.endDate).getTime() - new Date(b.endDate).getTime();
    }
    return new Date(b.startDate || 0).getTime() - new Date(a.startDate || 0).getTime();
  });

  return (
    <div className="web-offers-page">
      {/* Hero Banner & Search Console (Simple & Icon-free) */}
      <CampaignHeroBanner
        searchQuery={searchQuery}
        onSearchChange={(q) => setSearchQuery(q)}
        onResetSearch={() => setSearchQuery('')}
        onQuickCodeSelect={(code) => setSearchQuery(code)}
        totalActiveCount={offers.length}
        quickCodes={offers.map((o) => o.promoCode).filter(Boolean).slice(0, 5)}
      />

      <div className="web-offers-container">
        {/* Category Tabs with Dynamic Counters */}
        <CampaignCategoryTabs
          activeTab={activeTab}
          onTabChange={(tab) => setActiveTab(tab)}
          offers={offers}
        />

        {/* Results Bar & Sorting */}
        <CampaignResultsBar
          totalResults={sortedOffers.length}
          activeCategory={activeTab}
          searchQuery={searchQuery}
          sortBy={sortBy}
          onSortChange={(sort) => setSortBy(sort)}
          onResetAll={() => {
            setActiveTab('ALL');
            setSearchQuery('');
            setSortBy('latest');
          }}
        />

        {loading ? (
          <div className="web-offers-loading">
            <Spinner size="lg" />
            <p>Aktiv kampaniyalar yüklənir...</p>
          </div>
        ) : sortedOffers.length === 0 ? (
          <CampaignEmptyState
            searchQuery={searchQuery}
            activeCategory={activeTab}
            onReset={() => {
              setActiveTab('ALL');
              setSearchQuery('');
            }}
          />
        ) : (
          <div className="web-offers-grid">
            {sortedOffers.map((offer) => (
              <CampaignBanner
                key={offer.id}
                offer={offer}
                onOpenDetails={() => setSelectedOffer(offer)}
              />
            ))}
          </div>
        )}
      </div>

      <PromoCodeModal
        isOpen={!!selectedOffer}
        offer={selectedOffer}
        onClose={() => setSelectedOffer(null)}
      />
    </div>
  );
};
