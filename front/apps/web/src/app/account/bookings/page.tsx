import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { BookingHistoryPage } from '@/modules/account/pages/BookingHistoryPage/BookingHistoryPage';

export const metadata: Metadata = {
  title: 'Sifarişlərim',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <BookingHistoryPage />
    </ProtectedRoute>
  );
}
