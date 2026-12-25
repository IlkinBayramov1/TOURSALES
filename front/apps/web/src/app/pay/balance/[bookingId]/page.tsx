import type { Metadata } from 'next';
import React from 'react';
import { BalancePaymentPage } from '@/modules/booking/pages/BalancePaymentPage/BalancePaymentPage';

export const metadata: Metadata = {
  title: 'Qalıq Ödəniş',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <BalancePaymentPage />;
}
