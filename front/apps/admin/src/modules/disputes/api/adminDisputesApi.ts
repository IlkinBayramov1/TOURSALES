import { adminAxiosClient } from '../../../shared/api/adminAxiosClient';
import {
  SupportTicket,
  TicketMessage,
  TicketMessageVisibility,
  TicketRefundStage,
  SupportStaffMember,
  SupportSettingConfig,
  SupportCannedResponseItem,
  SupportReportData,
} from '@toursales/types';

export const adminDisputesApi = {
  getTickets: async (params?: {
    status?: string;
    priority?: string;
    department?: string;
    category?: string;
    requesterType?: string;
    turnOwner?: string;
    ownership?: 'ALL' | 'MINE' | 'UNASSIGNED';
    overdueOnly?: boolean;
    escalatedOnly?: boolean;
    search?: string;
  }): Promise<{ tickets: SupportTicket[]; stats?: any }> => {
    const res = await adminAxiosClient.get('/tickets/admin/all', { params });
    const list = Array.isArray(res.data?.data) ? res.data.data : [];
    return {
      tickets: list,
      stats: res.data?.stats,
    };
  },

  getTicket: async (id: string): Promise<SupportTicket> => {
    const res = await adminAxiosClient.get(`/tickets/${id}`);
    return res.data?.data;
  },

  claimTicket: async (id: string): Promise<SupportTicket> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/claim`);
    return res.data?.data;
  },

  assignTicket: async (id: string, assignedAdminId: string): Promise<SupportTicket> => {
    const res = await adminAxiosClient.patch(`/tickets/${id}/assign`, { assignedAdminId });
    return res.data?.data;
  },

  changeDepartment: async (id: string, department: string): Promise<SupportTicket> => {
    const res = await adminAxiosClient.patch(`/tickets/${id}/department`, { department });
    return res.data?.data;
  },

  changePriority: async (id: string, priority: string): Promise<SupportTicket> => {
    const res = await adminAxiosClient.patch(`/tickets/${id}/priority`, { priority });
    return res.data?.data;
  },

  mergeTickets: async (id: string, targetTicketId: string): Promise<any> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/merge`, { targetTicketId });
    return res.data?.data;
  },

  askAgency: async (
    id: string,
    payload: { question: string; priority?: string }
  ): Promise<SupportTicket> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/ask-agency`, payload);
    return res.data?.data;
  },

  proposeRefund: async (
    id: string,
    payload: { amount: number; note?: string }
  ): Promise<SupportTicket> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/refund/propose`, payload);
    return res.data?.data;
  },

  approveRefund: async (
    id: string,
    payload: { decision: 'APPROVE' | 'REJECT'; approvedAmount?: number; reason?: string }
  ): Promise<SupportTicket> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/refund/approve`, payload);
    return res.data?.data;
  },

  transferRefundProof: async (
    id: string,
    payload: { proofUrl: string; proofNote?: string; reason?: string }
  ): Promise<SupportTicket> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/refund/transfer-proof`, payload);
    return res.data?.data;
  },

  uploadFile: async (file: File): Promise<{ url: string; originalName: string }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await adminAxiosClient.post('/common/upload?scope=chat', formData, {
      headers: { 'Content-Type': undefined },
    });
    return res.data?.data;
  },

  freezeCompanyFunds: async (
    companyId: string,
    payload: { amount: number; reason?: string; ticketId?: string }
  ): Promise<any> => {
    const res = await adminAxiosClient.post(`/tickets/companies/${companyId}/freeze-funds`, payload);
    return res.data?.data;
  },

  unfreezeCompanyFunds: async (
    companyId: string,
    payload: { amount: number; reason?: string; ticketId?: string }
  ): Promise<any> => {
    const res = await adminAxiosClient.post(`/tickets/companies/${companyId}/unfreeze-funds`, payload);
    return res.data?.data;
  },

  getLinkedConversationMessages: async (
    conversationId: string,
    ticketId: string
  ): Promise<any[]> => {
    const res = await adminAxiosClient.get(`/chat/conversations/${conversationId}/messages`, {
      params: {
        ticketId,
        reason: 'Müştəri biletinə bağlı çat auditi',
      },
    });
    return Array.isArray(res.data?.data) ? res.data.data : [];
  },

  updateConversationStatus: async (
    conversationId: string,
    status: 'ACTIVE' | 'BLOCKED',
    reason?: string
  ): Promise<any> => {
    const res = await adminAxiosClient.patch(`/chat/conversations/${conversationId}/status`, {
      status,
      reason,
    });
    return res.data?.data;
  },

  updateTicketRuling: async (
    id: string,
    payload: {
      status?: string;
      approvedRefund?: number;
      refundStage?: TicketRefundStage;
      resolutionReason?: string;
      internalNotes?: string;
    }
  ): Promise<SupportTicket> => {
    const res = await adminAxiosClient.put(`/tickets/${id}`, payload);
    return res.data?.data;
  },

  replyTicket: async (
    id: string,
    payload: {
      message: string;
      isInternalNote?: boolean;
      visibility?: TicketMessageVisibility;
    }
  ): Promise<TicketMessage> => {
    const res = await adminAxiosClient.post(`/tickets/${id}/reply`, payload);
    return res.data?.data;
  },

  // Reports, Staff, Settings, Canned Responses
  getReports: async (): Promise<SupportReportData> => {
    const res = await adminAxiosClient.get('/tickets/admin/reports');
    return res.data?.data;
  },

  getSettings: async (): Promise<SupportSettingConfig> => {
    const res = await adminAxiosClient.get('/tickets/admin/settings');
    return res.data?.data;
  },

  updateSettings: async (payload: Partial<SupportSettingConfig>): Promise<SupportSettingConfig> => {
    const res = await adminAxiosClient.put('/tickets/admin/settings', payload);
    return res.data?.data;
  },

  listStaff: async (forAssign = false): Promise<SupportStaffMember[]> => {
    const res = await adminAxiosClient.get('/tickets/admin/staff', {
      params: forAssign ? { forAssign: 'true' } : undefined,
    });
    return Array.isArray(res.data?.data) ? res.data.data : [];
  },

  createStaff: async (payload: {
    name: string;
    email: string;
    password: string;
    role: string;
    supportDepartments?: string[];
    refundApprovalLimit?: number | null;
  }): Promise<SupportStaffMember> => {
    const res = await adminAxiosClient.post('/tickets/admin/staff', payload);
    return res.data?.data;
  },

  updateStaff: async (
    id: string,
    payload: {
      name?: string;
      role?: string;
      status?: string;
      password?: string;
      supportDepartments?: string[];
      refundApprovalLimit?: number | null;
    }
  ): Promise<SupportStaffMember> => {
    const res = await adminAxiosClient.patch(`/tickets/admin/staff/${id}`, payload);
    return res.data?.data;
  },

  listCannedResponses: async (): Promise<SupportCannedResponseItem[]> => {
    const res = await adminAxiosClient.get('/tickets/admin/canned-responses');
    return Array.isArray(res.data?.data) ? res.data.data : [];
  },

  createCannedResponse: async (payload: {
    title: string;
    shortcut?: string;
    content: string;
    department?: string | null;
  }): Promise<SupportCannedResponseItem> => {
    const res = await adminAxiosClient.post('/tickets/admin/canned-responses', payload);
    return res.data?.data;
  },

  deleteCannedResponse: async (id: string): Promise<void> => {
    await adminAxiosClient.delete(`/tickets/admin/canned-responses/${id}`);
  },
};
