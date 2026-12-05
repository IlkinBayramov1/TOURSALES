import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { BlogPost, FAQItem, Ad } from '@toursales/types';

export interface BlogPayload {
  title: string;
  author?: string;
  content: string;
  summary?: string;
  coverImage?: string;
  tags?: string[];
}

export interface FaqPayload {
  question: string;
  answer: string;
  category?: string;
}

function extractList<T>(resData: any): T[] {
  const raw = resData?.data ?? resData;
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.items)) return raw.items;
  if (Array.isArray(raw?.blogs)) return raw.blogs;
  if (Array.isArray(raw?.faqs)) return raw.faqs;
  if (Array.isArray(raw?.ads)) return raw.ads;
  return [];
}

export const cmsManageApi = {
  getBlogs: async (): Promise<BlogPost[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CMS.BLOGS);
    return extractList<BlogPost>(res.data);
  },

  createBlog: async (data: BlogPayload): Promise<BlogPost> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.CMS.BLOGS, data);
    return res.data?.data ?? res.data;
  },

  updateBlog: async (id: string, data: Partial<BlogPayload>): Promise<BlogPost> => {
    const res = await adminAxiosClient.put(ADMIN_ENDPOINTS.CMS.BLOG_DETAIL(id), data);
    return res.data?.data ?? res.data;
  },

  deleteBlog: async (id: string): Promise<void> => {
    await adminAxiosClient.delete(ADMIN_ENDPOINTS.CMS.BLOG_DETAIL(id));
  },

  getFaqs: async (): Promise<FAQItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CMS.FAQS);
    return extractList<FAQItem>(res.data);
  },

  createFaq: async (data: FaqPayload): Promise<FAQItem> => {
    const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.CMS.FAQS, data);
    return res.data?.data ?? res.data;
  },

  updateFaq: async (id: string, data: Partial<FaqPayload>): Promise<FAQItem> => {
    const res = await adminAxiosClient.put(ADMIN_ENDPOINTS.CMS.FAQ_DETAIL(id), data);
    return res.data?.data ?? res.data;
  },

  deleteFaq: async (id: string): Promise<void> => {
    await adminAxiosClient.delete(ADMIN_ENDPOINTS.CMS.FAQ_DETAIL(id));
  },

  getAds: async (): Promise<Ad[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CMS.ADS);
    return extractList<Ad>(res.data);
  },

  toggleAdStatus: async (id: string, status?: string): Promise<Ad> => {
    const res = await adminAxiosClient.patch(ADMIN_ENDPOINTS.CMS.AD_STATUS(id), status ? { status } : {});
    return res.data?.data ?? res.data;
  },

  deleteAd: async (id: string): Promise<void> => {
    await adminAxiosClient.delete(ADMIN_ENDPOINTS.CMS.AD_DETAIL(id));
  },
};
