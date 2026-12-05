import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';

export interface AuditLog {
  id: string;
  userId?: string;
  userName?: string;
  userRole?: string;
  action: string;
  entity: string;
  entityId?: string;
  ipAddress?: string;
  details?: Record<string, any>;
  createdAt: string;
}

export const auditLogsApi = {
  getLogs: async (params?: { entity?: string; action?: string }): Promise<AuditLog[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.AUDIT_LOGS.LIST, { params });
    const raw = res.data?.data ?? res.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.logs)) return raw.logs;
    if (Array.isArray(raw?.items)) return raw.items;
    return [];
  },
};
