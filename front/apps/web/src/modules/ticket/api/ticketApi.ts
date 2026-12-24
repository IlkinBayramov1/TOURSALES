import { axiosClient } from '../../../shared/api/axiosClient';
import { API_ENDPOINTS } from '../../../shared/api/apiEndpoints';
import {
  SupportTicket,
  TicketMessage,
  CreateTicketPayload,
  ReplyTicketPayload,
} from '@toursales/types';

export interface CustomerTicketsStats {
  total: number;
  open: number;
  activeOpen?: number;
  unread: number;
  inProgress?: number;
  answered?: number;
  customerReply?: number;
  closed?: number;
}

export interface UploadedAttachment {
  url: string;
  fullUrl?: string;
  filename?: string;
  originalName?: string;
  name: string;
  size: number;
  type: string;
}

export const ticketApi = {
  createTicket: async (payload: CreateTicketPayload): Promise<SupportTicket> => {
    const res = await axiosClient.post<{ success: boolean; data: SupportTicket }>(
      API_ENDPOINTS.TICKETS.CREATE,
      payload
    );
    return res.data?.data;
  },

  getMyTicketsWithStats: async (params?: {
    status?: string;
    department?: string;
    unreadOnly?: boolean;
    search?: string;
  }): Promise<{ tickets: SupportTicket[]; stats: CustomerTicketsStats }> => {
    const res = await axiosClient.get<any>(API_ENDPOINTS.TICKETS.MY_TICKETS, { params });
    const raw = res.data?.data ?? res.data;
    const tickets = Array.isArray(raw) ? raw : [];
    const fallbackStats: CustomerTicketsStats = {
      total: tickets.length,
      open: tickets.filter((t) => !['CLOSED', 'RESOLVED'].includes(String(t.status || '').toUpperCase())).length,
      unread: tickets.filter((t) => Boolean(t.unreadByRequester || t.hasUnreadReply)).length,
    };
    return {
      tickets,
      stats: res.data?.stats || fallbackStats,
    };
  },

  getMyTickets: async (): Promise<SupportTicket[]> => {
    const res = await axiosClient.get<any>(API_ENDPOINTS.TICKETS.MY_TICKETS);
    const raw = res.data?.data ?? res.data;
    return Array.isArray(raw) ? raw : [];
  },

  getTicketDetails: async (id: string): Promise<SupportTicket> => {
    const res = await axiosClient.get<{ success: boolean; data: SupportTicket }>(
      API_ENDPOINTS.TICKETS.DETAIL(id)
    );
    return res.data?.data;
  },

  markAsRead: async (id: string): Promise<SupportTicket> => {
    const res = await axiosClient.post<{ success: boolean; data: SupportTicket }>(
      API_ENDPOINTS.TICKETS.READ(id)
    );
    return res.data?.data;
  },

  rateTicket: async (
    id: string,
    payload: { rating: number; comment?: string }
  ): Promise<SupportTicket> => {
    const res = await axiosClient.post<{ success: boolean; data: SupportTicket }>(
      API_ENDPOINTS.TICKETS.RATE(id),
      payload
    );
    return res.data?.data;
  },

  replyTicket: async (
    id: string,
    payload: ReplyTicketPayload
  ): Promise<TicketMessage> => {
    const res = await axiosClient.post<{ success: boolean; data: TicketMessage }>(
      API_ENDPOINTS.TICKETS.REPLY(id),
      payload
    );
    return res.data?.data;
  },

  escalateTicket: async (
    id: string,
    reason: string
  ): Promise<SupportTicket> => {
    const res = await axiosClient.post<{ success: boolean; data: SupportTicket }>(
      API_ENDPOINTS.TICKETS.ESCALATE(id),
      { reason }
    );
    return res.data?.data;
  },

  updateStatus: async (id: string, status: string): Promise<SupportTicket> => {
    const res = await axiosClient.patch<{ success: boolean; data: SupportTicket }>(
      API_ENDPOINTS.TICKETS.STATUS(id),
      { status }
    );
    return res.data?.data;
  },

  uploadAttachment: async (file: File): Promise<UploadedAttachment> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await axiosClient.post<{
      status?: string;
      success?: boolean;
      data: {
        url: string;
        fullUrl?: string;
        filename?: string;
        originalName?: string;
        size: number;
        mimetype: string;
      };
    }>('/api/v1/common/upload?scope=chat', formData, {
      headers: { 'Content-Type': undefined },
    });
    const d = res.data?.data;
    return {
      url: d.url,
      fullUrl: d.fullUrl,
      filename: d.filename,
      originalName: d.originalName,
      name: d.originalName || d.filename || file.name,
      size: d.size || file.size,
      type: d.mimetype || file.type,
    };
  },
};
