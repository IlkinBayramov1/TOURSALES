import { vendorAxiosClient } from '../../shared/api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '../../shared/api/vendorEndpoints';
import { CompanyBalance, PayoutRequest, LedgerEntry, SubscriptionPlan } from '@toursales/types';

export interface VendorCompanyBalance extends CompanyBalance {
  totalTurnover?: number;
  totalCommissions?: number;
  netEarnings?: number;
  totalRefunds?: number;
  frozenBalance?: number;
  frozenReason?: string | null;
  iban?: string;
  bankName?: string;
  voen?: string;
  swiftBic?: string;
  bankCode?: string;
}

export interface PlanEntitlements {
  tier: 'STARTER' | 'PRO' | 'BUSINESS' | 'ENTERPRISE';
  adDiscountPercent: number;
  yearlyDiscountPercent?: number;
  canUseTenderBoard: boolean;
  canUseYieldAnalytics: boolean;
  canExportManifest: boolean;
  canExportEQaime: boolean;
  canUseTeamRBAC: boolean;
  canUsePromos?: boolean;
  allowInstantPayout?: boolean;
}

export interface VendorSubscriptionPlan extends SubscriptionPlan {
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
  allowInstantPayout?: boolean;
  isActive?: boolean;
  sortOrder?: number;
  description?: string;
  entitlements?: PlanEntitlements;
}

export interface CurrentSubscriptionInfo {
  companyId: string;
  companyName: string;
  planId: string | null;
  planName: string;
  monthlyPrice: number;
  billingCycle?: 'MONTHLY' | 'YEARLY';
  domesticCommission: number;
  foreignCommission: number;
  commissionRate: number;
  features: string[];
  maxTours: number;
  activeToursCount: number;
  maxMembers?: number;
  activeMembersCount?: number;
  maxPromos?: number;
  activePromosCount?: number;
  maxApiKeys?: number;
  activeApiKeysCount?: number;
  daysLeft?: number;
  autoRenewSubscription?: boolean;
  nextBillingDate?: string | null;
  availableBalance?: number;
  entitlements?: PlanEntitlements;
}

export interface SubscriptionPaymentItem {
  id: string;
  invoiceNumber: string;
  type?: 'SUBSCRIPTION' | 'WALLET_TOPUP';
  planId: string | null;
  planName: string | null;
  amount: number;
  currency: string;
  paymentDate: string;
  dueDate: string;
  status: string;
  paymentMethod: string;
  billingCycle?: string;
  period?: string;
  proofUrl?: string | null;
  paymentReference?: string | null;
  rejectedReason?: string | null;
  approvedAt?: string | null;
}

export interface SubscriptionInvoice {
  invoiceNumber: string;
  id: string;
  type?: 'SUBSCRIPTION' | 'WALLET_TOPUP';
  planName?: string | null;
  issueDate: string;
  dueDate: string;
  status: string;
  currency: string;
  proofUrl?: string | null;
  paymentReference?: string | null;
  rejectedReason?: string | null;
  approvedAt?: string | null;
  seller: {
    name: string;
    voen: string;
    address: string;
    email: string;
    phone: string;
    iban: string;
  };
  customer: {
    id: string;
    name: string;
    voen: string;
    address: string;
    email: string;
    phone: string;
    iban: string;
  };
  items: Array<{
    description: string;
    period: string;
    quantity: number;
    unitPrice: number;
    total: number;
  }>;
  subtotal: number;
  tax: number;
  total: number;
  paymentMethod: string;
}

export interface PlatformBankDetails {
  bankName: string;
  bankVoen: string;
  iban: string;
  swift: string;
  recipientName: string;
  recipientVoen: string;
  currency: string;
  supportNote?: string;
}

export interface WalletTopUpPayload {
  amount: number;
  paymentMethod: 'CARD' | 'BANK_TRANSFER';
  cardLast4?: string;
  proofUrl?: string;
  paymentReference?: string;
}

export interface WalletTopUpResponse {
  success: boolean;
  paymentId: string;
  invoiceNumber: string;
  status: 'Paid' | 'Pending' | string;
  balanceCredited: boolean;
  availableBalance: number;
  message: string;
}

export interface EscrowTourItem {
  bookingId: string;
  tourTitle: string;
  tourStartDate: string | null;
  tourEndDate: string | null;
  passengerName: string;
  amount: number;
  daysLeft: number;
  releaseDate: string;
  status: string;
}

export interface BankDetailsPayload {
  iban?: string;
  bankName?: string;
  voen?: string;
  swiftBic?: string;
  bankCode?: string;
}

export interface ExtendedLedgerEntry extends LedgerEntry {
  bookingId?: string | null;
  tourTitle?: string | null;
  passengerName?: string | null;
  passengerPhone?: string | null;
  passengerPassport?: string | null;
  amount: number;
  type: string;
  status: string;
  commission?: number;
  netAmount?: number;
}

export const vendorFinanceApi = {
  getBalance: async (): Promise<VendorCompanyBalance> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.OVERVIEW);
    return res.data?.data ?? res.data;
  },

  getPayoutRequests: async (): Promise<PayoutRequest[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.PAYOUTS);
    return res.data?.data ?? res.data ?? [];
  },

  createPayoutRequest: async (data: { amount: number; bankAccount: string }): Promise<PayoutRequest> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.FINANCE.REQUEST_PAYOUT, data);
    return res.data?.data ?? res.data;
  },

  cancelPayoutRequest: async (payoutId: string): Promise<any> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.FINANCE.CANCEL_PAYOUT(payoutId));
    return res.data?.data ?? res.data;
  },

  getEscrowDetails: async (): Promise<EscrowTourItem[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.ESCROW_DETAILS);
    return res.data?.data ?? res.data ?? [];
  },

  updateBankDetails: async (data: BankDetailsPayload): Promise<any> => {
    const res = await vendorAxiosClient.put(VENDOR_ENDPOINTS.FINANCE.BANK_DETAILS, data);
    return res.data?.data ?? res.data;
  },

  getPlatformBankDetails: async (): Promise<PlatformBankDetails> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.PLATFORM_BANK_DETAILS);
    return res.data?.data ?? res.data;
  },

  topUpWallet: async (payload: WalletTopUpPayload): Promise<WalletTopUpResponse> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.FINANCE.WALLET_TOPUP, payload);
    return res.data?.data ?? res.data;
  },

  getLedger: async (params?: { type?: string; status?: string; search?: string; startDate?: string; endDate?: string }): Promise<ExtendedLedgerEntry[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.TRANSACTIONS, { params });
    return res.data?.data ?? res.data ?? [];
  },

  downloadEQaimeXML: async (bookingId: string) => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.EQAIME(bookingId));
    const xmlContent = res.data?.data?.xml || res.data?.xml;
    if (!xmlContent) throw new Error('e-Qaimə XML məlumatı tapılmadı');
    const blob = new Blob([xmlContent], { type: 'application/xml' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `e-Qaime_${bookingId}.xml`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  downloadInvoicePdf: async (bookingId: string) => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.INVOICE_PDF(bookingId), {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Faktura_${bookingId}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  getCurrentSubscription: async (): Promise<CurrentSubscriptionInfo> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.SUBSCRIPTION.CURRENT);
    return res.data?.data ?? res.data;
  },

  getSubscriptions: async (): Promise<VendorSubscriptionPlan[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.SUBSCRIPTION.PLANS);
    const list = res.data?.data ?? res.data ?? [];
    return list.map((p: any) => {
      const domesticCommission = Number(p.domesticCommission ?? 5);
      const foreignCommission = Number(p.foreignCommission ?? 7);
      return {
        id: p.id,
        name: p.name,
        monthlyPrice: Number(p.monthlyPrice ?? 0),
        currency: p.currency ?? 'AZN',
        commissionRate: Number(p.commissionRate ?? domesticCommission),
        domesticCommission,
        foreignCommission,
        maxTours: p.maxTours ?? (p.name?.includes('Starter') ? 5 : p.name?.includes('Pro') ? 50 : -1),
        maxMembers: p.maxMembers ?? (p.name?.includes('Starter') ? 1 : p.name?.includes('Pro') ? 5 : -1),
        maxPromos: p.maxPromos ?? (p.name?.includes('Starter') ? 2 : p.name?.includes('Pro') ? 10 : -1),
        maxApiKeys: p.maxApiKeys ?? (p.name?.includes('Starter') ? 0 : p.name?.includes('Pro') ? 2 : -1),
        adDiscountPercent: p.adDiscountPercent ?? p.entitlements?.adDiscountPercent ?? 0,
        yearlyDiscountPercent: p.yearlyDiscountPercent ?? p.entitlements?.yearlyDiscountPercent ?? 20,
        canUseTeamRBAC: p.canUseTeamRBAC ?? p.entitlements?.canUseTeamRBAC,
        canUsePromos: p.canUsePromos ?? p.entitlements?.canUsePromos,
        canUseTenderBoard: p.canUseTenderBoard ?? p.entitlements?.canUseTenderBoard,
        canUseYieldAnalytics: p.canUseYieldAnalytics ?? p.entitlements?.canUseYieldAnalytics,
        canExportManifest: p.canExportManifest ?? p.entitlements?.canExportManifest,
        canExportEQaime: p.canExportEQaime ?? p.entitlements?.canExportEQaime,
        allowInstantPayout: p.allowInstantPayout ?? p.entitlements?.allowInstantPayout ?? false,
        isPopular: p.isPopular ?? (p.name?.includes('Pro') || p.name?.includes('Peşəkar')),
        isActive: p.isActive ?? true,
        sortOrder: p.sortOrder ?? 0,
        description: p.description ?? '',
        features: typeof p.features === 'string' ? JSON.parse(p.features) : (p.features ?? []),
        entitlements: p.entitlements,
        financials: p.financials,
      };
    });
  },

  changeSubscriptionPlan: async (payload: {
    planId: string;
    billingCycle?: 'MONTHLY' | 'YEARLY';
    paymentMethod?: 'BALANCE' | 'CARD' | 'BANK_TRANSFER';
    payFromBalance?: boolean;
    cardLast4?: string;
    proofUrl?: string;
    paymentReference?: string;
  } | string): Promise<any> => {
    const body = typeof payload === 'string' ? { planId: payload } : payload;
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.SUBSCRIPTION.CHANGE_PLAN, body);
    return res.data?.data ?? res.data;
  },

  getBillingHistory: async (): Promise<SubscriptionPaymentItem[]> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.SUBSCRIPTION.PAYMENTS);
    return res.data?.data ?? res.data ?? [];
  },

  getInvoiceDetails: async (paymentId: string): Promise<SubscriptionInvoice> => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.SUBSCRIPTION.INVOICE(paymentId));
    return res.data?.data ?? res.data;
  },

  uploadPaymentProof: async (
    paymentId: string,
    payload: { proofUrl: string; paymentReference?: string }
  ): Promise<any> => {
    const res = await vendorAxiosClient.patch(
      VENDOR_ENDPOINTS.SUBSCRIPTION.UPLOAD_PROOF(paymentId),
      payload
    );
    return res.data?.data ?? res.data;
  },

  cancelSubscriptionPayment: async (paymentId: string): Promise<any> => {
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.SUBSCRIPTION.CANCEL_PAYMENT(paymentId));
    return res.data?.data ?? res.data;
  },

  uploadProofFile: async (file: File): Promise<{
    url: string;
    fullUrl?: string;
    originalName?: string;
  }> => {
    const formData = new FormData();
    formData.append('file', file);
    const isStandardImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
    const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.COMMON.UPLOAD, formData, {
      params: isStandardImage ? undefined : { scope: 'chat' },
      headers: { 'Content-Type': undefined },
    });
    const data = res.data?.data ?? res.data;
    return {
      url: data?.url || data?.fullUrl || '',
      fullUrl: data?.fullUrl,
      originalName: data?.originalName || file.name,
    };
  },

  toggleAutoRenewal: async (autoRenew: boolean): Promise<any> => {
    const res = await vendorAxiosClient.patch(VENDOR_ENDPOINTS.SUBSCRIPTION.AUTO_RENEWAL, { autoRenew });
    return res.data?.data ?? res.data;
  },

  exportTransactionsExcel: async (params?: { type?: string; status?: string; startDate?: string; endDate?: string }) => {
    const res = await vendorAxiosClient.get(VENDOR_ENDPOINTS.FINANCE.EXPORT, {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Maliyye_Tarixcesi_${new Date().toISOString().slice(0, 10)}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};
