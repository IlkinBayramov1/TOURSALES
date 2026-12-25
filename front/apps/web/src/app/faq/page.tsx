import type { Metadata } from 'next';
import React from 'react';
import { FAQPage } from '@/modules/cms/pages/FAQPage/FAQPage';

export const metadata: Metadata = {
  title: 'Tez-tez Verilən Suallar',
  description: 'Rezervasiya, ləğv qaydaları, QR vauçer və ödəniş haqqında suallar.',
};

export default function Page() {
  return <FAQPage />;
}
