import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Scale,
  ShieldAlert,
  FileText,
  LifeBuoy,
  Users,
  Compass,
  Briefcase,
  MessageSquare,
  LogOut,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../../context/AdminAuthContext';
import './AdminSidebar.css';

interface AdminSidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const AdminSidebar: React.FC<AdminSidebarProps> = ({ isOpen = false, onClose }) => {
  const { user, logout, isSuperAdmin, isSupportLead } = useAdminAuth();

  const allNavItems = [
    { to: '/', label: 'İdarə Paneli', icon: <LayoutDashboard size={18} strokeWidth={1.75} />, end: true, supportVisible: false },
    { to: '/companies', label: 'Turizm Agentlikləri', icon: <Building2 size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/users', label: 'İstifadəçilər', icon: <Users size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/moderation', label: 'Turlar & Rezervasiya', icon: <Compass size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/custom-tours', label: 'Fərdi Turlar & Tenderlər', icon: <Briefcase size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/conversations', label: 'Mesajlaşma Nəzarəti', icon: <MessageSquare size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/subscriptions', label: 'Abunəlik Planları', icon: <CreditCard size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/finance-audit', label: 'Maliyyə & Çıxarışlar', icon: <Scale size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/disputes', label: 'Support Mərkəzi', icon: <LifeBuoy size={18} strokeWidth={1.75} />, supportVisible: true },
    { to: '/audit-logs', label: 'Təhlükəsizlik & Audit', icon: <ShieldAlert size={18} strokeWidth={1.75} />, supportVisible: false },
    { to: '/cms', label: 'CMS Məzmun İdarəsi', icon: <FileText size={18} strokeWidth={1.75} />, supportVisible: false },
  ];

  const navItems = isSuperAdmin ? allNavItems : allNavItems.filter((item) => item.supportVisible);
  const roleBadgeLabel = isSuperAdmin ? 'SUPERADMIN' : isSupportLead ? 'SUPPORT RƏHBƏRİ' : 'SUPPORT İŞÇİSİ';
  const roleSubtitle = isSuperAdmin ? 'Sistem Administratoru' : isSupportLead ? 'Support Komanda Rəhbəri' : 'Support Mütəxəssisi';

  return (
    <>
      {isOpen && (
        <div
          className="admin-sidebar-backdrop"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside className={`admin-sidebar ${isOpen ? 'open' : ''}`}>
        <div className="admin-sidebar-brand">
          <div className="admin-brand-row">
            <div className="admin-brand-title">
              <span>TOURSALES</span>
              <span className="admin-role-pill">{roleBadgeLabel}</span>
            </div>
            {onClose && (
              <button
                type="button"
                className="admin-sidebar-close"
                onClick={onClose}
                aria-label="Menyunu bağla"
              >
                <X size={18} strokeWidth={1.75} />
              </button>
            )}
          </div>
          <span className="admin-brand-sub">Platforma Nəzarət Mərkəzi</span>
        </div>

        <nav className="admin-nav-menu">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className={({ isActive }) =>
                `admin-nav-link ${isActive ? 'active' : ''}`
              }
            >
              <span className="admin-nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar-footer">
          <div className="admin-user-info">
            <div className="admin-avatar">
              <ShieldCheck size={18} strokeWidth={1.75} />
            </div>
            <div className="admin-user-details">
              <span className="admin-user-name">{user?.name || 'Admin'}</span>
              <span className="admin-user-role">{roleSubtitle}</span>
            </div>
          </div>

          <button type="button" onClick={logout} className="admin-logout-btn">
            <LogOut size={15} strokeWidth={1.75} />
            <span>Sistemdən Çıxış</span>
          </button>
        </div>
      </aside>
    </>
  );
};
