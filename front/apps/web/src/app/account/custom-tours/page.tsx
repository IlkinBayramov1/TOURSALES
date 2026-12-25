import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { MyCustomToursPage } from '@/modules/custom-tour/pages/MyCustomToursPage/MyCustomToursPage';

export const metadata: Metadata = {
  title: 'Fərdi Tur Sorğularım',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <MyCustomToursPage />
    </ProtectedRoute>
  );
}
