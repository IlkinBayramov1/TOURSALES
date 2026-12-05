import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Toast } from '@toursales/ui';

export type AdminToastType = 'success' | 'error' | 'warning' | 'info';

export interface AdminToastItem {
  id: string;
  type: AdminToastType;
  title?: string;
  message: string;
  duration?: number;
}

interface AdminToastContextValue {
  showToast: (toast: Omit<AdminToastItem, 'id'>) => void;
  success: (message: string, title?: string) => void;
  error: (message: string, title?: string) => void;
  warning: (message: string, title?: string) => void;
  info: (message: string, title?: string) => void;
  dismissToast: (id: string) => void;
}

const AdminToastContext = createContext<AdminToastContextValue | undefined>(undefined);

export const AdminToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<AdminToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ type, title, message, duration = 4500 }: Omit<AdminToastItem, 'id'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message, duration }]);

      if (duration > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, duration);
        timersRef.current.set(id, timer);
      }
    },
    [dismissToast]
  );

  const value = useMemo<AdminToastContextValue>(
    () => ({
      showToast,
      dismissToast,
      success: (message, title) => showToast({ type: 'success', message, title }),
      error: (message, title) => showToast({ type: 'error', message, title }),
      warning: (message, title) => showToast({ type: 'warning', message, title }),
      info: (message, title) => showToast({ type: 'info', message, title }),
    }),
    [showToast, dismissToast]
  );

  return (
    <AdminToastContext.Provider value={value}>
      {children}
      {toasts.length > 0 && (
        <div className="ui-toast-container" aria-label="Sistem bildirişləri">
          {toasts.map((t) => (
            <Toast
              key={t.id}
              id={t.id}
              type={t.type}
              title={t.title}
              message={t.message}
              onDismiss={dismissToast}
            />
          ))}
        </div>
      )}
    </AdminToastContext.Provider>
  );
};

export const useAdminToast = (): AdminToastContextValue => {
  const ctx = useContext(AdminToastContext);
  if (!ctx) {
    throw new Error('useAdminToast must be used within an AdminToastProvider');
  }
  return ctx;
};
