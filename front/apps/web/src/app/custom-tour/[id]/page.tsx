import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { CustomTourBidsPage } from '@/modules/custom-tour/pages/CustomTourBidsPage/CustomTourBidsPage';

export const metadata: Metadata = {
  title: 'Fərdi Tur Təklifləri',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <CustomTourBidsPage />
    </ProtectedRoute>
  );
}
