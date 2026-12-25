import type { Metadata } from 'next';
import React from 'react';
import { LoyaltyPage } from '@/modules/account/pages/LoyaltyPage/LoyaltyPage';

export const metadata: Metadata = {
  title: 'Loyallıq və Bonuslar',
  description: 'TOURSALES bonus xalları, status səviyyələri və partnyor mükafatları.',
};

export default function Page() {
  return <LoyaltyPage />;
}
