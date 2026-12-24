import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { User, LoginPayload } from '@toursales/types';
import { adminAxiosClient, adminStorage } from '../api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../api/adminEndpoints';
import { getApiErrorMessage } from '../utils/errorUtils';

export interface LoginResult {
  twoFactorRequired?: boolean;
  tempToken?: string;
}

const ADMIN_STAFF_ROLES = ['SuperAdmin', 'SupportLead', 'SupportAgent'];

const parseDepts = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.map((d) => String(d).toUpperCase());
  if (!raw || typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((d) => String(d).toUpperCase()) : [];
  } catch {
    return [];
  }
};

interface AdminAuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isSuperAdmin: boolean;
  isSupportLead: boolean;
  isSupportAgent: boolean;
  supportDepartments: string[];
  refundApprovalLimit: number | null;
  login: (payload: LoginPayload) => Promise<LoginResult>;
  verify2FA: (tempToken: string, code: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

const SUPERADMIN_ROLE_ERROR = 'Bu panel yalnız SuperAdmin və ya Support heyəti üçündür.';

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => adminStorage.getToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchMe = async () => {
      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        const res = await adminAxiosClient.get(ADMIN_ENDPOINTS.AUTH.ME);
        const userData = res.data?.data?.user || res.data?.data || res.data;
        if (!ADMIN_STAFF_ROLES.includes(userData?.role)) {
          adminStorage.clear();
          setToken(null);
          setUser(null);
        } else {
          setUser(userData);
        }
      } catch {
        adminStorage.clear();
        setToken(null);
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchMe();
  }, [token]);

  const completeSession = (accessToken: string, refreshToken: string | undefined, loggedUser: User) => {
    if (!ADMIN_STAFF_ROLES.includes(loggedUser?.role)) {
      throw new Error(SUPERADMIN_ROLE_ERROR);
    }
    adminStorage.setToken(accessToken);
    if (refreshToken) {
      adminStorage.setRefreshToken(refreshToken);
    }
    setToken(accessToken);
    setUser(loggedUser);
  };

  const login = async (payload: LoginPayload): Promise<LoginResult> => {
    try {
      const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.AUTH.LOGIN, payload);
      const data = res.data?.data || res.data;

      if (data?.twoFactorRequired && data?.tempToken) {
        return { twoFactorRequired: true, tempToken: data.tempToken };
      }

      const accessToken = data?.accessToken || data?.token;
      const loggedUser: User = data?.user || data;

      if (!accessToken) {
        throw new Error('Giriş tokeni alınmadı.');
      }

      completeSession(accessToken, data?.refreshToken, loggedUser);
      return {};
    } catch (apiError: unknown) {
      throw new Error(getApiErrorMessage(apiError, 'E-poçt və ya şifrə yanlışdır'));
    }
  };

  const verify2FA = async (tempToken: string, code: string): Promise<User> => {
    try {
      const res = await adminAxiosClient.post(ADMIN_ENDPOINTS.AUTH.VERIFY_2FA, {
        tempToken,
        code,
      });
      const data = res.data?.data || res.data;
      const accessToken = data?.accessToken || data?.token;
      const loggedUser: User = data?.user || data;

      if (!accessToken) {
        throw new Error('2FA doğrulaması uğursuz oldu.');
      }

      completeSession(accessToken, data?.refreshToken, loggedUser);
      return loggedUser;
    } catch (apiError: unknown) {
      throw new Error(getApiErrorMessage(apiError, '2FA kodu yanlışdır'));
    }
  };

  const logout = async () => {
    try {
      const refreshToken = adminStorage.getRefreshToken();
      await adminAxiosClient.post(ADMIN_ENDPOINTS.AUTH.LOGOUT, { refreshToken });
    } catch {
      // Best-effort logout
    } finally {
      adminStorage.clear();
      setToken(null);
      setUser(null);
      window.location.href = '/admin/login';
    }
  };

  const isSuperAdmin = user?.role === 'SuperAdmin';
  const isSupportLead = user?.role === 'SupportLead';
  const isSupportAgent = user?.role === 'SupportAgent';
  const supportDepartments = useMemo(() => parseDepts(user?.supportDepartments), [user?.supportDepartments]);
  const refundApprovalLimit =
    user?.refundApprovalLimit !== null && user?.refundApprovalLimit !== undefined && user?.refundApprovalLimit !== ''
      ? Number(user.refundApprovalLimit)
      : null;

  return (
    <AdminAuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user && !!token,
        isLoading,
        isSuperAdmin,
        isSupportLead,
        isSupportAgent,
        supportDepartments,
        refundApprovalLimit,
        login,
        verify2FA,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = (): AdminAuthContextType => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within an AdminAuthProvider');
  }
  return context;
};
