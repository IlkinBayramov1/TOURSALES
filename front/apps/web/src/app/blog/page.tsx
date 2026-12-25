import type { Metadata } from 'next';
import React from 'react';
import { BlogListPage } from '@/modules/cms/pages/BlogListPage/BlogListPage';

export const metadata: Metadata = {
  title: 'Səyahət Bloqu',
  description: 'Səyahət marşrutları, Qarabağ bələdçisi və turizm tövsiyələri.',
};

export default function Page() {
  return <BlogListPage />;
}
