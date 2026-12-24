import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LifeBuoy,
  Search,
  Plus,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCw,
  ChevronRight,
  Bell,
  Lock,
} from 'lucide-react';
import { SupportTicket } from '@toursales/types';
import { vendorSupportApi } from '../../api/vendorSupportApi';
import { useVendorAuth } from '../../../../shared/context/VendorAuthContext';
import vendorSocketService, { playNotificationSound } from '../../../../shared/services/vendorSocketService';
import {
  AGENCY_DEPARTMENTS,
  getVendorDepartmentLabel,
  getVendorTicketStatusInfo,
  isAccountantFinanceDepartment,
} from '../../utils/vendorTicketLabels';
import './VendorTicketsPage.css';

type FilterTabKey = 'ALL' | 'ACTIVE_OPEN' | 'UNREAD' | 'OPEN' | 'IN_PROGRESS' | 'ANSWERED' | 'AGENCY_REPLY' | 'CLOSED';

export const VendorTicketsPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeAgencyRole } = useVendorAuth();
  const isAccountant = activeAgencyRole === 'ACCOUNTANT';

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<FilterTabKey>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>(isAccountant ? 'FINANCE_PAYOUT' : 'ALL');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isAccountant) {
      setDepartmentFilter('FINANCE_PAYOUT');
    } else if (departmentFilter === 'FINANCE_PAYOUT') {
      // keep valid or reset only if needed; leave user choice intact
    }
  }, [isAccountant]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await vendorSupportApi.getTickets();
      const rawList = Array.isArray(res.tickets) ? res.tickets : [];
      // Defensive client isolation: Yalnız agentliyin öz biletləri (ve mühasib üçün yalnız maliyyə)
      const scoped = rawList.filter((t) => {
        if (t.requesterType && t.requesterType !== 'AGENCY') return false;
        if (isAccountant && !isAccountantFinanceDepartment(t.department || t.category)) return false;
        return true;
      });
      setTickets(scoped);
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Dəstək biletləri yüklənə bilmədi.');
    } finally {
      setLoading(false);
    }
  }, [isAccountant]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  useEffect(() => {
    vendorSocketService.connect();

    const shouldHandleTicket = (ticketObj?: SupportTicket | null) => {
      if (!ticketObj) return true;
      if (ticketObj.requesterType && ticketObj.requesterType !== 'AGENCY') return false;
      if (isAccountant && !isAccountantFinanceDepartment(ticketObj.department || ticketObj.category)) {
        return false;
      }
      return true;
    };

    const unsubReply = vendorSocketService.onTicketReply(({ ticket }: { ticketId: string; reply: any; ticket: any }) => {
      if (!shouldHandleTicket(ticket)) return;
      playNotificationSound();
      fetchTickets();
    });

    const unsubStatus = vendorSocketService.onTicketStatusChange(({ ticket }: { ticketId: string; ticket: any }) => {
      if (!shouldHandleTicket(ticket)) return;
      playNotificationSound();
      fetchTickets();
    });

    const unsubCreated = vendorSocketService.onTicketCreated((ticket: SupportTicket) => {
      if (!shouldHandleTicket(ticket)) return;
      fetchTickets();
    });

    const unsubUpdated = vendorSocketService.onTicketUpdated(({ ticket }: { ticket?: SupportTicket }) => {
      if (!shouldHandleTicket(ticket)) return;
      fetchTickets();
    });

    return () => {
      unsubReply();
      unsubStatus();
      unsubCreated();
      unsubUpdated();
    };
  }, [fetchTickets, isAccountant]);

  const counts = useMemo(() => {
    const getCode = (t: SupportTicket) => getVendorTicketStatusInfo(t.status).code;
    return {
      all: tickets.length,
      activeOpen: tickets.filter((t) => !getVendorTicketStatusInfo(t.status).isClosed).length,
      unread: tickets.filter((t) => Boolean(t.unreadByRequester || t.hasUnreadReply)).length,
      open: tickets.filter((t) => getCode(t) === 'OPEN').length,
      inProgress: tickets.filter((t) => getCode(t) === 'IN_PROGRESS').length,
      answered: tickets.filter((t) => getCode(t) === 'ANSWERED').length,
      agencyReply: tickets.filter((t) => getCode(t) === 'AGENCY_REPLY').length,
      closed: tickets.filter((t) => getVendorTicketStatusInfo(t.status).isClosed).length,
    };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    return tickets.filter((t) => {
      const statusMeta = getVendorTicketStatusInfo(t.status);
      const isUnread = Boolean(t.unreadByRequester || t.hasUnreadReply);

      if (activeTab === 'ACTIVE_OPEN' && statusMeta.isClosed) return false;
      if (activeTab === 'UNREAD' && !isUnread) return false;
      if (activeTab === 'OPEN' && statusMeta.code !== 'OPEN') return false;
      if (activeTab === 'IN_PROGRESS' && statusMeta.code !== 'IN_PROGRESS') return false;
      if (activeTab === 'ANSWERED' && statusMeta.code !== 'ANSWERED') return false;
      if (activeTab === 'AGENCY_REPLY' && statusMeta.code !== 'AGENCY_REPLY') return false;
      if (activeTab === 'CLOSED' && !statusMeta.isClosed) return false;

      if (departmentFilter !== 'ALL') {
        const deptKey = String(t.department || t.category || 'OTHER').toUpperCase();
        if (departmentFilter === 'FINANCE_PAYOUT') {
          if (!isAccountantFinanceDepartment(deptKey)) return false;
        } else if (deptKey !== departmentFilter) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const deptLabel = getVendorDepartmentLabel(t.department || t.category).toLowerCase();
        const matchSubj = t.subject?.toLowerCase().includes(q);
        const matchNum = t.ticketNumber?.toLowerCase().includes(q);
        const matchDept = deptLabel.includes(q);
        if (!matchSubj && !matchNum && !matchDept) return false;
      }

      return true;
    });
  }, [tickets, activeTab, departmentFilter, searchQuery]);

  const getRelatedBadgeText = (t: SupportTicket): string | null => {
    if (t.relatedPayout) return `Çıxarış: ${t.relatedPayout.id} (${t.relatedPayout.amount} ₼)`;
    if (t.relatedBooking) return `Sifariş: ${t.relatedBooking.id} — ${t.relatedBooking.tourTitle || ''}`;
    if (t.relatedTour) return `Tur: ${t.relatedTour.title}`;
    if (t.relatedTender) return `Tender: ${t.relatedTender.requestNumber || t.customTourRequestId}`;
    return null;
  };

  return (
    <div className="vendor-tickets-page">
      <div className="vendor-tickets-header">
        <div className="vendor-tickets-title-wrap">
          <h1>Dəstək Biletləri</h1>
          <p>Agentliyinizin Platforma Support heyətinə açdığı müraciətləri və cavabları izləyin</p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="vendor-ticket-btn-secondary"
            onClick={fetchTickets}
            disabled={loading}
          >
            <RotateCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>Yenilə</span>
          </button>
          <Link to="/tickets/new" className="vendor-ticket-btn-primary">
            <Plus size={18} />
            <span>Yeni Bilet Aç</span>
          </Link>
        </div>
      </div>

      {isAccountant && (
        <div className="vendor-ticket-rbac-banner">
          <Lock size={16} />
          <span>
            <strong>Mühasib (ACCOUNTANT) icazəsi:</strong> Yalnız <strong>Maliyyə və Çıxarış</strong> şöbəsi üzrə bilet aça, baxa, cavablaya, bağlaya və bütün görünən cavablara ulduz verə bilərsiniz.
          </span>
        </div>
      )}

      {/* 3 KPI Cards: Ümumi, Açıq, Oxunmamış cavab */}
      <div className="vendor-tickets-kpi-grid">
        <button
          type="button"
          className={`vendor-ticket-kpi-card ${activeTab === 'ALL' ? 'active' : ''}`}
          onClick={() => setActiveTab('ALL')}
        >
          <div>
            <div className="vendor-ticket-kpi-label">Ümumi</div>
            <div className="vendor-ticket-kpi-val">{counts.all}</div>
          </div>
          <div className="vendor-ticket-kpi-icon total">
            <LifeBuoy size={20} />
          </div>
        </button>

        <button
          type="button"
          className={`vendor-ticket-kpi-card ${activeTab === 'ACTIVE_OPEN' ? 'active' : ''}`}
          onClick={() => setActiveTab('ACTIVE_OPEN')}
        >
          <div>
            <div className="vendor-ticket-kpi-label">Açıq</div>
            <div className="vendor-ticket-kpi-val">{counts.activeOpen}</div>
          </div>
          <div className="vendor-ticket-kpi-icon open">
            <Clock size={20} />
          </div>
        </button>

        <button
          type="button"
          className={`vendor-ticket-kpi-card ${activeTab === 'UNREAD' ? 'active' : ''}`}
          onClick={() => setActiveTab('UNREAD')}
        >
          <div>
            <div className="vendor-ticket-kpi-label">Oxunmamış cavab</div>
            <div className="vendor-ticket-kpi-val unread-num">{counts.unread}</div>
          </div>
          <div className="vendor-ticket-kpi-icon unread">
            <Bell size={20} />
          </div>
        </button>
      </div>

      {error && (
        <div className="vendor-ticket-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Axtarış və sayğaclı status filtri */}
      <div className="vendor-tickets-toolbar">
        <div className="vendor-tickets-tabs">
          <button
            type="button"
            className={`vendor-ticket-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveTab('ALL')}
          >
            Hamısı ({counts.all})
          </button>
          <button
            type="button"
            className={`vendor-ticket-tab-btn ${activeTab === 'OPEN' ? 'active' : ''}`}
            onClick={() => setActiveTab('OPEN')}
          >
            Açıq ({counts.open})
          </button>
          <button
            type="button"
            className={`vendor-ticket-tab-btn ${activeTab === 'IN_PROGRESS' ? 'active' : ''}`}
            onClick={() => setActiveTab('IN_PROGRESS')}
          >
            Araşdırılır ({counts.inProgress})
          </button>
          <button
            type="button"
            className={`vendor-ticket-tab-btn ${activeTab === 'ANSWERED' ? 'active' : ''}`}
            onClick={() => setActiveTab('ANSWERED')}
          >
            Cavablandırıldı ({counts.answered})
          </button>
          <button
            type="button"
            className={`vendor-ticket-tab-btn ${activeTab === 'AGENCY_REPLY' ? 'active' : ''}`}
            onClick={() => setActiveTab('AGENCY_REPLY')}
          >
            Agentlik cavabı ({counts.agencyReply})
          </button>
          <button
            type="button"
            className={`vendor-ticket-tab-btn ${activeTab === 'CLOSED' ? 'active' : ''}`}
            onClick={() => setActiveTab('CLOSED')}
          >
            Bağlı ({counts.closed})
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="vendor-ticket-dept-filter"
            value={isAccountant ? 'FINANCE_PAYOUT' : departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            disabled={isAccountant}
          >
            {!isAccountant && <option value="ALL">Bütün Şöbələr</option>}
            {(isAccountant ? AGENCY_DEPARTMENTS.filter((d) => d.accountantAllowed) : AGENCY_DEPARTMENTS).map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>

          <div className="vendor-ticket-search-box">
            <Search size={16} color="#64748b" />
            <input
              type="text"
              placeholder="Bilet №, mövzu və ya şöbə..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* Cədvəl: Şöbə, Nömrə və Mövzu, Status, Son Yenilənmə */}
      <div className="vendor-tickets-card">
        {loading ? (
          <div style={{ padding: '60px 20px', display: 'flex', justifyContent: 'center' }}>
            <Loader2 size={32} className="animate-spin" color="#2563eb" />
          </div>
        ) : filteredTickets.length === 0 ? (
          <div style={{ padding: '64px 20px', textAlign: 'center', color: '#64748b' }}>
            <LifeBuoy size={46} color="#cbd5e1" style={{ margin: '0 auto 14px' }} />
            <h3 style={{ margin: '0 0 6px', fontSize: '1.15rem', color: '#0f172a' }}>
              Dəstək bileti tapılmadı
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '0.9rem' }}>
              Seçilmiş filtrə uyğun bilet yoxdur və ya hələ Support-a müraciət göndərməmisiniz.
            </p>
            <Link to="/tickets/new" className="vendor-ticket-btn-primary">
              <Plus size={18} />
              <span>Yeni Bilet Aç</span>
            </Link>
          </div>
        ) : (
          <div className="vendor-tickets-table-scroll">
            <table className="vendor-tickets-table">
              <thead>
                <tr>
                  <th>Şöbə</th>
                  <th>Nömrə və Mövzu</th>
                  <th>Status</th>
                  <th>Son Yenilənmə</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredTickets.map((t) => {
                  const isUnread = Boolean(t.unreadByRequester || t.hasUnreadReply);
                  const statusMeta = getVendorTicketStatusInfo(t.status);
                  const relatedLabel = getRelatedBadgeText(t);

                  return (
                    <tr
                      key={t.id}
                      className={`vendor-tickets-table-row ${isUnread ? 'unread' : ''}`}
                      onClick={() => navigate(`/tickets/${t.id}`)}
                    >
                      <td>
                        <span className="vendor-ticket-badge-category">
                          {getVendorDepartmentLabel(t.department || t.category)}
                        </span>
                      </td>
                      <td>
                        <div className="vendor-ticket-table-num-row">
                          {isUnread && (
                            <span
                              className="vendor-ticket-unread-dot"
                              title="Oxunmamış cavab"
                              aria-label="Oxunmamış cavab"
                            />
                          )}
                          <span className="vendor-ticket-badge-code">{t.ticketNumber}</span>
                          {relatedLabel && (
                            <span className="vendor-ticket-related-pill">{relatedLabel}</span>
                          )}
                        </div>
                        <div className="vendor-ticket-table-subject">{t.subject}</div>
                      </td>
                      <td>
                        <span className={`vendor-ticket-badge-status ${statusMeta.badgeClass}`}>
                          {statusMeta.isClosed && <CheckCircle2 size={12} />}
                          <span>{statusMeta.label}</span>
                        </span>
                      </td>
                      <td className="vendor-ticket-table-date">
                        <div>{new Date(t.updatedAt).toLocaleDateString('az-AZ')}</div>
                        <div className="vendor-ticket-table-time">
                          {new Date(t.updatedAt).toLocaleTimeString('az-AZ', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <ChevronRight size={18} color="#94a3b8" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
