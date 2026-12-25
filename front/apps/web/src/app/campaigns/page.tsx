import type { Metadata } from 'next';
import React from 'react';
import { SpecialOffersPage } from '@/modules/campaign/pages/SpecialOffersPage/SpecialOffersPage';

export const metadata: Metadata = {
  title: 'Kampaniyalar və Endirimlər',
  description: 'Turizm agentliklərinin təqdim etdiyi kampaniyalar və promokod təklifləri.',
};

export default function Page() {
  return <SpecialOffersPage />;
}
