import type { MetadataRoute } from 'next';
import { fetchServerSitemapCatalog } from '../shared/seo/serverApi';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
  const now = new Date();

  const staticPaths = [
    '',
    '/tours',
    '/domestic',
    '/foreign',
    '/hotels',
    '/campaigns',
    '/offers',
    '/custom-tour',
    '/blog',
    '/faq',
    '/about',
    '/contact',
    '/terms',
    '/privacy',
  ];

  const entries: MetadataRoute.Sitemap = staticPaths.map((p) => ({
    url: `${baseUrl}${p || '/'}`,
    lastModified: now,
    changeFrequency: p === '' || p === '/tours' ? 'daily' : 'weekly',
    priority: p === '' ? 1.0 : p === '/tours' ? 0.9 : 0.7,
  }));

  const { tours, hotels, posts } = await fetchServerSitemapCatalog();

  for (const tour of tours) {
    entries.push({
      url: `${baseUrl}/tours/${tour.id}`,
      lastModified: tour.updatedAt ? new Date(tour.updatedAt) : now,
      changeFrequency: 'daily',
      priority: 0.85,
    });
  }

  for (const hotel of hotels) {
    entries.push({
      url: `${baseUrl}/hotels/${hotel.id}`,
      lastModified: hotel.updatedAt ? new Date(hotel.updatedAt) : now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  for (const post of posts) {
    entries.push({
      url: `${baseUrl}/blog/${post.slug}`,
      lastModified: post.updatedAt ? new Date(post.updatedAt) : now,
      changeFrequency: 'monthly',
      priority: 0.7,
    });
  }

  return entries;
}
