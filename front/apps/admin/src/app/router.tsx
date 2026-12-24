import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { AdminLayout } from './AdminLayout';
import { useAdminAuth } from '../shared/context/AdminAuthContext';

// Auth
import { AdminLoginPage } from '../modules/auth/pages/AdminLoginPage/AdminLoginPage';

// Dashboard
import { AdminDashboardPage } from '../modules/dashboard/pages/AdminDashboardPage/AdminDashboardPage';

// Companies
import { CompaniesListPage } from '../modules/companies/pages/CompaniesListPage/CompaniesListPage';
import { CompanyDetailPage } from '../modules/companies/pages/CompanyDetailPage/CompanyDetailPage';

// Subscriptions
import { SubscriptionPlansPage } from '../modules/subscriptions/pages/SubscriptionPlansPage/SubscriptionPlansPage';

// Finance & Payouts Audit
import { FinanceAuditPage } from '../modules/finance-audit/pages/FinanceAuditPage/FinanceAuditPage';

// Audit Logs
import { AuditLogsPage } from '../modules/audit-logs/pages/AuditLogsPage/AuditLogsPage';

// CMS
import { CmsManagePage } from '../modules/cms-manage/pages/CmsManagePage/CmsManagePage';

// Arbitration & Disputes (Support Center)
import { DisputesArbitrationPage } from '../modules/disputes/pages/DisputesArbitrationPage/DisputesArbitrationPage';

// Users & Moderation (Faza 6)
import { UsersManagePage } from '../modules/users/pages/UsersManagePage/UsersManagePage';
import { UserDetailPage } from '../modules/users/pages/UserDetailPage/UserDetailPage';
import { ModerationPage } from '../modules/moderation/pages/ModerationPage/ModerationPage';
import { AdminTourDetailPage } from '../modules/moderation/pages/AdminTourDetailPage/AdminTourDetailPage';

// Custom Tours & Conversations Oversight
import { CustomToursOversightPage } from '../modules/custom-tours/pages/CustomToursOversightPage/CustomToursOversightPage';
import { ChatMonitorPage } from '../modules/conversations/pages/ChatMonitorPage/ChatMonitorPage';

const SuperAdminOnly: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isSuperAdmin } = useAdminAuth();
  if (!isSuperAdmin) {
    return <Navigate to="/disputes" replace />;
  }
  return children;
};

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <AdminLoginPage />,
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          {
            path: '/',
            element: <SuperAdminOnly><AdminDashboardPage /></SuperAdminOnly>,
          },
          {
            path: '/companies',
            element: <SuperAdminOnly><CompaniesListPage /></SuperAdminOnly>,
          },
          {
            path: '/companies/:id',
            element: <SuperAdminOnly><CompanyDetailPage /></SuperAdminOnly>,
          },
          {
            path: '/users',
            element: <SuperAdminOnly><UsersManagePage /></SuperAdminOnly>,
          },
          {
            path: '/users/:id',
            element: <SuperAdminOnly><UserDetailPage /></SuperAdminOnly>,
          },
          {
            path: '/moderation',
            element: <SuperAdminOnly><ModerationPage /></SuperAdminOnly>,
          },
          {
            path: '/moderation/tours/:id',
            element: <SuperAdminOnly><AdminTourDetailPage /></SuperAdminOnly>,
          },
          {
            path: '/custom-tours',
            element: <SuperAdminOnly><CustomToursOversightPage /></SuperAdminOnly>,
          },
          {
            path: '/conversations',
            element: <SuperAdminOnly><ChatMonitorPage /></SuperAdminOnly>,
          },
          {
            path: '/subscriptions',
            element: <SuperAdminOnly><SubscriptionPlansPage /></SuperAdminOnly>,
          },
          {
            path: '/finance-audit',
            element: <SuperAdminOnly><FinanceAuditPage /></SuperAdminOnly>,
          },
          {
            path: '/audit-logs',
            element: <SuperAdminOnly><AuditLogsPage /></SuperAdminOnly>,
          },
          {
            path: '/cms',
            element: <SuperAdminOnly><CmsManagePage /></SuperAdminOnly>,
          },
          {
            path: '/disputes',
            element: <DisputesArbitrationPage />,
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <Navigate to="/disputes" replace />,
  },
], {
  basename: '/admin',
});
