import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../../ProtectedRoute';
import { TicketDetailsPage } from '@/modules/ticket/pages/TicketDetailsPage';

export const metadata: Metadata = {
  title: 'Bilet Detalları',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <TicketDetailsPage />
    </ProtectedRoute>
  );
}
