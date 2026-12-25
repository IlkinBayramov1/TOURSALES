import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../../ProtectedRoute';
import { HotelCheckoutPage } from '@/modules/hotel/pages/HotelCheckoutPage/HotelCheckoutPage';

export const metadata: Metadata = {
  title: 'Otel Ödənişi',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <HotelCheckoutPage />
    </ProtectedRoute>
  );
}
