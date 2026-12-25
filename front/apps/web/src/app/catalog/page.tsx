import type { Metadata } from 'next';
import React from 'react';
import { TourCatalogPage } from '@/modules/tour/pages/TourCatalogPage/TourCatalogPage';

export const metadata: Metadata = {
  title: 'Bütün Turlar Kataloqu',
  description: 'Daxili və beynəlxalq turları qiymət, region, müddət və nəqliyyat üzrə süzgəcdən keçirin.',
};

export default function Page() {
  return <TourCatalogPage />;
}
