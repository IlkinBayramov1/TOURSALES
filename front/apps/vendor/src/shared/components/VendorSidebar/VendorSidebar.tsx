import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Compass,
  Users,
  Wallet,
  CreditCard,
  ShieldCheck,
  Megaphone,
  Key,
  Building2,
  UserCheck,
  Building,
  BedDouble,
  MessageSquare,
  LifeBuoy,
  Briefcase,
  BarChart3,
  LogOut,
  ChevronRight,
  ExternalLink,
  X
} from 'lucide-react';
import { Badge, resolveMediaUrl } from '@toursales/ui';
import { useVendorAuth, AgencyRole } from '../../context/VendorAuthContext';
import { useVendorNotifications } from '../../context/VendorNotificationContext';
import './VendorSidebar.css';

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
  allowedRoles: AgencyRole[];
  badge?: number;
}

interface VendorSidebarProps {
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

const CUSTOMER_WEB_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';

export const VendorSidebar: React.FC<VendorSidebarProps> = ({
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const { company, logout, activeAgencyRole, simulationRole } = useVendorAuth();
  const { unreadChatCount } = useVendorNotifications();

  const navItems: NavItem[] = [
    { to: '/', label: 'İdarə Paneli', icon: <LayoutDashboard size={18} strokeWidth={1.75} />, end: true, allowedRoles: ['OWNER', 'MANAGER', 'ACCOUNTANT'] },
    { to: '/guide', label: 'Bələdçi Portalı', icon: <UserCheck size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER', 'GUIDE'] },
    { to: '/bookings', label: 'Sifarişlər & Minik', icon: <Users size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER', 'ACCOUNTANT', 'GUIDE'] },
    { to: '/tours', label: 'Turların İdarəsi', icon: <Compass size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER', 'ACCOUNTANT'] },
    { to: '/tenders', label: 'Tender Masası (Fərdi)', icon: <Briefcase size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER'] },
    { to: '/hotels', label: 'Otellər & Otaqlar', icon: <Building size={18} strokeWidth={1.75} />, end: true, allowedRoles: ['OWNER', 'MANAGER'] },
    { to: '/hotels/bookings', label: 'Otel Qonaqları', icon: <BedDouble size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER'] },
    { to: '/chat', label: 'Müştəri Çatı', icon: <MessageSquare size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER'], badge: unreadChatCount },
    { to: '/tickets', label: 'Dəstək Biletləri', icon: <LifeBuoy size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER'] },
    { to: '/analytics', label: 'Dərin Analitika & Yield', icon: <BarChart3 size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER', 'ACCOUNTANT'] },
    { to: '/finance', label: 'Maliyyə & Balans', icon: <Wallet size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'ACCOUNTANT'] },
    { to: '/subscription', label: 'Abunəlik Planı', icon: <CreditCard size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'ACCOUNTANT'] },
    { to: '/team', label: 'Komanda & Girişlər', icon: <ShieldCheck size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER'] },
    { to: '/ads', label: 'Reklam Kampaniyaları', icon: <Megaphone size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER'] },
    { to: '/api-keys', label: 'API Açar İdarəsi', icon: <Key size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER'] },
    { to: '/profile', label: 'Şirkət Profili', icon: <Building2 size={18} strokeWidth={1.75} />, allowedRoles: ['OWNER', 'MANAGER', 'ACCOUNTANT'] },
  ];

  const visibleNavItems = navItems.filter((item) =>
    item.allowedRoles.includes(activeAgencyRole)
  );

  const getRoleLabel = (role: AgencyRole) => {
    switch (role) {
      case 'OWNER': return 'Rəhbər';
      case 'MANAGER': return 'Menecer';
      case 'ACCOUNTANT': return 'Mühasib';
      case 'GUIDE': return 'Bələdçi';
      default: return role;
    }
  };

  const isCompanyActive = (company?.status || '').toLowerCase() === 'active';

  return (
    <>
      {isMobileOpen && (
        <div
          className="vendor-sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside className={`vendor-sidebar ${isMobileOpen ? 'mobile-open' : ''}`}>
        <div className="vendor-sidebar-brand">
          <div className="vendor-brand-title">
            <span>TOURSALES</span>
            <div className="vendor-brand-right">
              <Badge variant="warning" pill>
                PARTNER
              </Badge>
              {onCloseMobile && (
                <button
                  type="button"
                  className="vendor-sidebar-close-btn"
                  onClick={onCloseMobile}
                  aria-label="Menyunu bağla"
                >
                  <X size={18} strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
          <p className="vendor-brand-sub">Turizm Şirkəti İdarəetmə Mərkəzi</p>
        </div>

        <div className="vendor-company-card">
          <div className="vendor-company-avatar">
            {company?.logoUrl ? (
              <img src={resolveMediaUrl(company.logoUrl)} alt={company.name} />
            ) : (
              <Building2 size={22} strokeWidth={1.75} />
            )}
          </div>
          <div className="vendor-company-meta">
            <h4 className="vendor-company-name">{company?.name || 'Agentlik Adı'}</h4>
            <div className="vendor-company-status-row">
              <span className="vendor-company-status">
                <span className="vendor-status-dot" />
                {isCompanyActive ? 'Təsdiqlənmiş Tərəfdaş' : 'Aktiv Portal'}
              </span>
              <span className={`vendor-sidebar-role-badge ${simulationRole ? 'simulated' : ''}`}>
                {simulationRole ? `Simulyasiya: ${getRoleLabel(simulationRole)}` : getRoleLabel(activeAgencyRole)}
              </span>
            </div>
          </div>
        </div>

        <nav className="vendor-nav-menu">
          {visibleNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => onCloseMobile?.()}
              className={({ isActive }) =>
                `vendor-nav-link ${isActive ? 'active' : ''}`
              }
            >
              <span className="vendor-nav-icon">{item.icon}</span>
              <span className="vendor-nav-text">{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span className="vendor-nav-badge">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
              <ChevronRight size={15} strokeWidth={1.75} className="vendor-nav-arrow" />
            </NavLink>
          ))}
        </nav>

        <div className="vendor-sidebar-footer">
          <a
            href={CUSTOMER_WEB_URL}
            target="_blank"
            rel="noreferrer"
            className="vendor-portal-switch"
          >
            <span>Müştəri Saytına Get</span>
            <ExternalLink size={14} strokeWidth={1.75} />
          </a>

          <button
            type="button"
            onClick={logout}
            className="vendor-logout-button"
          >
            <LogOut size={16} strokeWidth={1.75} />
            <span>Çıxış</span>
          </button>
        </div>
      </aside>
    </>
  );
};
