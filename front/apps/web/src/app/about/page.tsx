import type { Metadata } from 'next';
import React from 'react';
import { AboutPage } from '@/modules/cms/pages/AboutPage/AboutPage';

export const metadata: Metadata = {
  title: 'Haqqımızda',
  description: 'TOURSALES rəqəmsal turizm platforması və lisenziyalı agentlik ekosistemi haqqında məlumat.',
};

export default function Page() {
  return <AboutPage />;
}
