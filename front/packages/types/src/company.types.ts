export type CompanyStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED' | 'Pending' | 'Active' | 'Suspended';

export interface CompanySocialLinks {
  instagram?: string;
  facebook?: string;
  whatsapp?: string;
  telegram?: string;
  [key: string]: string | undefined;
}

export interface CompanyNotificationSettings {
  emailBookings?: boolean;
  emailPayouts?: boolean;
  smsAlerts?: boolean;
  marketingTips?: boolean;
  [key: string]: boolean | undefined;
}

export interface Company {
  id: string;
  name: string;
  legalName?: string;
  voen: string;
  email: string;
  phone: string;
  phoneNumber?: string;
  address?: string;
  city?: string;
  website?: string;
  description?: string;
  workingHours?: string;
  logoUrl?: string;
  coverUrl?: string;
  socialLinks?: CompanySocialLinks | string;
  bankName?: string;
  bankIban?: string;
  iban?: string;
  bankVoen?: string;
  bankCode?: string;
  swiftBic?: string;
  payoutAccount?: string;
  accountantName?: string;
  accountantPhone?: string;
  status: CompanyStatus | string;
  rating?: number;
  availableBalance?: number | string;
  pendingBalance?: number | string;
  frozenBalance?: number | string;
  frozenReason?: string | null;
  notificationSettings?: CompanyNotificationSettings | string;
  subscriptionPlanId?: string | null;
  subscriptionPlan?: SubscriptionPlan;
  plan?: any;
  commissionRate?: number; // e.g. 5%
  rejectionReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyPublic {
  id: string;
  name: string;
  legalName?: string;
  logoUrl?: string;
  coverUrl?: string;
  description?: string;
  rating: number;
  city?: string;
  address?: string;
  phoneNumber?: string;
  email?: string;
  website?: string;
  workingHours?: string;
  socialLinks?: CompanySocialLinks;
  voen?: string;
  status: string;
  isVerified?: boolean;
  activeTourCount?: number;
  tours?: any[];
  createdAt: string;
}

export interface CompanyProfileStats {
  companyId: string;
  name: string;
  rating: number;
  status: string;
  planName: string;
  activeTours: number;
  totalBookings: number;
  totalRevenue: number;
  memberSince?: string;
}

export interface PasswordChangePayload {
  currentPassword: string;
  newPassword: string;
}

export interface PlanEntitlements {
  tier?: 'STARTER' | 'PRO' | 'BUSINESS' | 'ENTERPRISE';
  adDiscountPercent: number;
  yearlyDiscountPercent?: number;
  canUseTeamRBAC: boolean;
  canUsePromos?: boolean;
  canUseTenderBoard: boolean;
  canUseYieldAnalytics: boolean;
  canExportManifest: boolean;
  canExportEQaime: boolean;
}

export interface PlanFinancials {
  monthlyPrice: number;
  yearlyDiscountPercent: number;
  yearlyPrice: number;
  sampleTicketAmount: number;
  domesticCommissionRate: number;
  foreignCommissionRate: number;
  domesticSampleCommission: number;
  domesticSampleNet: number;
  foreignSampleCommission: number;
  foreignSampleNet: number;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  monthlyPrice: number;
  currency: string;
  commissionRate: number;
  domesticCommission?: number;
  foreignCommission?: number;
  maxTours: number;
  maxMembers?: number;
  maxPromos?: number;
  maxApiKeys?: number;
  adDiscountPercent?: number;
  yearlyDiscountPercent?: number;
  canUseTeamRBAC?: boolean;
  canUsePromos?: boolean;
  canUseTenderBoard?: boolean;
  canUseYieldAnalytics?: boolean;
  canExportManifest?: boolean;
  canExportEQaime?: boolean;
  features: string[];
  isPopular?: boolean;
  entitlements?: PlanEntitlements;
  financials?: PlanFinancials;
}

export interface AgencyMember {
  id: string;
  userId: string;
  companyId: string;
  name: string;
  email: string;
  role: 'GUIDE' | 'ACCOUNTANT' | 'MANAGER';
  createdAt: string;
}

export interface ApiKey {
  id: string;
  companyId: string;
  name: string;
  keyPrefix: string;
  environment: 'LIVE' | 'TEST' | string;
  scopes?: string[];
  ipWhitelist?: string | null;
  rateLimitPerMinute?: number;
  requestCount?: number;
  status: 'Active' | 'Revoked' | string;
  createdAt: string;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
}

export interface WebhookConfig {
  id: string;
  companyId: string;
  name: string;
  url: string;
  secretKey?: string;
  events: string[];
  status: 'Active' | 'Disabled' | string;
  lastDeliveryAt?: string | null;
  lastDeliveryStatus?: string | null;
  createdAt: string;
}

export interface ApiIntegrationStats {
  totalKeys: number;
  activeLiveKeys: number;
  activeTestKeys: number;
  totalRequestsLast30Days: number;
  avgLatencyMs: number;
  activeWebhooksCount: number;
}

export interface CompanySession {
  id: string;
  ipAddress: string;
  device: string;
  userAgent?: string;
  createdAt: string;
  isCurrent: boolean;
  status: string;
}

