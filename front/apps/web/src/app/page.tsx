import type { Metadata } from 'next';
import React from 'react';
import { HomePage } from '@/views/HomePage/HomePage';

export const metadata: Metadata = {
  title: { absolute: 'TOURSALES — Rəsmi Turizm və Səyahət Platforması' },
  description: 'Azərbaycanın daxili turları, xarici səyahət paketləri, avtobusda oturacaq seçimi, otellər və fərdi tur tenderləri.',
};

export default function Page() {
  return <HomePage />;
}
