import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:5173').replace(/\/+$/, '');
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/tours', '/domestic', '/foreign', '/hotels', '/campaigns', '/blog', '/faq', '/about', '/contact'],
        disallow: ['/account/', '/checkout/', '/booking/', '/chat/', '/vendor/', '/admin/', '/api/', '/pay/'],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
