import type { Metadata } from 'next';
import React from 'react';
import { DomesticToursPage } from '@/modules/tour/pages/DomesticToursPage/DomesticToursPage';

export const metadata: Metadata = {
  title: 'Daxili Turlar',
  description: 'Qəbələ, Şəki, Quba, Şahdağ, Lənkəran, Şuşa və Azərbaycanın digər regionlarına turlar.',
};

export default function Page() {
  return <DomesticToursPage />;
}
