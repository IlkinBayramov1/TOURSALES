import type { Metadata } from 'next';
import React from 'react';
import { TourCatalogPage } from '@/modules/tour/pages/TourCatalogPage/TourCatalogPage';

export const metadata: Metadata = {
  title: 'Turlar Kataloqu',
  description: 'Azərbaycanın və dünyanın ən populyar turları, onlayn yer seçimi və anlıq bilet.',
};

export default function Page() {
  return <TourCatalogPage />;
}
