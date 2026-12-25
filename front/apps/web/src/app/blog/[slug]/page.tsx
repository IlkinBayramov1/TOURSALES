import type { Metadata } from 'next';
import React from 'react';
import { BlogDetailPage } from '@/modules/cms/pages/BlogDetailPage/BlogDetailPage';
import { fetchServerBlogPost } from '@/shared/seo/serverApi';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = await fetchServerBlogPost(slug);
  if (!post) {
    return {
      title: 'Səyahət Bloqu',
      description: 'Azərbaycan və dünya səyahət bələdçiləri, turizm tövsiyələri.',
    };
  }

  return {
    title: post.title,
    description: post.summary || 'TOURSALES səyahət məqaləsi.',
    openGraph: {
      title: post.title,
      description: post.summary,
      type: 'article',
      ...(post.coverImage ? { images: [{ url: post.coverImage, alt: post.title }] } : {}),
    },
  };
}

export default function Page() {
  return <BlogDetailPage />;
}
