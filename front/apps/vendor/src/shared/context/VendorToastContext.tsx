import React, { createContext, useCallback, useContext, useState } from 'react';
import { Toast } from '@toursales/ui';
import './VendorToastContext.css';

export type VendorToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  type: VendorToastType;
  title?: string;
  message: string;
}

interface VendorToastContextType {
  showToast: (message: string, type?: VendorToastType, title?: string, durationMs?: number) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
}

const VendorToastContext = createContext<VendorToastContextType | undefined>(undefined);

export const VendorToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: VendorToastType = 'info', title?: string, durationMs = 4500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message }]);
      if (durationMs > 0) {
        window.setTimeout(() => dismiss(id), durationMs);
      }
    },
    [dismiss]
  );

  const success = useCallback((message: string, title?: string) => showToast(message, 'success', title), [showToast]);
  const error = useCallback((message: string, title?: string) => showToast(message, 'error', title, 6000), [showToast]);
  const warning = useCallback((message: string, title?: string) => showToast(message, 'warning', title, 5000), [showToast]);
  const info = useCallback((message: string, title?: string) => showToast(message, 'info', title), [showToast]);

  return (
    <VendorToastContext.Provider value={{ showToast, success, error, warning, info }}>
      {children}
      {toasts.length > 0 && (
        <div className="vendor-toast-stack" aria-live="polite">
          {toasts.map((item) => (
            <Toast
              key={item.id}
              id={item.id}
              type={item.type}
              title={item.title}
              message={item.message}
              onDismiss={dismiss}
            />
          ))}
        </div>
      )}
    </VendorToastContext.Provider>
  );
};

export const useVendorToast = (): VendorToastContextType => {
  const ctx = useContext(VendorToastContext);
  if (!ctx) {
    throw new Error('useVendorToast must be used within VendorToastProvider');
  }
  return ctx;
};
