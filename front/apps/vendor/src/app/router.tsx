import React from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { VendorLayout } from './VendorLayout';
import { RoleGuard } from './RoleGuard';
import { useVendorAuth } from '../shared/context/VendorAuthContext';

// Auth Pages
import { LoginPage } from '../modules/auth/pages/LoginPage/LoginPage';
import { RegisterPage } from '../modules/auth/pages/RegisterPage/RegisterPage';
import { AcceptInvitePage } from '../modules/team-rbac/pages/AcceptInvitePage/AcceptInvitePage';

// Dashboard
import { DashboardPage } from '../modules/dashboard/pages/DashboardPage/DashboardPage';

// Tour Management
import { TourListPage } from '../modules/tour-manage/pages/TourListPage/TourListPage';
import { CreateTourPage } from '../modules/tour-manage/pages/CreateTourPage/CreateTourPage';
import { EditTourPage } from '../modules/tour-manage/pages/EditTourPage/EditTourPage';

// Bookings & Passengers
import { VendorBookingsPage } from '../modules/bookings/pages/VendorBookingsPage/VendorBookingsPage';
import { BookingDetailPage } from '../modules/bookings/pages/BookingDetailPage/BookingDetailPage';

// Finance & Subscriptions
import { VendorFinancePage } from '../modules/finance/pages/VendorFinancePage/VendorFinancePage';
import { SubscriptionPage } from '../modules/finance/pages/SubscriptionPage/SubscriptionPage';

// Team & RBAC
import { TeamPage } from '../modules/team-rbac/pages/TeamPage/TeamPage';

// Ads
import { AdsDashboardPage } from '../modules/ads/pages/AdsDashboardPage/AdsDashboardPage';

// Boarding & Guide Manifest
import { GuideManifestPage } from '../modules/guide-portal/pages/GuideManifestPage/GuideManifestPage';

// Profile
import { VendorProfilePage } from '../modules/profile/pages/VendorProfilePage/VendorProfilePage';

// Support & Live Chat (Faza 4)
import { VendorChatPage } from '../modules/support-chat/pages/VendorChatPage/VendorChatPage';
import { VendorTicketsPage } from '../modules/support-chat/pages/VendorTicketsPage/VendorTicketsPage';
import { VendorCreateTicketPage } from '../modules/support-chat/pages/VendorTicketsPage/VendorCreateTicketPage';
import { VendorTicketDetailsPage } from '../modules/support-chat/pages/VendorTicketsPage/VendorTicketDetailsPage';

const GuideHomeRedirect: React.FC = () => {
  const { activeAgencyRole } = useVendorAuth();
  return <Navigate to={activeAgencyRole === 'GUIDE' ? '/boarding' : '/'} replace />;
};

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />
  },
  {
    path: '/register',
    element: <RegisterPage />
  },
  {
    path: '/join',
    element: <AcceptInvitePage />
  },
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <VendorLayout />,
        children: [
          {
            path: '/',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <DashboardPage />
              </RoleGuard>
            )
          },
          {
            path: '/chat',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER']}>
                <VendorChatPage />
              </RoleGuard>
            )
          },
          {
            path: '/tickets',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <VendorTicketsPage />
              </RoleGuard>
            )
          },
          {
            path: '/tickets/new',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <VendorCreateTicketPage />
              </RoleGuard>
            )
          },
          {
            path: '/tickets/:id',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <VendorTicketDetailsPage />
              </RoleGuard>
            )
          },
          {
            path: '/analytics',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <Navigate to="/?tab=analytics" replace />
              </RoleGuard>
            )
          },
          {
            path: '/tours',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <TourListPage />
              </RoleGuard>
            )
          },
          {
            path: '/tours/create',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER']}>
                <CreateTourPage />
              </RoleGuard>
            )
          },
          {
            path: '/tours/edit/:id',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER']}>
                <EditTourPage />
              </RoleGuard>
            )
          },
          {
            path: '/bookings',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT', 'GUIDE']}>
                <VendorBookingsPage />
              </RoleGuard>
            )
          },
          {
            path: '/bookings/:id',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT', 'GUIDE']}>
                <BookingDetailPage />
              </RoleGuard>
            )
          },
          {
            path: '/finance',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'ACCOUNTANT']}>
                <VendorFinancePage />
              </RoleGuard>
            )
          },
          {
            path: '/subscription',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'ACCOUNTANT']}>
                <SubscriptionPage />
              </RoleGuard>
            )
          },
          {
            path: '/team',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER']}>
                <TeamPage />
              </RoleGuard>
            )
          },
          {
            path: '/ads',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER']}>
                <AdsDashboardPage />
              </RoleGuard>
            )
          },
          {
            path: '/profile',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'ACCOUNTANT']}>
                <VendorProfilePage />
              </RoleGuard>
            )
          },
          {
            path: '/boarding',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'GUIDE']}>
                <GuideManifestPage />
              </RoleGuard>
            )
          },
          {
            path: '/guide',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'GUIDE']}>
                <Navigate to="/boarding" replace />
              </RoleGuard>
            )
          },
          {
            path: '/guide/manifest/:tourId',
            element: (
              <RoleGuard allowedRoles={['OWNER', 'MANAGER', 'GUIDE']}>
                <GuideManifestPage />
              </RoleGuard>
            )
          }
        ]
      }
    ]
  },
  {
    path: '*',
    element: <GuideHomeRedirect />
  }
], {
  basename: '/vendor'
});
