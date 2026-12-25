import type { Metadata } from 'next';
import React from 'react';
import { ForeignToursPage } from '@/modules/tour/pages/ForeignToursPage/ForeignToursPage';

export const metadata: Metadata = {
  title: 'Xarici Turlar',
  description: 'Uçuş detalları, otel seçimləri və transferlər daxil xarici səyahət paketləri.',
};

export default function Page() {
  return <ForeignToursPage />;
}
