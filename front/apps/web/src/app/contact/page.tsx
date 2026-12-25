import type { Metadata } from 'next';
import React from 'react';
import { ContactPage } from '@/modules/cms/pages/ContactPage/ContactPage';

export const metadata: Metadata = {
  title: 'Əlaqə və Dəstək',
  description: 'TOURSALES müştəri xidmətləri, əlaqə vasitələri və tərəfdaşlıq müraciəti.',
};

export default function Page() {
  return <ContactPage />;
}
