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
  threadScope?: 'DIRECT' | 'CUSTOM_TOUR' | string;
  contextType: ConversationContextType;
  contextTourId?: string | null;
  contextHotelId?: string | null;
  contextBookingId?: string | null;
  contextCustomTourRequestId?: string | null;
  contextCustomTourBidId?: string | null;
  pinnedMeta?: string | null;
  status: 'ACTIVE' | 'BLOCKED' | string;
  blockedByRole?: string | null;
  blockedReason?: string | null;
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
  sourceTickets?: Array<{
    id: string;
    ticketNumber: string;
    status: string;
    subject: string;
  }>;
  _count?: {
    messages?: number;
    sourceTickets?: number;
  };
}

export interface ChatMessageItem {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: 'USER' | 'VENDOR' | 'ADMIN' | 'SYSTEM' | string;
  messageType?: string;
  content: string;
  attachments?: string | Array<{ url: string; name: string; size?: number; type?: string }> | null;
  isRead?: boolean;
  readAt?: string | null;
  isSystemEvent?: boolean;
  createdAt: string;
}

export interface GetConversationsParams {
  contextType?: string;
  status?: string;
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

  getConversationMessages: async (
    conversationId: string,
    auditMeta?: { reason?: string; ticketId?: string }
  ): Promise<ChatMessageItem[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.CONVERSATIONS.MESSAGES(conversationId), {
      params: auditMeta,
    });
    const raw = res.data?.data ?? res.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.messages)) return raw.messages;
    if (Array.isArray(raw?.items)) return raw.items;
    return [];
  },

  updateConversationStatus: async (
    conversationId: string,
    status: 'ACTIVE' | 'BLOCKED',
    reason?: string
  ): Promise<ConversationItem> => {
    const res = await adminAxiosClient.patch(`/chat/conversations/${conversationId}/status`, {
      status,
      reason,
    });
    return res.data?.data ?? res.data;
  },
};
