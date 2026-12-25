import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { CheckoutPage } from '@/modules/booking/pages/CheckoutPage/CheckoutPage';

export const metadata: Metadata = {
  title: 'Ödəniş Mərhələsi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <CheckoutPage />
    </ProtectedRoute>
  );
}
