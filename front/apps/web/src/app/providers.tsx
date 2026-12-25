'use client';

import React, { Suspense } from 'react';
import { Spinner } from '@toursales/ui';
import { ThemeProvider } from '../shared/context/ThemeContext';
import { ToastProvider } from '../shared/context/ToastContext';
import { CurrencyProvider } from '../shared/context/CurrencyContext';
import { AuthProvider } from '../shared/context/AuthContext';
import { FavoritesProvider } from '../shared/context/FavoritesContext';
import { SocketProvider } from '../shared/context/SocketContext';
import { Navbar } from '../shared/components/Navbar/Navbar';
import { Footer } from '../shared/components/Footer/Footer';
import { SupportDock } from '../shared/components/SupportDock/SupportDock';
import { FloatingChatWidget } from '../modules/chat/components/FloatingChatWidget/FloatingChatWidget';
import { ErrorBoundary } from '../shared/components/ErrorBoundary/ErrorBoundary';
import { ScrollToTop } from '../shared/components/ScrollToTop/ScrollToTop';

const PageSuspenseFallback = () => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
    <Spinner size="lg" />
  </div>
);

export const Providers: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <CurrencyProvider>
          <AuthProvider>
            <FavoritesProvider>
              <SocketProvider>
                <ErrorBoundary>
                  <div className="web-app-root">
                    <Suspense fallback={null}>
                      <ScrollToTop />
                    </Suspense>
                    <Suspense fallback={<div style={{ height: 88 }} />}>
                      <Navbar />
                    </Suspense>
                    <main className="web-main-content">
                      <Suspense fallback={<PageSuspenseFallback />}>
                        {children}
                      </Suspense>
                    </main>
                    <Footer />
                    <SupportDock />
                    <Suspense fallback={null}>
                      <FloatingChatWidget hideLauncher />
                    </Suspense>
                  </div>
                </ErrorBoundary>
              </SocketProvider>
            </FavoritesProvider>
          </AuthProvider>
        </CurrencyProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};
