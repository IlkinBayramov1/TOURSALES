'use client';

import React, { useEffect, useState } from 'react';
import { useParams, Link } from '@/shared/navigation';
import {
  Calendar,
  Clock,
  User,
  ArrowLeft,
  Share2,
  Check,
} from 'lucide-react';
import { Spinner, Badge, Button, resolveMediaUrl } from '@toursales/ui';
import { cmsApi, BlogPost } from '../../api/cmsApi';
import { sanitizeCmsHtml } from '../../utils/sanitizeHtml';
import './BlogDetailPage.css';

export const BlogDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    const fetchPost = async () => {
      if (!slug) return;
      try {
        setLoading(true);
        const res = await cmsApi.getBlogPostBySlug(slug);
        setPost(res.data);
      } catch (err) {
        console.error('Məqalə tapılmadı:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPost();
  }, [slug]);

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: post?.title,
          url: window.location.href,
        });
      } catch (err) {
        // Cancelled
      }
    } else {
      try {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Clipboard unavailable
      }
    }
  };

  if (loading) {
    return (
      <div className="web-blog-detail-loading">
        <Spinner size="lg" />
        <p>Məqalə yüklənir...</p>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="web-blog-detail-error">
        <h2>Məqalə Tapılmadı</h2>
        <Link to="/blog">
          <Button variant="primary">Bloqa Qayıt</Button>
        </Link>
      </div>
    );
  }

  const postTags = Array.isArray(post.tags) ? post.tags : [];
  const safeContent = sanitizeCmsHtml(post.content);
  const FALLBACK_BLOG_COVER = 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=800';
  const coverImage = resolveMediaUrl(post.coverImage, FALLBACK_BLOG_COVER);

  return (
    <article className="web-blog-detail-page">
      <div className="web-blog-detail-container">
        <div className="web-blog-detail-nav">
          <Link to="/blog" className="web-back-to-blogs">
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Bütün Məqalələrə Qayıt</span>
          </Link>

          <Button
            variant="ghost"
            size="sm"
            onClick={handleShare}
            className="web-share-article-btn"
          >
            {copied ? <Check size={16} strokeWidth={1.75} /> : <Share2 size={16} strokeWidth={1.75} />}
            <span>{copied ? 'Link Kopyalandı' : 'Paylaş'}</span>
          </Button>
        </div>

        <header className="web-blog-article-header">
          <div className="web-blog-tags">
            {postTags.map((tag, i) => (
              <Badge key={i} variant="primary" pill>
                #{tag}
              </Badge>
            ))}
          </div>

          <h1 className="web-blog-article-title">{post.title}</h1>

          <div className="web-blog-author-meta">
            <div className="web-author-info">
              <User size={16} strokeWidth={1.75} />
              <span>{post.author || 'TOURSALES Redaksiyası'}</span>
            </div>
            <span>•</span>
            <div className="web-post-date">
              <Calendar size={16} strokeWidth={1.75} />
              <span>
                {post.createdAt
                  ? new Date(post.createdAt).toLocaleDateString('az-AZ', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })
                  : ''}
              </span>
            </div>
            <span>•</span>
            <div className="web-post-time">
              <Clock size={16} strokeWidth={1.75} />
              <span>{post.readTimeMinutes || 4} dəqiqəlik mütaliə</span>
            </div>
          </div>
        </header>

        <div className="web-blog-cover-banner">
          <img src={coverImage} alt={post.title} />
        </div>

        <div
          className="web-blog-content-body"
          dangerouslySetInnerHTML={{ __html: safeContent }}
        />

        <div className="web-blog-footer-box">
          <div className="web-footer-left">
            <h4>Faydalı oldu? Dostlarınızla paylaşın:</h4>
            <div className="web-share-pills">
              <Button variant="outline" size="sm" onClick={handleShare}>
                <Share2 size={14} /> Linki Kopyala
              </Button>
            </div>
          </div>

          <Link to="/catalog">
            <Button variant="primary" size="md">
              <span>Turları Kəşf Edin</span>
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
};
