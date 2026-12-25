'use client';

import React from 'react';
import { CampaignOffer } from '../../api/campaignApi';
import './CampaignCategoryTabs.css';

export type CampaignCategoryTab = 'ALL' | 'DOMESTIC' | 'FOREIGN' | 'HOTEL';

interface CampaignCategoryTabsProps {
  activeTab: CampaignCategoryTab;
  onTabChange: (tab: CampaignCategoryTab) => void;
  offers: CampaignOffer[];
}

const TABS: { id: CampaignCategoryTab; label: string }[] = [
  { id: 'ALL', label: 'Bütün Kampaniyalar' },
  { id: 'DOMESTIC', label: 'Daxili Turlar (Qarabağ və Bölgələr)' },
  { id: 'FOREIGN', label: 'Xarici Turlar (Türkiyə və BƏƏ)' },
  // { id: 'HOTEL', label: 'Otellər və Kurortlar' },
];

export const CampaignCategoryTabs: React.FC<CampaignCategoryTabsProps> = ({
  activeTab,
  onTabChange,
  offers,
}) => {
  const getTabCount = (tabId: CampaignCategoryTab) => {
    if (tabId === 'ALL') return offers.length;
    return offers.filter(
      (o) => o.targetCategory === tabId || o.targetCategory === 'ALL'
    ).length;
  };

  return (
    <div className="web-campaign-tabs-wrapper">
      <div className="web-campaign-tabs-list">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = getTabCount(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`web-campaign-tab-btn ${isActive ? 'is-active' : ''}`}
            >
              <span>{tab.label}</span>
              <span className="web-campaign-tab-count">({count})</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
