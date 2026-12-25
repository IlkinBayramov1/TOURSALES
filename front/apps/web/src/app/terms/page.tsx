import type { Metadata } from 'next';
import React from 'react';
import { TermsPage } from '@/modules/cms/pages/TermsPage/TermsPage';

export const metadata: Metadata = {
  title: 'İstifadə Şərtləri',
  description: 'TOURSALES platformasından istifadə qaydaları və hüquqi şərtlər.',
};

export default function Page() {
  return <TermsPage />;
}
