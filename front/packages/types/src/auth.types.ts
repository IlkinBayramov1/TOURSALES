export type UserRole =
  | 'User'
  | 'Vendor'
  | 'SuperAdmin'
  | 'SupportLead'
  | 'SupportAgent'
  | 'CUSTOMER'
  | 'VENDOR'
  | 'ADMIN'
  | 'GUIDE'
  | 'ACCOUNTANT';

export interface User {
  id: string;
  email: string;
  name: string;
  phone?: string;
  phoneNumber?: string;
  role: UserRole;
  agencyRole?: string | null;
  supportDepartments?: string | string[] | null;
  refundApprovalLimit?: number | string | null;
  isTwoFactorEnabled?: boolean;
  twoFactorEnabled?: boolean;
  companyId?: string | null;
  avatarUrl?: string;
  loyaltyPoints?: number;
  loyaltyTier?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken?: string;
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken?: string;
  requiresTwoFactor?: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string;
  phoneNumber?: string;
  role?: 'User' | 'Vendor' | 'CUSTOMER' | 'VENDOR';
  companyName?: string;
  companyVoen?: string;
}

export interface TwoFactorVerifyPayload {
  userId: string;
  code: string;
}
