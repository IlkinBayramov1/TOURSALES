'use client';

import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import './ErrorBoundary.css';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught an unhandled error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="web-error-boundary-container">
          <div className="web-error-boundary-card">
            <div className="web-error-boundary-icon-wrap">
              <AlertTriangle size={36} color="#ef4444" />
            </div>
            <h2 className="web-error-boundary-title">Gözlənilməz Xəta Baş Verdi</h2>
            <p className="web-error-boundary-desc">
              Səhifə yüklənərkən xəta baş verdi. Zəhmət olmasa səhifəni yeniləyin və ya əsas səhifəyə qayıdın.
            </p>
            {this.state.error?.message && (
              <div className="web-error-boundary-debug">
                <code>{this.state.error.message}</code>
              </div>
            )}
            <div className="web-error-boundary-actions">
              <button
                type="button"
                className="web-error-boundary-btn primary"
                onClick={this.handleReload}
              >
                <RefreshCw size={16} />
                <span>Səhifəni Yenilə</span>
              </button>
              <button
                type="button"
                className="web-error-boundary-btn secondary"
                onClick={this.handleGoHome}
              >
                <Home size={16} />
                <span>Əsas Səhifəyə Qayıt</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
