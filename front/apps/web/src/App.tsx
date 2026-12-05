import React from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from './shared/context/ThemeContext';
import { CurrencyProvider } from './shared/context/CurrencyContext';
import { AuthProvider } from './shared/context/AuthContext';
import { FavoritesProvider } from './shared/context/FavoritesContext';
import { SocketProvider } from './shared/context/SocketContext';
import { ToastProvider } from './shared/context/ToastContext';
import { Navbar } from './shared/components/Navbar/Navbar';
import { Footer } from './shared/components/Footer/Footer';
import { SupportDock } from './shared/components/SupportDock/SupportDock';
import { FloatingChatWidget } from './modules/chat/components/FloatingChatWidget/FloatingChatWidget';
import { ErrorBoundary } from './shared/components/ErrorBoundary/ErrorBoundary';
import { ScrollToTop } from './shared/components/ScrollToTop/ScrollToTop';
import { AppRoutes } from './app/router';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <ThemeProvider>
        <ToastProvider>
          <CurrencyProvider>
            <AuthProvider>
              <FavoritesProvider>
                <SocketProvider>
                  <ErrorBoundary>
                    <div className="web-app-root">
                      <Navbar />
                      <main className="web-main-content">
                        <AppRoutes />
                      </main>
                      <Footer />
                      <SupportDock />
                      <FloatingChatWidget hideLauncher />
                    </div>
                  </ErrorBoundary>
                </SocketProvider>
              </FavoritesProvider>
            </AuthProvider>
          </CurrencyProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
};

export default App;
