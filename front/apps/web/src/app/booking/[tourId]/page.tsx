import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { BookingPage } from '@/modules/booking/pages/BookingPage/BookingPage';

export const metadata: Metadata = {
  title: 'Oturacaq Seçimi və Rezervasiya',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <BookingPage />
    </ProtectedRoute>
  );
}
