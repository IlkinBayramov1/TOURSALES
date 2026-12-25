import type { Metadata } from 'next';
import React from 'react';
import { ProtectedRoute } from '../../ProtectedRoute';
import { ProfilePage } from '@/modules/account/pages/ProfilePage/ProfilePage';

export const metadata: Metadata = {
  title: 'Profilim',
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <ProtectedRoute>
      <ProfilePage />
    </ProtectedRoute>
  );
}
