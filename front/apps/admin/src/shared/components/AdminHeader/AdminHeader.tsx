import React, { useEffect, useState } from 'react';
import { ExternalLink, Menu } from 'lucide-react';
import { adminAxiosClient } from '../../api/adminAxiosClient';
import { ADMIN_ENDPOINTS } from '../../api/adminEndpoints';
import './AdminHeader.css';

interface AdminHeaderProps {
  title?: string;
  subtitle?: string;
  onMenuClick?: () => void;
}

type SystemHealthState = 'checking' | 'ok' | 'error';

const WEB_PORTAL_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';
const VENDOR_PORTAL_URL = import.meta.env.VITE_VENDOR_URL || 'http://localhost:5174';

export const AdminHeader: React.FC<AdminHeaderProps> = ({
  title = 'Platforma İdarəetmə Paneli',
  subtitle,
  onMenuClick,
}) => {
  const [health, setHealth] = useState<SystemHealthState>('checking');

  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      try {
        await adminAxiosClient.get(ADMIN_ENDPOINTS.HEALTH.READY);
        if (active) setHealth('ok');
      } catch {
        if (active) setHealth('error');
      }
    };
    checkHealth();
    return () => {
      active = false;
    };
  }, []);

  const healthLabel =
    health === 'ok'
      ? 'Sistem Aktivdir'
      : health === 'checking'
      ? 'Bağlantı Yoxlanılır'
      : 'Xəta';

  return (
    <header className="admin-header">
      <div className="admin-header-left">
        {onMenuClick && (
          <button
            type="button"
            className="admin-mobile-menu-btn"
            onClick={onMenuClick}
            aria-label="Naviqasiya menyusunu aç"
          >
            <Menu size={20} strokeWidth={1.75} />
          </button>
        )}
        <div className="admin-header-titles">
          <h1 className="admin-header-title">{title}</h1>
          {subtitle && <p className="admin-header-subtitle">{subtitle}</p>}
        </div>
      </div>

      <div className="admin-header-actions">
        <div className={`system-status system-status-${health}`}>
          <span className="status-dot" />
          <span>{healthLabel}</span>
        </div>

        <a
          href={WEB_PORTAL_URL}
          target="_blank"
          rel="noreferrer"
          className="portal-link"
        >
          <span>Müştəri Portalı (Web)</span>
          <ExternalLink size={12} strokeWidth={1.75} />
        </a>

        <a
          href={VENDOR_PORTAL_URL}
          target="_blank"
          rel="noreferrer"
          className="portal-link"
        >
          <span>Agentlik Portalı (Vendor)</span>
          <ExternalLink size={12} strokeWidth={1.75} />
        </a>
      </div>
    </header>
  );
};
