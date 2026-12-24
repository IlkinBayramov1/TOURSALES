import React, { useEffect, useRef, useState } from 'react';
import { Search, QrCode, Bell, Plus, Menu, MessageSquare, LifeBuoy, ChevronRight } from 'lucide-react';
import { Button } from '@toursales/ui';
import { useVendorAuth } from '../../context/VendorAuthContext';
import { useVendorNotifications } from '../../context/VendorNotificationContext';
import { useNavigate } from 'react-router-dom';
import './VendorHeader.css';

interface VendorHeaderProps {
  onOpenScanner?: () => void;
  onOpenMobileMenu?: () => void;
}

export const VendorHeader: React.FC<VendorHeaderProps> = ({ onOpenScanner, onOpenMobileMenu }) => {
  const { user, company, activeAgencyRole, simulationRole } = useVendorAuth();
  const {
    unreadChatCount,
    openTicketsCount,
    totalNotificationsCount,
    recentUnreadConversations,
    openTickets,
  } = useVendorNotifications();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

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
  const canUseBoarding = ['OWNER', 'MANAGER', 'GUIDE'].includes(activeAgencyRole);
  const canViewNotifications =
    activeAgencyRole === 'OWNER' ||
    activeAgencyRole === 'MANAGER' ||
    activeAgencyRole === 'ACCOUNTANT';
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

        {onOpenScanner && canUseBoarding && (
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

        {canViewNotifications && (
          <div className="vendor-notif-wrapper" ref={notifRef}>
            <button
              type="button"
              className={`vendor-header-icon-btn ${isNotifOpen ? 'active' : ''}`}
              title="Bildirişlər"
              aria-label="Bildirişlər"
              aria-expanded={isNotifOpen}
              onClick={() => setIsNotifOpen((prev) => !prev)}
            >
              <Bell size={18} strokeWidth={1.75} />
              {totalNotificationsCount > 0 && (
                <span className="vendor-notification-badge">
                  {totalNotificationsCount > 99 ? '99+' : totalNotificationsCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="vendor-notif-popover" role="dialog" aria-label="Bildirişlər">
                <div className="vendor-notif-popover-header">
                  <span className="vendor-notif-popover-title">Bildirişlər</span>
                  {totalNotificationsCount > 0 && (
                    <span className="vendor-notif-summary-pill">
                      {totalNotificationsCount} aktiv
                    </span>
                  )}
                </div>

                <div className="vendor-notif-popover-body">
                  {recentUnreadConversations.length === 0 && openTickets.length === 0 ? (
                    <div className="vendor-notif-empty">
                      Yeni bildiriş yoxdur
                    </div>
                  ) : (
                    <>
                      {recentUnreadConversations.length > 0 && (
                        <div className="vendor-notif-section">
                          <div className="vendor-notif-section-header">
                            <span>
                              <MessageSquare size={13} /> Oxunmamış Müştəri Mesajları ({unreadChatCount})
                            </span>
                            <button
                              type="button"
                              className="vendor-notif-see-all"
                              onClick={() => {
                                setIsNotifOpen(false);
                                navigate('/chat');
                              }}
                            >
                              Hamısı
                            </button>
                          </div>
                          <div className="vendor-notif-list">
                            {recentUnreadConversations.map((conv) => (
                              <button
                                key={conv.id}
                                type="button"
                                className="vendor-notif-item"
                                onClick={() => {
                                  setIsNotifOpen(false);
                                  navigate(`/chat?conversationId=${conv.id}`);
                                }}
                              >
                                <div className="vendor-notif-item-avatar">
                                  {conv.user?.name ? conv.user.name.charAt(0).toUpperCase() : 'M'}
                                </div>
                                <div className="vendor-notif-item-content">
                                  <div className="vendor-notif-item-top">
                                    <span className="vendor-notif-item-name">
                                      {conv.user?.name || 'Müştəri'}
                                    </span>
                                    <span className="vendor-notif-item-count">
                                      {conv.unreadCountVendor}
                                    </span>
                                  </div>
                                  <div className="vendor-notif-item-preview">
                                    {conv.lastMessageText || conv.lastMessage || 'Yeni mesaj'}
                                  </div>
                                </div>
                                <ChevronRight size={14} className="vendor-notif-item-arrow" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {openTickets.length > 0 && (
                        <div className="vendor-notif-section">
                          <div className="vendor-notif-section-header">
                            <span>
                              <LifeBuoy size={13} /> Açıq Dəstək Biletləri ({openTicketsCount})
                            </span>
                            <button
                              type="button"
                              className="vendor-notif-see-all"
                              onClick={() => {
                                setIsNotifOpen(false);
                                navigate('/tickets');
                              }}
                            >
                              Bax
                            </button>
                          </div>
                          <div className="vendor-notif-list">
                            {openTickets.slice(0, 4).map((ticket) => (
                              <button
                                key={ticket.id}
                                type="button"
                                className="vendor-notif-item"
                                onClick={() => {
                                  setIsNotifOpen(false);
                                  navigate(`/tickets/${ticket.id}`);
                                }}
                              >
                                <div className="vendor-notif-item-avatar ticket">
                                  <LifeBuoy size={14} />
                                </div>
                                <div className="vendor-notif-item-content">
                                  <div className="vendor-notif-item-top">
                                    <span className="vendor-notif-item-name">
                                      {ticket.subject}
                                    </span>
                                  </div>
                                  <div className="vendor-notif-item-preview">
                                    #{ticket.ticketNumber} • {ticket.status}
                                  </div>
                                </div>
                                <ChevronRight size={14} className="vendor-notif-item-arrow" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="vendor-header-divider" />

        <div
          className={`vendor-header-user ${canOpenProfile ? '' : 'non-clickable'}`}
          title={`${user?.name || company?.name || 'İstifadəçi'} • ${
            simulationRole ? `${getRoleLabel(simulationRole)} (Simulyasiya)` : getRoleLabel(activeAgencyRole)
          }`}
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
