import type { Metadata } from 'next';
import React from 'react';
import { VoucherPage } from '@/modules/booking/pages/VoucherPage/VoucherPage';

export const metadata: Metadata = {
  title: 'Elektron Vauçer',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <VoucherPage />;
}
