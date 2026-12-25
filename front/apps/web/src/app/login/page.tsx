import type { Metadata } from 'next';
import React from 'react';
import { LoginPage } from '@/modules/auth/pages/LoginPage/LoginPage';

export const metadata: Metadata = {
  title: 'Giriş',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <LoginPage />;
}
