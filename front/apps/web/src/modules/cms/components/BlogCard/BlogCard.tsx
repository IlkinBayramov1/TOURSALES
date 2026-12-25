'use client';

import React from 'react';
import { Link } from '@/shared/navigation';
import { Calendar, Clock, User, ArrowRight } from 'lucide-react';
import { Card, Badge, resolveMediaUrl } from '@toursales/ui';
import { BlogPost } from '../../api/cmsApi';
import './BlogCard.css';

interface BlogCardProps {
  post: BlogPost;
}

export const BlogCard: React.FC<BlogCardProps> = ({ post }) => {
  const tags = Array.isArray(post.tags) ? post.tags : [];
  const slugOrId = post.slug || post.id;
  const summary =
    post.summary ||
    (post.content ? post.content.replace(/<[^>]+>/g, '').slice(0, 150) + '...' : '');
  const FALLBACK_BLOG_COVER = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';
  const coverImage = resolveMediaUrl(post.coverImage, FALLBACK_BLOG_COVER);
  const dateStr = post.createdAt
    ? new Date(post.createdAt).toLocaleDateString('az-AZ', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';

  return (
    <Card variant="default" className="web-blog-card">
      <Link to={`/blog/${slugOrId}`} className="web-blog-card-link">
        <div className="web-blog-cover-wrap">
          <img src={coverImage} alt={post.title} className="web-blog-cover-img" />
          <div className="web-blog-tags-floating">
            {tags.slice(0, 2).map((tag, i) => (
              <Badge key={i} variant="primary" pill>
                {tag}
              </Badge>
            ))}
          </div>
        </div>

        <div className="web-blog-card-body">
          <div className="web-blog-meta">
            {dateStr && (
              <span className="web-blog-meta-item">
                <Calendar size={13} strokeWidth={1.75} />
                {dateStr}
              </span>
            )}
            <span className="web-blog-meta-item">
              <Clock size={13} strokeWidth={1.75} />
              {post.readTimeMinutes || 4} dəq oxu
            </span>
          </div>

          <h3 className="web-blog-title">{post.title}</h3>
          <p className="web-blog-summary">{summary}</p>

          <div className="web-blog-footer">
            <span className="web-blog-author">
              <User size={14} strokeWidth={1.75} />
              {post.author || 'TOURSALES Redaksiyası'}
            </span>
            <span className="web-blog-read-more">
              <span>Ətraflı Oxu</span>
              <ArrowRight size={14} strokeWidth={1.75} />
            </span>
          </div>
        </div>
      </Link>
    </Card>
  );
};
