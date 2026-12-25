'use client';

import React from 'react';
import { MapPin, Mountain, Trees, Landmark, Leaf, Compass, Waves } from 'lucide-react';
import { Tour } from '@toursales/types';
import './RegionFilterTabs.css';

interface RegionFilterTabsProps {
  activeRegion: string;
  onSelectRegion: (region: string) => void;
  allTours?: Tour[];
}

export interface RegionTabItem {
  id: string;
  label: string;
  icon: React.ReactNode;
}

export const REGION_TABS: RegionTabItem[] = [
  { id: '', label: 'Bütün Daxili Turlar', icon: <Compass size={15} strokeWidth={1.75} /> },
  { id: 'Shusha', label: 'Şuşa & Qarabağ', icon: <Landmark size={15} strokeWidth={1.75} /> },
  { id: 'Qusar', label: 'Qusar (Şahdağ)', icon: <Mountain size={15} strokeWidth={1.75} /> },
  { id: 'Quba', label: 'Quba & Xınalıq', icon: <Trees size={15} strokeWidth={1.75} /> },
  { id: 'Sheki', label: 'Şəki & Qəbələ', icon: <MapPin size={15} strokeWidth={1.75} /> },
  { id: 'Lankaran', label: 'Lənkəran & Lerik', icon: <Leaf size={15} strokeWidth={1.75} /> },
  { id: 'Shamakhi', label: 'Şamaxı & İsmayıllı', icon: <Compass size={15} strokeWidth={1.75} /> },
  { id: 'Goygol', label: 'Göygöl & Gəncə', icon: <Waves size={15} strokeWidth={1.75} /> },
];

export const RegionFilterTabs: React.FC<RegionFilterTabsProps> = ({
  activeRegion,
  onSelectRegion,
  allTours = [],
}) => {
  const getRegionCount = (tabId: string): number => {
    if (!allTours || allTours.length === 0) return 0;
    if (!tabId) return allTours.length;

    const keywordsMap: Record<string, string[]> = {
      Shusha: ['şuşa', 'shusha', 'xankəndi', 'laçın', 'ağdam', 'qarabağ', 'karabakh'],
      Qusar: ['qusar', 'gusar', 'şahdağ', 'shahdag', 'laza'],
      Quba: ['quba', 'guba', 'xınalıq', 'qəçrəş'],
      Sheki: ['şəki', 'sheki', 'qəbələ', 'gabala', 'qebele', 'kiş', 'tufandağ'],
      Lankaran: ['lənkəran', 'lankaran', 'lerik', 'astara'],
      Shamakhi: ['şamaxı', 'shamakhi', 'ismayıllı', 'ismayilli', 'lahıc'],
      Goygol: ['göygöl', 'goygol', 'gəncə', 'ganja', 'maralgöl'],
    };

    const keywords = keywordsMap[tabId] || [tabId.toLowerCase()];

    return allTours.filter((t) => {
      if (tabId === 'Shusha' && t.isKarabakh) return true;
      const rNames = (t.regions || []).map((r) => r.toLowerCase());
      const regStr = (t.region || '').toLowerCase();
      const titleStr = (t.title || '').toLowerCase();
      const descStr = (t.description || '').toLowerCase();

      return keywords.some(
        (k) =>
          rNames.some((rn) => rn.includes(k)) ||
          regStr.includes(k) ||
          titleStr.includes(k) ||
          descStr.includes(k)
      );
    }).length;
  };

  return (
    <div className="web-region-tabs-container">
      <div className="web-region-tabs-scroll">
        {REGION_TABS.map((tab) => {
          const isActive = activeRegion === tab.id;
          const count = getRegionCount(tab.id);

          return (
            <button
              key={tab.id}
              type="button"
              className={`web-region-tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => onSelectRegion(tab.id)}
            >
              <span className="web-tab-icon">{tab.icon}</span>
              <span className="web-tab-label">{tab.label}</span>
              {allTours.length > 0 && (
                <span className={`web-tab-count-pill ${isActive ? 'active-pill' : ''}`}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
