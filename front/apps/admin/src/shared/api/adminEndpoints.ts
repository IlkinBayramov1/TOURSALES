export const ADMIN_ENDPOINTS = {
  AUTH: {
    LOGIN: '/auth/login',
    VERIFY_2FA: '/auth/login/2fa',
    ME: '/auth/me',
    LOGOUT: '/auth/logout',
  },
  HEALTH: {
    READY: '/health/ready',
  },
  DASHBOARD: {
    STATS: '/superadmin/dashboard',
  },
  COMPANIES: {
    LIST: '/companies',
    DETAIL: (id: string) => `/companies/${id}`,
    UPDATE_STATUS: (id: string) => `/companies/${id}/status`,
    UPDATE_COMMISSION: (id: string) => `/companies/${id}/commission`,
  },
  SUBSCRIPTIONS: {
    PLANS: '/subscriptions/plans',
    PLAN_DETAIL: (id: string) => `/subscriptions/plans/${id}`,
    TOGGLE_PLAN_ACTIVE: (id: string) => `/subscriptions/plans/${id}/toggle-active`,
    INVOICES: '/subscriptions/admin/invoices',
    CONFIRM_PAYMENT: (paymentId: string) => `/subscriptions/payments/${paymentId}/confirm`,
    REJECT_PAYMENT: (paymentId: string) => `/subscriptions/payments/${paymentId}/reject`,
    SUBSCRIBERS: '/subscriptions/subscribers',
    ASSIGN_PLAN: '/subscriptions/admin/assign-plan',
  },
  FINANCE: {
    SUMMARY: '/finance/stats',
    LEDGER: '/finance/ledger',
    PAYOUTS: '/finance/payouts',
    TRANSACTIONS: '/finance/transactions',
    APPROVE_PAYOUT: (id: string) => `/finance/payouts/${id}/approve`,
    REJECT_PAYOUT: (id: string) => `/finance/payouts/${id}/reject`,
  },
  AUDIT_LOGS: {
    LIST: '/superadmin/audit-logs',
  },
  CMS: {
    BLOGS: '/cms/blog',
    BLOG_DETAIL: (id: string) => `/cms/blog/${id}`,
    FAQS: '/cms/faq',
    FAQ_DETAIL: (id: string) => `/cms/faq/${id}`,
    ADS: '/ads',
    AD_STATUS: (id: string) => `/ads/${id}/status`,
    AD_DETAIL: (id: string) => `/ads/${id}`,
  },
  USERS: {
    LIST: '/users',
    DETAIL: (id: string) => `/users/${id}`,
    ANONYMIZE: (id: string) => `/users/${id}/anonymize`,
  },
  TOURS: {
    LIST: '/tours',
    DETAIL: (id: string) => `/superadmin/tours/${id}`,
    UPDATE_STATUS: (id: string) => `/tours/${id}/status`,
  },
  BOOKINGS: {
    LIST: '/bookings',
    DETAIL: (id: string) => `/superadmin/bookings/${id}`,
  },
  CUSTOM_TOURS: {
    LIST: '/superadmin/custom-tours',
    DETAIL: (id: string) => `/superadmin/custom-tours/${id}`,
    UPDATE_STATUS: (id: string) => `/superadmin/custom-tours/${id}/status`,
  },
  CONVERSATIONS: {
    LIST: '/superadmin/conversations',
    MESSAGES: (conversationId: string) => `/chat/conversations/${conversationId}/messages`,
  },
};
