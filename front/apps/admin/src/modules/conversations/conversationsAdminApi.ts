import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export type ConversationContextType =
  | 'CUSTOM_TOUR'
  | 'TOUR'
  | 'HOTEL'
  | 'BOOKING'
  | 'GENERAL'
  | string;

export interface ConversationItem {
  id: string;
  userId: string;
  companyId: string;
  contextType: ConversationContextType;
  contextTourId?: string | null;
  contextHotelId?: string | null;
  contextBookingId?: string | null;
  contextCustomTourRequestId?: string | null;
  contextCustomTourBidId?: string | null;
  pinnedMeta?: string | null;
  status: string;
  lastMessageText?: string | null;
  lastMessageAt: string;
  unreadCountUser?: number;
  unreadCountVendor?: number;
  deletedByUserAt?: string | null;
  deletedByVendorAt?: string | null;
  createdAt?: string;
  user?: {
    id: string;
    name?: string;
    email?: string;
    phoneNumber?: string;
  };
  company?: {
    id: string;
    name?: string;
    logoUrl?: string | null;
  };
  _count?: {
    messages?: number;
  };
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'USER' | 'VENDOR' | 'ADMIN' | 'SYSTEM' | string;
  content: string;
  attachments?: string | Array<{ url: string; name: string; size?: number; type?: string }> | null;
  isRead?: boolean;
  readAt?: string | null;
  isSystemEvent?: boolean;
  createdAt: string;
}

export interface GetConversationsParams {
  contextType?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export const conversationsAdminApi = {
  getConversations: async (params?: GetConversationsParams): Promise<ConversationItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CONVERSATIONS.LIST, {
      params: {
        limit: 100,
        ...params,
      },
    });
    const raw = res.data?.data ?? res.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.items)) return raw.items;
    if (Array.isArray(raw?.conversations)) return raw.conversations;
    return [];
  },

  getConversationMessages: async (conversationId: string): Promise<ChatMessageItem[]> => {
    const res = await adminAxiosClient.get(
      ADMIN_ENDPOINTS.CONVERSATIONS.MESSAGES(conversationId)
    );
    const raw = res.data?.data ?? res.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.messages)) return raw.messages;
    if (Array.isArray(raw?.items)) return raw.items;
    return [];
  },

  sendAdminMessage: async (
    conversationId: string,
    content: string
  ): Promise<ChatMessageItem> => {
    const res = await adminAxiosClient.post(
      ADMIN_ENDPOINTS.CONVERSATIONS.MESSAGES(conversationId),
      { content }
    );
    return res.data?.data ?? res.data;
  },
};
