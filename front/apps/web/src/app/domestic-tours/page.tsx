import type { Metadata } from 'next';
import React from 'react';
import { DomesticToursPage } from '@/modules/tour/pages/DomesticToursPage/DomesticToursPage';

export const metadata: Metadata = {
  title: 'Daxili Turlar',
  description: 'Azərbaycan daxili turlar, həftəsonu gəzintiləri və interaktiv marşrut xəritələri.',
};

export default function Page() {
  return <DomesticToursPage />;
}
