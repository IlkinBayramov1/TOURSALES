import type { Metadata } from 'next';
import React from 'react';
import { SpecialOffersPage } from '@/modules/campaign/pages/SpecialOffersPage/SpecialOffersPage';

export const metadata: Metadata = {
  title: 'Xüsusi Təkliflər və Promokodlar',
  description: 'Aktiv kampaniyalar, endirimli turlar və promokod imkanları.',
};

export default function Page() {
  return <SpecialOffersPage />;
}
