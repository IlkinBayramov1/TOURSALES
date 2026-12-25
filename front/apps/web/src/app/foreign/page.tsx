import type { Metadata } from 'next';
import React from 'react';
import { ForeignToursPage } from '@/modules/tour/pages/ForeignToursPage/ForeignToursPage';

export const metadata: Metadata = {
  title: 'Xarici Turlar',
  description: 'Türkiyə, Gürcüstan, BƏƏ, Avropa və digər ölkələrə aviabilet və otel daxil xarici turlar.',
};

export default function Page() {
  return <ForeignToursPage />;
}
