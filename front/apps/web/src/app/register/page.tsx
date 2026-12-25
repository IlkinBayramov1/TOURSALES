import type { Metadata } from 'next';
import React from 'react';
import { RegisterPage } from '@/modules/auth/pages/RegisterPage/RegisterPage';

export const metadata: Metadata = {
  title: 'Qeydiyyat',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <RegisterPage />;
}
