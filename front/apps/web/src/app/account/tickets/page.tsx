import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { CustomerTicketsPage } from '@/modules/ticket/pages/CustomerTicketsPage';

export const metadata: Metadata = {
  title: 'Dəstək Biletlərim',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <CustomerTicketsPage />
    </ProtectedRoute>
  );
}
