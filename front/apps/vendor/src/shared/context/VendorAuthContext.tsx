import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, Company, LoginPayload, RegisterPayload } from '@toursales/types';
import { vendorAxiosClient, vendorStorage } from '../api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '../api/vendorEndpoints';
import { vendorSocketService } from '../services/vendorSocketService';

export type AgencyRole = 'OWNER' | 'MANAGER' | 'ACCOUNTANT' | 'GUIDE';

export interface VendorRegisterPayload extends RegisterPayload {
  companyName?: string;
  companyVoen?: string;
}

export type VendorLoginResult =
  | { twoFactorRequired: true; tempToken: string }
  | { twoFactorRequired: false; user: User };

interface VendorAuthContextType {
  user: User | null;
  company: Company | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  realAgencyRole: AgencyRole;
  simulationRole: AgencyRole | null;
  setSimulationRole: (role: AgencyRole | null) => void;
  activeAgencyRole: AgencyRole;
  isRoleAllowed: (allowedRoles: AgencyRole[]) => boolean;
  login: (payload: LoginPayload) => Promise<VendorLoginResult>;
  verify2FA: (tempToken: string, code: string) => Promise<User>;
  register: (payload: VendorRegisterPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshProfile: (overrideToken?: string) => Promise<User | null>;
}

const SIMULATION_ROLE_KEY = 'vendor_simulation_agency_role';
const ALLOWED_PORTAL_ROLES = ['vendor', 'superadmin'];

const isVendorPortalUser = (candidate: any): boolean => {
  const role = String(candidate?.role || '').toLowerCase();
  return ALLOWED_PORTAL_ROLES.includes(role);
};

const extractApiError = (err: any, fallback: string): string => {
  return (
    err?.response?.data?.msg ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
};

const parseAgencyRole = (value: unknown): AgencyRole => {
  const normalized = String(value || 'OWNER').toUpperCase();
  if (normalized === 'OWNER' || normalized === 'MANAGER' || normalized === 'ACCOUNTANT' || normalized === 'GUIDE') {
    return normalized;
  }
  return 'OWNER';
};

const VendorAuthContext = createContext<VendorAuthContextType | undefined>(undefined);

export const VendorAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [token, setToken] = useState<string | null>(() => vendorStorage.getToken());
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [simulationRole, setSimulationRoleState] = useState<AgencyRole | null>(() => {
    const saved = localStorage.getItem(SIMULATION_ROLE_KEY);
    if (saved && ['MANAGER', 'ACCOUNTANT', 'GUIDE'].includes(saved)) {
      return saved as AgencyRole;
    }
    return null;
  });

  const realAgencyRole: AgencyRole = parseAgencyRole((user as any)?.agencyRole);

  // Never allow simulation role for non-OWNER accounts
  useEffect(() => {
    if (user && realAgencyRole !== 'OWNER' && simulationRole !== null) {
      localStorage.removeItem(SIMULATION_ROLE_KEY);
      setSimulationRoleState(null);
    }
  }, [user, realAgencyRole, simulationRole]);

  const setSimulationRole = useCallback(
    (role: AgencyRole | null) => {
      if (realAgencyRole !== 'OWNER') {
        localStorage.removeItem(SIMULATION_ROLE_KEY);
        setSimulationRoleState(null);
        return;
      }
      if (role && role !== 'OWNER') {
        localStorage.setItem(SIMULATION_ROLE_KEY, role);
        setSimulationRoleState(role);
      } else {
        localStorage.removeItem(SIMULATION_ROLE_KEY);
        setSimulationRoleState(null);
      }
    },
    [realAgencyRole]
  );

  const activeAgencyRole: AgencyRole =
    realAgencyRole === 'OWNER' && simulationRole ? simulationRole : realAgencyRole;

  const isRoleAllowed = useCallback(
    (allowedRoles: AgencyRole[]) => allowedRoles.includes(activeAgencyRole),
    [activeAgencyRole]
  );

  const refreshProfile = useCallback(
    async (overrideToken?: string): Promise<User | null> => {
      const activeToken = overrideToken || token || vendorStorage.getToken();
      if (!activeToken) {
        return null;
      }
      try {
        const authHeader = { Authorization: `Bearer ${activeToken}` };
        const [userRes, compRes] = await Promise.allSettled([
          vendorAxiosClient.get(VENDOR_ENDPOINTS.AUTH.ME, { headers: authHeader }),
          vendorAxiosClient.get(VENDOR_ENDPOINTS.PROFILE.COMPANY, { headers: authHeader }),
        ]);

        let fetchedUser: User | null = null;
        if (userRes.status === 'fulfilled' && userRes.value.data?.data) {
          const userData = userRes.value.data.data.user || userRes.value.data.data;
          if (!isVendorPortalUser(userData)) {
            vendorStorage.clear();
            setUser(null);
            setCompany(null);
            setToken(null);
            setSimulationRoleState(null);
            return null;
          }
          fetchedUser = userData;
          setUser(userData);
        } else if (userRes.status === 'rejected') {
          const status = (userRes.reason as any)?.response?.status;
          if (status === 401 || status === 403) {
            vendorStorage.clear();
            setUser(null);
            setCompany(null);
            setToken(null);
            setSimulationRoleState(null);
          }
        }

        if (compRes.status === 'fulfilled' && compRes.value.data?.data) {
          const compData = compRes.value.data.data.company || compRes.value.data.data;
          setCompany(compData);
        }

        return fetchedUser;
      } catch {
        return null;
      }
    },
    [token]
  );

  useEffect(() => {
    const storedToken = vendorStorage.getToken();
    if (storedToken) {
      refreshProfile(storedToken).finally(() => setIsLoading(false));
    } else {
      setIsLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finalizeAuthenticatedSession = async (data: any): Promise<User> => {
    const accessToken = data?.accessToken || data?.token;
    const loggedInUser = data?.user || data;

    if (!accessToken || !loggedInUser) {
      throw new Error('Giriş cavabı natamamdır.');
    }

    if (!isVendorPortalUser(loggedInUser)) {
      throw new Error('Bu hesabın Tərəfdaş (Vendor) portalına giriş icazəsi yoxdur.');
    }

    vendorStorage.setToken(accessToken);
    if (data.refreshToken) {
      vendorStorage.setRefreshToken(data.refreshToken);
    }
    localStorage.removeItem(SIMULATION_ROLE_KEY);
    setSimulationRoleState(null);
    setToken(accessToken);
    setUser(loggedInUser);

    const hydratedUser = await refreshProfile(accessToken);
    return hydratedUser || loggedInUser;
  };

  const login = async (payload: LoginPayload): Promise<VendorLoginResult> => {
    try {
      const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.LOGIN, payload);
      const data = res.data?.data || res.data;

      if (data?.twoFactorRequired && data?.tempToken) {
        return { twoFactorRequired: true, tempToken: data.tempToken };
      }

      const loggedUser = await finalizeAuthenticatedSession(data);
      return { twoFactorRequired: false, user: loggedUser };
    } catch (apiErr: any) {
      throw new Error(extractApiError(apiErr, 'E-poçt və ya şifrə yanlışdır.'));
    }
  };

  const verify2FA = async (tempToken: string, code: string): Promise<User> => {
    try {
      const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.VERIFY_2FA, {
        tempToken,
        code: code.trim(),
      });
      const data = res.data?.data || res.data;
      return await finalizeAuthenticatedSession(data);
    } catch (apiErr: any) {
      throw new Error(extractApiError(apiErr, '2FA kodu yanlışdır və ya vaxtı bitib.'));
    }
  };

  const register = async (payload: VendorRegisterPayload): Promise<User> => {
    try {
      const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.REGISTER, {
        ...payload,
        role: 'Vendor',
      });
      const data = res.data?.data || res.data;
      return await finalizeAuthenticatedSession(data);
    } catch (apiErr: any) {
      throw new Error(extractApiError(apiErr, 'Qeydiyyat zamanı xəta baş verdi.'));
    }
  };

  const logout = async () => {
    const refreshToken = vendorStorage.getRefreshToken();
    try {
      await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.LOGOUT, {
        refreshToken: refreshToken || undefined,
      });
    } catch {
      // Best-effort logout request
    } finally {
      vendorSocketService.disconnect();
      localStorage.removeItem(SIMULATION_ROLE_KEY);
      vendorStorage.clear();
      setSimulationRoleState(null);
      setUser(null);
      setCompany(null);
      setToken(null);
      window.location.href = '/vendor/login';
    }
  };

  return (
    <VendorAuthContext.Provider
      value={{
        user,
        company,
        token,
        isAuthenticated: !!user && !!token,
        isLoading,
        realAgencyRole,
        simulationRole: realAgencyRole === 'OWNER' ? simulationRole : null,
        setSimulationRole,
        activeAgencyRole,
        isRoleAllowed,
        login,
        verify2FA,
        register,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </VendorAuthContext.Provider>
  );
};

export const useVendorAuth = (): VendorAuthContextType => {
  const context = useContext(VendorAuthContext);
  if (!context) {
    throw new Error('useVendorAuth must be used within a VendorAuthProvider');
  }
  return context;
};
