import { adminAxiosClient } from '../../shared/api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../shared/api/adminEndpoints';
import { Company, CompanyStatus } from '@toursales/types';

export const companiesApi = {
  getCompanies: async (status?: CompanyStatus | string): Promise<Company[]> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.COMPANIES.LIST, {
      params: status && status !== 'ALL' ? { status } : undefined,
    });
    const raw = res.data?.data ?? res.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.companies)) return raw.companies;
    return [];
  },

  getCompanyById: async (id: string): Promise<Company> => {
    const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.COMPANIES.DETAIL(id));
    return res.data?.data ?? res.data;
  },

  updateStatus: async (id: string, status: CompanyStatus | string, reason?: string): Promise<Company> => {
    const res = await adminAxiosClient.patch(ADMIN_ENDPOINTS.COMPANIES.UPDATE_STATUS(id), {
      status,
      reason,
    });
    return res.data?.data ?? res.data;
  },

  exportCompanies: async (): Promise<Blob> => {
    const res = await adminAxiosClient.get(`${ADMIN_ENDPOINTS.COMPANIES.LIST}/export`, {
      responseType: 'blob',
    });
    return res.data;
  },
};
