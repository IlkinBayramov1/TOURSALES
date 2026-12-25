import type { Metadata } from 'next';
import React from 'react';
import { CustomTourWizardPage } from '@/modules/custom-tour/pages/CustomTourWizardPage/CustomTourWizardPage';

export const metadata: Metadata = {
  title: 'Öz Turunu Yarat — Fərdi Tur Tenderi',
  description: 'Qrupunuz və ya ailəniz üçün fərdi tur sifarişi yaradın, agentliklərdən təkliflər alın.',
};

export default function Page() {
  return <CustomTourWizardPage />;
}
