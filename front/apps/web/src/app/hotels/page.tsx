import type { Metadata } from 'next';
import React from 'react';
import { HotelCatalogPage } from '@/modules/hotel/pages/HotelCatalogPage/HotelCatalogPage';

export const metadata: Metadata = {
  title: 'Otellər',
  description: 'Azərbaycanın və xarici kurortların otelləri, ulduz kateqoriyası və otaq rezervasiyası.',
};

export default function Page() {
  return <HotelCatalogPage />;
}
