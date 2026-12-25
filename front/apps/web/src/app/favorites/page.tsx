import type { Metadata } from 'next';
import React from 'react';
import { FavoritesPage } from '@/modules/account/pages/FavoritesPage/FavoritesPage';

export const metadata: Metadata = {
  title: 'Seçilmiş Turlar',
  description: 'Sevimlilərə əlavə etdiyiniz turlar siyahısı.',
};

export default function Page() {
  return <FavoritesPage />;
}
