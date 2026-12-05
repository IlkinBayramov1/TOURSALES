import prisma from '../../config/db.js';
import { generateUniqueId } from '../../utils/id-generator.js';
import ApiError from '../../core/api.error.js';

function enrichFaq(faq) {
  if (!faq) return faq;
  return {
    ...faq,
    category: 'Ümumi'
  };
}

function enrichBlog(blog) {
  if (!blog) return blog;
  const plainText = String(blog.content || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const wordCount = plainText ? plainText.split(' ').length : 0;
  const readTimeMinutes = Math.max(1, Math.ceil(wordCount / 180));
  const summary = plainText.length > 180 ? `${plainText.slice(0, 177)}...` : plainText;

  return {
    ...blog,
    slug: blog.id,
    summary,
    readTimeMinutes,
    tags: ['Səyahət'],
    coverImage: null
  };
}

class CMSService {
  // --- FAQ İdarəetməsi ---
  async getFAQs() {
    const faqs = await prisma.fAQ.findMany({ orderBy: { createdAt: 'desc' } });
    return faqs.map(enrichFaq);
  }

  async createFAQ(data) {
    const id = await generateUniqueId('FAQ', 'fAQ');
    const faq = await prisma.fAQ.create({
      data: {
        id,
        question: data.question,
        answer: data.answer
      }
    });
    return enrichFaq(faq);
  }

  async updateFAQ(id, data) {
    const faq = await prisma.fAQ.findUnique({ where: { id } });
    if (!faq) throw ApiError.notFound('FAQ tapılmadı.');

    const updated = await prisma.fAQ.update({
      where: { id },
      data: {
        question: data.question,
        answer: data.answer
      }
    });
    return enrichFaq(updated);
  }

  async deleteFAQ(id) {
    const faq = await prisma.fAQ.findUnique({ where: { id } });
    if (!faq) throw ApiError.notFound('FAQ tapılmadı.');

    await prisma.fAQ.delete({ where: { id } });
    return { success: true };
  }

  // --- Bloq İdarəetməsi ---
  async getBlogs() {
    const blogs = await prisma.blog.findMany({ orderBy: { createdAt: 'desc' } });
    return blogs.map(enrichBlog);
  }

  async getBlogById(id) {
    const blog = await prisma.blog.findUnique({ where: { id } });
    if (!blog) throw ApiError.notFound('Bloq tapılmadı.');
    return enrichBlog(blog);
  }

  async createBlog(data) {
    const id = await generateUniqueId('B', 'blog');
    const blog = await prisma.blog.create({
      data: {
        id,
        title: data.title,
        content: data.content,
        author: data.author || 'Admin'
      }
    });
    return enrichBlog(blog);
  }

  async updateBlog(id, data) {
    const blog = await prisma.blog.findUnique({ where: { id } });
    if (!blog) throw ApiError.notFound('Bloq tapılmadı.');

    const updated = await prisma.blog.update({
      where: { id },
      data: {
        title: data.title,
        content: data.content,
        author: data.author
      }
    });
    return enrichBlog(updated);
  }

  async deleteBlog(id) {
    const blog = await prisma.blog.findUnique({ where: { id } });
    if (!blog) throw ApiError.notFound('Bloq tapılmadı.');

    await prisma.blog.delete({ where: { id } });
    return { success: true };
  }

  // --- Statik Səhifələr (Məxfilik, Qaydalar və s.) ---
  async getStaticPageBySlug(slug) {
    const page = await prisma.staticPage.findUnique({ where: { slug } });
    if (!page) throw ApiError.notFound('Məzmun tapılmadı.');
    return page;
  }

  async upsertStaticPage(slug, data) {
    const existing = await prisma.staticPage.findUnique({ where: { slug } });

    if (existing) {
      return prisma.staticPage.update({
        where: { slug },
        data: {
          title: data.title,
          content: data.content
        }
      });
    } else {
      const id = await generateUniqueId('SPG', 'staticPage');
      return prisma.staticPage.create({
        data: {
          id,
          slug,
          title: data.title,
          content: data.content
        }
      });
    }
  }

  // --- İctimai Əlaqə Müraciəti (AuditLog-da saxlanılır) ---
  async submitContactInquiry(payload) {
    const id = await generateUniqueId('AUD', 'auditLog');
    const created = await prisma.auditLog.create({
      data: {
        id,
        entityName: 'CONTACT_INQUIRY',
        entityId: id,
        action: 'CREATE',
        performedBy: payload.email,
        newValues: JSON.stringify({
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          subject: payload.subject,
          message: payload.message,
          ipAddress: payload.ipAddress || null
        })
      }
    });
    return {
      id: created.id,
      createdAt: created.createdAt
    };
  }
}

export const cmsService = new CMSService();
export default cmsService;
