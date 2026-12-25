import type { Metadata } from 'next';
import React from 'react';
import '../../../../packages/ui/src/theme/tokens.css';
import '../../../../packages/ui/src/theme/typography.css';
import '../../../../packages/ui/src/theme/darkmode.css';
import '../index.css';
import { Providers } from './providers';

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:5173';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: 'TOURSALES — Rəsmi Turizm və Səyahət Platforması',
    template: '%s | TOURSALES',
  },
  description:
    'TOURSALES — Azərbaycanın və dünyanın rəsmi turizm və səyahət platforması, onlayn rezervasiya, otel və avtobus yeri seçimi.',
  openGraph: {
    type: 'website',
    locale: 'az_AZ',
    siteName: 'TOURSALES',
    title: 'TOURSALES — Rəsmi Turizm və Səyahət Platforması',
    description:
      'Daxili və xarici turlar, interaktiv avtobus oturacaq seçimi, otel rezervasiyası və fərdi tur tenderləri.',
  },
  icons: {
    icon: '/favicon.svg',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="az">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
