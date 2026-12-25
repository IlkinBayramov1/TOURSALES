import type { Metadata } from 'next';
import React from 'react';
import { PrivacyPage } from '@/modules/cms/pages/PrivacyPage/PrivacyPage';

export const metadata: Metadata = {
  title: 'Məxfilik Siyasəti',
  description: 'Fərdi məlumatların qorunması və təhlükəsizlik siyasəti.',
};

export default function Page() {
  return <PrivacyPage />;
}
