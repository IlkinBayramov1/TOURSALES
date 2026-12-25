import type { Metadata } from 'next';
import React from 'react';
import { TourDetailsPage } from '@/modules/tour/pages/TourDetailsPage/TourDetailsPage';
import { extractFirstMediaUrl, fetchServerTour } from '@/shared/seo/serverApi';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const tour = await fetchServerTour(id);
  if (!tour) {
    return {
      title: 'Tur Detalları',
      description: 'TOURSALES üzərindən daxili və xarici turların detalları və onlayn bron edilməsi.',
    };
  }

  const image = extractFirstMediaUrl(tour.images);
  const priceText = tour.price ? ` — ${tour.price} AZN` : '';
  const title = `${tour.title}${priceText}`;
  const description =
    (typeof tour.description === 'string' && tour.description.replace(/<[^>]+>/g, ' ').trim().slice(0, 155)) ||
    `${tour.title} turu üçün onlayn oturacaq seçimi və rezervasiya.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      ...(image ? { images: [{ url: image, alt: tour.title }] } : {}),
    },
  };
}

export default async function Page({ params }: Props) {
  const { id } = await params;
  const tour = await fetchServerTour(id);

  const jsonLd = tour
    ? {
        '@context': 'https://schema.org',
        '@type': 'TouristTrip',
        name: tour.title,
        description:
          typeof tour.description === 'string'
            ? tour.description.replace(/<[^>]+>/g, ' ').trim().slice(0, 300)
            : undefined,
        image: extractFirstMediaUrl(tour.images),
        offers: tour.price
          ? {
              '@type': 'Offer',
              price: Number(tour.price),
              priceCurrency: 'AZN',
              availability:
                Number(tour.availableSeats ?? 1) > 0
                  ? 'https://schema.org/InStock'
                  : 'https://schema.org/SoldOut',
            }
          : undefined,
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
      <TourDetailsPage initialTour={tour} />
    </>
  );
}
