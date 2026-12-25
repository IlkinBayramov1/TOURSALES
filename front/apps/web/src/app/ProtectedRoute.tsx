'use client';

import React from 'react';
import { Navigate, useLocation } from '@/shared/navigation';
import { useAuth } from '../shared/context/AuthContext';
import { Spinner } from '@toursales/ui';
import { UserRole } from '@toursales/types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
}) => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <Spinner size="lg" />
      </div>
    );
  }

  if (!isAuthenticated) {
    const returnTo = `${location.pathname}${location.search || ''}`;
    const target = returnTo && returnTo !== '/'
      ? `/login?redirect=${encodeURIComponent(returnTo)}`
      : '/login';
    return <Navigate to={target} state={{ from: location }} replace />;
  }

  if (allowedRoles && user && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};
