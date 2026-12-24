import { vendorAxiosClient } from '../../shared/api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '../../shared/api/vendorEndpoints';

export type TeamRole = 'OWNER' | 'MANAGER' | 'ACCOUNTANT' | 'GUIDE';

export interface AgencyMember {
  id: string;
  userId: string;
  companyId: string;
  name: string;
  email: string;
  role: TeamRole;
  agencyRole?: string;
  phoneNumber?: string;
  status: string; // 'Active' | 'Suspended' | 'Invited'
  lastLoginAt?: string | null;
  createdAt: string;
  assignedToursCount?: number;
}

export interface TeamKpis {
  total: number;
  managers: number;
  accountants: number;
  guides: number;
  pendingInvites?: number;
}

export type InviteStatus = 'PENDING' | 'ACCEPTED' | 'EXPIRED' | 'REVOKED';

export interface CompanyInviteItem {
  id: string;
  companyId: string;
  email: string;
  role: TeamRole;
  agencyRole: string;
  invitedName?: string | null;
  note?: string | null;
  status: InviteStatus;
  invitedById?: string | null;
  invitedByName?: string | null;
  expiresAt: string;
  acceptedAt?: string | null;
  acceptedUserId?: string | null;
  createdAt: string;
}

export interface TeamQuotaInfo {
  planName: string;
  maxMembers: number;
  activeMembers: number;
  pendingInvites: number;
  usedSlots: number;
  remainingSlots: number;
  canUseTeamRBAC: boolean;
  rbacRestricted: boolean;
}

export interface TeamMembersResponse {
  members: AgencyMember[];
  invites?: CompanyInviteItem[];
  kpis: TeamKpis;
  quota?: TeamQuotaInfo;
}

export interface CreateInviteResponse {
  mode: 'INVITE_LINK' | 'DIRECT';
  invite?: CompanyInviteItem;
  inviteUrl?: string;
  id?: string;
}

export interface InviteVerifyResult {
  valid: boolean;
  inviteId: string;
  email: string;
  invitedName?: string;
  note?: string | null;
  role: TeamRole;
  companyId: string;
  companyName: string;
  companyLogo?: string | null;
  invitedByName?: string;
  expiresAt: string;
}

export interface RolePermissionRow {
  module: string;
  description: string;
  owner: string;
  manager: string;
  accountant: string;
  guide: string;
}

export interface TeamActivityLog {
  id: string;
  entityName: string;
  entityId: string;
  action: string;
  performedBy: string;
  details: string;
  oldValues?: string | null;
  newValues?: string | null;
  createdAt: string;
}

export const teamApi = {
  getMembers: async (): Promise<TeamMembersResponse> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TEAM.MEMBERS);
    const data = res.data?.data || res.data;
    if (Array.isArray(data)) {
      return {
        members: data,
        kpis: {
          total: data.length,
          managers: data.filter((m: any) => m.role === 'MANAGER').length,
          accountants: data.filter((m: any) => m.role === 'ACCOUNTANT').length,
          guides: data.filter((m: any) => m.role === 'GUIDE').length,
        },
      };
    }
    return data;
  },

  inviteMember: async (data: {
    email: string;
    invitedName?: string;
    note?: string;
    name?: string;
    phone?: string;
    role: string;
    password?: string;
    mode?: 'INVITE_LINK' | 'DIRECT';
  }): Promise<CreateInviteResponse> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TEAM.INVITE, data);
    return res.data?.data || res.data;
  },

  getInvites: async (): Promise<{ invites: CompanyInviteItem[]; quota?: TeamQuotaInfo }> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TEAM.INVITES);
    return res.data?.data || res.data;
  },

  resendInvite: async (
    inviteId: string
  ): Promise<{ invite: CompanyInviteItem; inviteUrl: string }> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TEAM.RESEND_INVITE(inviteId));
    return res.data?.data || res.data;
  },

  revokeInvite: async (inviteId: string): Promise<{ success: boolean; message: string }> => {
    const res = await vendorAxiosClient.delete(VENDOR_ENDPOINTS.TEAM.REVOKE_INVITE(inviteId));
    return res.data?.data || res.data;
  },

  verifyInvite: async (token: string): Promise<InviteVerifyResult> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TEAM.VERIFY_INVITE, {
      params: { token },
    });
    return res.data?.data || res.data;
  },

  acceptInvite: async (payload: {
    token: string;
    name: string;
    phone?: string;
    password: string;
  }): Promise<{ user: AgencyMember; companyName: string }> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TEAM.ACCEPT_INVITE, payload);
    return res.data?.data || res.data;
  },

  updateMember: async (
    id: string,
    data: { name?: string; phone?: string; role?: string; status?: string }
  ): Promise<AgencyMember> => {
    const res = await vendorAxiosClient.put(VENDOR_ENDPOINTS.TEAM.UPDATE(id), data);
    return res.data?.data || res.data;
  },

  resetPassword: async (
    id: string,
    password?: string
  ): Promise<{ success: boolean; message: string; tempPassword?: string }> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.TEAM.RESET_PASSWORD(id), { password });
    return res.data?.data || res.data;
  },

  toggleStatus: async (
    id: string
  ): Promise<{ success: boolean; status: string; message: string }> => {
    const res = await vendorAxiosClient.patch(VENDOR_ENDPOINTS.TEAM.TOGGLE_STATUS(id));
    return res.data?.data || res.data;
  },

  removeMember: async (memberId: string): Promise<void> => {
    await vendorAxiosClient.delete(VENDOR_ENDPOINTS.TEAM.REMOVE(memberId));
  },

  getRolesMatrix: async (): Promise<RolePermissionRow[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TEAM.ROLES);
    return res.data?.data || res.data || [];
  },

  getActivityLogs: async (query?: { action?: string; search?: string }): Promise<TeamActivityLog[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.TEAM.ACTIVITY_LOGS, { params: query });
    return res.data?.data || res.data || [];
  },
};
