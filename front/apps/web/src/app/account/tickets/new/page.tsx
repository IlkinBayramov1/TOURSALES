import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../../ProtectedRoute';
import { CreateTicketPage } from '@/modules/ticket/pages/CreateTicketPage';

export const metadata: Metadata = {
  title: 'Yeni Dəstək Bileti',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <CreateTicketPage />
    </ProtectedRoute>
  );
}
