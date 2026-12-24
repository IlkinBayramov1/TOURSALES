import { vendorAxiosClient } from '../../../shared/api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '../../../shared/api/vendorEndpoints';
import {
  Conversation,
  ChatMessage,
  SupportTicket,
  CannedResponse,
  CreateTicketPayload,
  ReplyTicketPayload,
  UpdateTicketPayload,
  VendorTicketContext
} from '@toursales/types';

export const vendorSupportApi = {
  // Chat Conversations
  getConversations: async (params?: { filter?: 'ALL' | 'UNANSWERED'; search?: string }): Promise<Conversation[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.CHAT.CONVERSATIONS, { params });
    return res.data?.data || [];
  },

  startOrGetConversation: async (payload: {
    contextType: string;
    contextCustomTourRequestId?: string;
    contextCustomTourBidId?: string;
    contextBookingId?: string;
    userId?: string;
  }): Promise<Conversation> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.CHAT.CONVERSATIONS, payload);
    return res.data?.data || res.data;
  },

  getMessages: async (conversationId: string): Promise<ChatMessage[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.CHAT.MESSAGES(conversationId));
    return res.data?.data || [];
  },

  sendMessage: async (
    conversationId: string,
    content: string,
    attachments: Array<{ url: string; name: string; size?: number; type?: string }> = []
  ): Promise<ChatMessage> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.CHAT.MESSAGES(conversationId), {
      content,
      attachments,
    });
    return res.data?.data;
  },

  uploadFile: async (file: File): Promise<{
    url: string;
    fullUrl: string;
    filename: string;
    originalName: string;
    size: number;
    mimetype: string;
  }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await vendorAxiosClient.post('/common/upload?scope=chat', formData, {
      headers: { 'Content-Type': undefined },
    });
    return res.data?.data;
  },

  deleteConversation: async (conversationId: string): Promise<{ success: boolean }> => {
    const res = await vendorAxiosClient.delete(`${VENDOR_ENDPOINTS.CHAT.CONVERSATIONS}/${conversationId}`);
    return res.data;
  },

  markAsRead: async (conversationId: string): Promise<{ success: boolean }> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.CHAT.MARK_READ(conversationId));
    return res.data;
  },

  redirectSupport: async (
    conversationId: string,
    payload: { department?: string; bookingId?: string; reason?: string }
  ): Promise<ChatMessage> => {
    const res = await vendorAxiosClient.post(
      `${VENDOR_ENDPOINTS.CHAT.CONVERSATIONS}/${conversationId}/redirect-support`,
      payload
    );
    return res.data?.data;
  },

  // Canned Responses
  getCannedResponses: async (): Promise<CannedResponse[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.CHAT.CANNED_RESPONSES);
    return res.data?.data || [];
  },

  createCannedResponse: async (payload: {
    title: string;
    shortcut: string;
    content: string;
  }): Promise<CannedResponse> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.CHAT.CANNED_RESPONSES, payload);
    return res.data?.data;
  },

  deleteCannedResponse: async (id: string): Promise<{ success: boolean }> => {
    const res = await vendorAxiosClient.delete(VENDOR_ENDPOINTS.CHAT.DELETE_CANNED(id));
    return res.data;
  },

  // Customer Short Card (Ad, Sifarişlər, Səfər tarixi; Telefon/Email yalnız təsdiqlənmiş sifarişdən sonra)
  getCustomerProfile: async (conversationId: string): Promise<{
    contactUnlocked: boolean;
    user: {
      id: string;
      name: string | null;
      email: string | null;
      phoneNumber: string | null;
      status: string;
      createdAt: string;
    };
    totalBookingsCount: number;
    recentBookings: Array<{
      id: string;
      bookingNumber?: string;
      kind?: string;
      title: string;
      tripDate?: string | null;
      status: string;
      paymentStatus: string;
      totalAmount: number | string;
      seats: number;
      createdAt: string;
      requestId?: string;
    }>;
  }> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.CHAT.CUSTOMER_CRM(conversationId));
    return res.data?.data;
  },

  updateConversationStatus: async (
    conversationId: string,
    status: 'ACTIVE' | 'BLOCKED',
    reason?: string
  ): Promise<Conversation> => {
    const res = await vendorAxiosClient.patch(VENDOR_ENDPOINTS.CHAT.UPDATE_STATUS(conversationId), {
      status,
      reason,
    });
    return res.data?.data;
  },

  // Support Tickets (Agentlik -> Platforma Support)
  getTickets: async (params?: {
    status?: string;
    priority?: string;
    category?: string;
    department?: string;
    turnOwner?: string;
    search?: string;
  }): Promise<{ tickets: SupportTicket[]; stats?: any }> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TICKETS.LIST, { params });
    const list = Array.isArray(res.data?.data) ? res.data.data : [];
    return {
      tickets: list,
      stats: res.data?.stats,
    };
  },

  getContext: async (): Promise<VendorTicketContext> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TICKETS.CONTEXT);
    return (
      res.data?.data || {
        tours: [],
        bookings: [],
        tenders: [],
        payouts: [],
      }
    );
  },

  getTicket: async (id: string): Promise<SupportTicket> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TICKETS.DETAIL(id));
    return res.data?.data;
  },

  markTicketAsRead: async (id: string): Promise<SupportTicket> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TICKETS.READ(id));
    return res.data?.data;
  },

  rateTicket: async (
    id: string,
    payload: { rating: number; comment?: string }
  ): Promise<SupportTicket> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TICKETS.RATE(id), payload);
    return res.data?.data;
  },

  replyTicket: async (id: string, payload: ReplyTicketPayload): Promise<any> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TICKETS.REPLY(id), payload);
    return res.data?.data;
  },

  updateTicket: async (id: string, payload: UpdateTicketPayload): Promise<SupportTicket> => {
    const res = await vendorAxiosClient.put(VENDOR_ENDPOINTS.TICKETS.UPDATE(id), payload);
    return res.data?.data;
  },

  createTicket: async (payload: CreateTicketPayload): Promise<SupportTicket> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TICKETS.CREATE, payload);
    return res.data?.data;
  },
};
