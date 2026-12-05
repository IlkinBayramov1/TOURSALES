import React, { useState } from 'react';
import { Search, QrCode, Bell, Plus, Menu } from 'lucide-react';
import { Button } from '@toursales/ui';
import { useVendorAuth } from '../../context/VendorAuthContext';
import { useNavigate } from 'react-router-dom';
import './VendorHeader.css';

interface VendorHeaderProps {
  onOpenScanner?: () => void;
  onOpenMobileMenu?: () => void;
}

export const VendorHeader: React.FC<VendorHeaderProps> = ({ onOpenScanner, onOpenMobileMenu }) => {
  const { user, company, activeAgencyRole, simulationRole } = useVendorAuth();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'OWNER': return 'Şirkət Rəhbəri';
      case 'MANAGER': return 'Menecer';
      case 'ACCOUNTANT': return 'Mühasib';
      case 'GUIDE': return 'Bələdçi';
      default: return role;
    }
  };

  const canCreateTour = activeAgencyRole === 'OWNER' || activeAgencyRole === 'MANAGER';
  const canOpenProfile = activeAgencyRole !== 'GUIDE';

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && searchTerm.trim()) {
      navigate(`/bookings?search=${encodeURIComponent(searchTerm.trim())}`);
    }
  };

  return (
    <header className="vendor-header">
      <div className="vendor-header-left">
        {onOpenMobileMenu && (
          <button
            type="button"
            className="vendor-mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Naviqasiya menyusunu aç"
          >
            <Menu size={20} strokeWidth={1.75} />
          </button>
        )}

        <div className="vendor-header-search">
          <Search size={16} strokeWidth={1.75} className="vendor-search-icon" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Sifariş, sərnişin və ya kod axtar (Enter)..."
            className="vendor-search-input"
          />
        </div>
      </div>

      <div className="vendor-header-right">
        {canCreateTour && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => navigate('/tours/create')}
            className="vendor-quick-create-btn"
          >
            <Plus size={15} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <span>Yeni Tur</span>
          </Button>
        )}

        {onOpenScanner && (
          <Button
            variant="primary"
            size="sm"
            onClick={onOpenScanner}
            className="vendor-quick-scan-btn"
          >
            <QrCode size={15} strokeWidth={1.75} style={{ flexShrink: 0 }} />
            <span>QR Skaner / Minik</span>
          </Button>
        )}

        {canCreateTour && (
          <button
            type="button"
            className="vendor-header-icon-btn"
            title="Dəstək Biletləri"
            onClick={() => navigate('/tickets')}
          >
            <Bell size={18} strokeWidth={1.75} />
          </button>
        )}

        <div className="vendor-header-divider" />

        <div
          className={`vendor-header-user ${canOpenProfile ? '' : 'non-clickable'}`}
          onClick={() => {
            if (canOpenProfile) navigate('/profile');
          }}
        >
          <div className="vendor-user-avatar">
            {user?.name ? user.name.slice(0, 2).toUpperCase() : 'VN'}
          </div>
          <div className="vendor-user-meta">
            <span className="vendor-user-name">{user?.name || company?.name || 'İstifadəçi'}</span>
            <span className="vendor-user-role">
              {simulationRole ? `${getRoleLabel(simulationRole)} (Simulyasiya)` : getRoleLabel(activeAgencyRole)}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
