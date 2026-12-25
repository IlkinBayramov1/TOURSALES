import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { CustomerChatPage } from '@/modules/chat/pages/CustomerChatPage/CustomerChatPage';

export const metadata: Metadata = {
  title: 'Agentlik Çatı',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <CustomerChatPage />
    </ProtectedRoute>
  );
}
