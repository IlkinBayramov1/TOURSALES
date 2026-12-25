import type { Metadata } from 'next';
import React from 'react';
import { HotelDetailsPage } from '@/modules/hotel/pages/HotelDetailsPage/HotelDetailsPage';
import { extractFirstMediaUrl, fetchServerHotel } from '@/shared/seo/serverApi';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const hotel = await fetchServerHotel(id);
  if (!hotel) {
    return {
      title: 'Otel Detalları',
      description: 'Azərbaycan və dünya otellərində otaq mövcudluğu və onlayn rezervasiya.',
    };
  }

  const image = extractFirstMediaUrl(hotel.images);
  const locationPart = hotel.city ? ` (${hotel.city})` : '';
  const title = `${hotel.name}${locationPart}`;
  const description =
    (typeof hotel.description === 'string' && hotel.description.replace(/<[^>]+>/g, ' ').trim().slice(0, 155)) ||
    `${hotel.name} otelində otaqlar, qiymətlər və anlıq rezervasiya.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      ...(image ? { images: [{ url: image, alt: hotel.name }] } : {}),
    },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const hotel = await fetchServerHotel(id);
  const jsonLd = hotel
    ? {
        '@context': 'https://schema.org',
        '@type': 'Hotel',
        name: hotel.name,
        description:
          typeof hotel.description === 'string'
            ? hotel.description.replace(/<[^>]+>/g, ' ').trim().slice(0, 300)
            : undefined,
        address: hotel.address || hotel.city || undefined,
        image: extractFirstMediaUrl(hotel.images),
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <HotelDetailsPage />
    </>
  );
}
