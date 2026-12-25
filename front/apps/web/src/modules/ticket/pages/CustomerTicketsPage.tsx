'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Link, useNavigate } from '@/shared/navigation';
import {
  LifeBuoy,
  Plus,
  ChevronRight,
  AlertCircle,
  Loader2,
  Search,
  Inbox,
  Clock,
  MailOpen,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { ticketApi, CustomerTicketsStats } from '../api/ticketApi';
import {
  CUSTOMER_DEPARTMENTS,
  getTicketCategoryLabel,
  getTicketStatusInfo,
} from '../utils/ticketLabels';
import { SupportTicket } from '@toursales/types';
import { useSocket } from '../../../shared/context/SocketContext';
import './CustomerTicketsPage.css';

type FilterTab = 'ALL' | 'ACTIVE_OPEN' | 'OPEN' | 'IN_PROGRESS' | 'ANSWERED' | 'CUSTOMER_REPLY' | 'CLOSED' | 'UNREAD';

const getStatusBadge = (status: string, requesterType?: string) => {
  const info = getTicketStatusInfo(status, requesterType);
  return <span className={`web-ticket-badge-status ${info.badgeClass}`}>{info.label}</span>;
};

export const CustomerTicketsPage: React.FC = () => {
  const navigate = useNavigate();
  const { socketService } = useSocket();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [serverStats, setServerStats] = useState<CustomerTicketsStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchTickets = useCallback(async () => {
    try {
      const res = await ticketApi.getMyTicketsWithStats();
      setTickets(res.tickets);
      setServerStats(res.stats);
    } catch (err: any) {
      console.error('Failed to load tickets:', err);
      setError('Biletlər yüklənərkən xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  // Real-time update listeners
  useEffect(() => {
    const unsubUpdated = socketService.onTicketUpdated((data: any) => {
      if (data?.ticketId) {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === data.ticketId
              ? {
                  ...t,
                  ...(data.ticket || {}),
                  status: data.status || data.ticket?.status || t.status,
                  updatedAt: data.ticket?.updatedAt || new Date().toISOString(),
                }
              : t
          )
        );
      }
    });

    const unsubReply = socketService.onTicketReply((data: any) => {
      if (data?.ticketId && data?.reply && data.reply.senderRole !== 'USER') {
        setTickets((prev) =>
          prev.map((t) =>
            t.id === data.ticketId
              ? {
                  ...t,
                  ...(data.ticket || {}),
                  unreadByRequester: true,
                  hasUnreadReply: true,
                  updatedAt: data.reply.createdAt || new Date().toISOString(),
                }
              : t
          )
        );
      }
    });

    return () => {
      unsubUpdated();
      unsubReply();
    };
  }, [socketService]);

  const safeTickets = Array.isArray(tickets) ? tickets : [];

  const counts = useMemo(() => {
    const codeOf = (t: SupportTicket) => {
      const c = getTicketStatusInfo(t.status, t.requesterType).code;
      return c === 'ESCALATED_TO_ADMIN' ? 'IN_PROGRESS' : c;
    };
    const isUnread = (t: SupportTicket) => Boolean(t.unreadByRequester || t.hasUnreadReply);
    const activeOpenLocal = safeTickets.filter((t) => codeOf(t) !== 'CLOSED').length;
    const unreadLocal = safeTickets.filter(isUnread).length;

    return {
      all: serverStats?.total ?? safeTickets.length,
      activeOpen: serverStats?.activeOpen ?? activeOpenLocal,
      unread: unreadLocal,
      open: safeTickets.filter((t) => codeOf(t) === 'OPEN').length,
      inProgress: safeTickets.filter((t) => codeOf(t) === 'IN_PROGRESS').length,
      answered: safeTickets.filter((t) => codeOf(t) === 'ANSWERED').length,
      customerReply: safeTickets.filter((t) => codeOf(t) === 'CUSTOMER_REPLY').length,
      closed: safeTickets.filter((t) => codeOf(t) === 'CLOSED').length,
    };
  }, [safeTickets, serverStats]);

  const filteredTickets = useMemo(() => {
    return safeTickets.filter((t) => {
      const meta = getTicketStatusInfo(t.status, t.requesterType);
      const deptKey = (t.department || t.category || 'OTHER').toUpperCase();
      const isUnread = Boolean(t.unreadByRequester || t.hasUnreadReply);

      if (activeTab === 'ACTIVE_OPEN') {
        if (meta.isClosed) return false;
      } else if (activeTab === 'UNREAD') {
        if (!isUnread) return false;
      } else if (activeTab !== 'ALL' && meta.code !== activeTab) {
        if (!(activeTab === 'IN_PROGRESS' && meta.code === 'ESCALATED_TO_ADMIN')) {
          return false;
        }
      }

      if (departmentFilter !== 'ALL' && deptKey !== departmentFilter) {
        return false;
      }

      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesSubject = t.subject.toLowerCase().includes(query);
        const matchesNumber = t.ticketNumber?.toLowerCase().includes(query);
        const matchesDept = getTicketCategoryLabel(deptKey).toLowerCase().includes(query);
        if (!matchesSubject && !matchesNumber && !matchesDept) return false;
      }

      return true;
    });
  }, [safeTickets, activeTab, departmentFilter, searchQuery]);

  if (loading) {
    return (
      <AccountLayout>
        <div className="web-tickets-page" style={{ display: 'flex', justifyContent: 'center', padding: '100px 0' }}>
          <Loader2 size={36} className="animate-spin" color="#2563eb" />
        </div>
      </AccountLayout>
    );
  }

  return (
    <AccountLayout>
      <div className="web-tickets-page">
        <div className="web-tickets-header">
          <div className="web-tickets-title-wrap">
            <h1>Biletlərim</h1>
            <p>Dəstək müraciətləriniz, şöbələr üzrə cavablar və geri ödəniş statusları</p>
          </div>

          <Link to="/account/tickets/new" className="web-ticket-btn-primary">
            <Plus size={18} />
            <span>Yeni Bilet Aç</span>
          </Link>
        </div>

        {/* 3 KPI Stat Cards: Ümumi, Açıq, Oxunmamış cavab */}
        <div className="web-tickets-kpi-grid">
          <button
            type="button"
            className={`web-ticket-kpi-card ${activeTab === 'ALL' ? 'active' : ''}`}
            onClick={() => setActiveTab('ALL')}
          >
            <div>
              <div className="web-ticket-kpi-label">Ümumi</div>
              <div className="web-ticket-kpi-val">{counts.all}</div>
            </div>
            <div className="web-ticket-kpi-icon total">
              <Inbox size={20} />
            </div>
          </button>

          <button
            type="button"
            className={`web-ticket-kpi-card ${activeTab === 'ACTIVE_OPEN' ? 'active' : ''}`}
            onClick={() => setActiveTab(activeTab === 'ACTIVE_OPEN' ? 'ALL' : 'ACTIVE_OPEN')}
          >
            <div>
              <div className="web-ticket-kpi-label">Açıq</div>
              <div className="web-ticket-kpi-val">{counts.activeOpen}</div>
            </div>
            <div className="web-ticket-kpi-icon open">
              <Clock size={20} />
            </div>
          </button>

          <button
            type="button"
            className={`web-ticket-kpi-card ${activeTab === 'UNREAD' ? 'active' : ''}`}
            onClick={() => setActiveTab(activeTab === 'UNREAD' ? 'ALL' : 'UNREAD')}
          >
            <div>
              <div className="web-ticket-kpi-label">Oxunmamış cavab</div>
              <div className="web-ticket-kpi-val unread-num">{counts.unread}</div>
            </div>
            <div className="web-ticket-kpi-icon unread">
              <MailOpen size={20} />
            </div>
          </button>
        </div>

        {error && (
          <div className="web-ticket-alert-error" style={{ marginBottom: 20 }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Sayğaclı status filtri & Axtarış */}
        <div className="web-tickets-toolbar">
          <div className="web-tickets-tabs">
            <button
              type="button"
              className={`web-ticket-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
              onClick={() => setActiveTab('ALL')}
            >
              Hamısı ({counts.all})
            </button>
            <button
              type="button"
              className={`web-ticket-tab-btn ${activeTab === 'OPEN' ? 'active' : ''}`}
              onClick={() => setActiveTab('OPEN')}
            >
              Açıq ({counts.open})
            </button>
            <button
              type="button"
              className={`web-ticket-tab-btn ${activeTab === 'IN_PROGRESS' ? 'active' : ''}`}
              onClick={() => setActiveTab('IN_PROGRESS')}
            >
              Araşdırılır ({counts.inProgress})
            </button>
            <button
              type="button"
              className={`web-ticket-tab-btn ${activeTab === 'ANSWERED' ? 'active' : ''}`}
              onClick={() => setActiveTab('ANSWERED')}
            >
              Cavablandırıldı ({counts.answered})
            </button>
            <button
              type="button"
              className={`web-ticket-tab-btn ${activeTab === 'CUSTOMER_REPLY' ? 'active' : ''}`}
              onClick={() => setActiveTab('CUSTOMER_REPLY')}
            >
              Müştəri cavabı ({counts.customerReply})
            </button>
            <button
              type="button"
              className={`web-ticket-tab-btn ${activeTab === 'CLOSED' ? 'active' : ''}`}
              onClick={() => setActiveTab('CLOSED')}
            >
              Bağlı ({counts.closed})
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="web-ticket-dept-filter"
            >
              <option value="ALL">Bütün şöbələr</option>
              {CUSTOMER_DEPARTMENTS.map((d) => (
                <option key={d.key} value={d.key}>
                  {d.label}
                </option>
              ))}
            </select>

            <div className="web-ticket-search-box">
              <Search size={16} color="#94a3b8" />
              <input
                type="text"
                placeholder="Nömrə, mövzu və ya şöbə..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="web-tickets-card">
          {filteredTickets.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
              <LifeBuoy size={44} color="#94a3b8" style={{ marginBottom: 12 }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                {searchQuery || activeTab !== 'ALL'
                  ? 'Seçilmiş filtrə uyğun bilet tapılmadı'
                  : 'Hələ dəstək biletiniz yoxdur'}
              </h3>
              <p style={{ fontSize: '0.9rem', marginBottom: 20 }}>
                Sifariş, ödəniş, ləğv və ya şikayət üzrə yeni dəstək bileti yarada bilərsiniz.
              </p>
              <Link to="/account/tickets/new" className="web-ticket-btn-primary">
                <Plus size={18} />
                <span>Yeni Bilet Aç</span>
              </Link>
            </div>
          ) : (
            <div className="web-tickets-table-scroll">
              <table className="web-tickets-table">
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
                    return (
                      <tr
                        key={t.id}
                        className={`web-tickets-table-row ${isUnread ? 'unread' : ''}`}
                        onClick={() => navigate(`/account/tickets/${t.id}`)}
                      >
                        <td>
                          <span className="web-ticket-badge-category">
                            {getTicketCategoryLabel(t.department || t.category)}
                          </span>
                        </td>
                        <td>
                          <div className="web-ticket-table-num-row">
                            {isUnread && (
                              <span
                                className="web-ticket-unread-dot"
                                title="Oxunmamış cavab"
                                aria-label="Oxunmamış cavab"
                              />
                            )}
                            <span className="web-ticket-badge-code">{t.ticketNumber}</span>
                            {t.requestedRefund ? (
                              <span className="web-ticket-badge-refund">{t.requestedRefund} ₼</span>
                            ) : null}
                          </div>
                          <div className="web-ticket-table-subject">{t.subject}</div>
                        </td>
                        <td>{getStatusBadge(t.status, t.requesterType)}</td>
                        <td className="web-ticket-table-date">
                          <div>{new Date(t.updatedAt).toLocaleDateString('az-AZ')}</div>
                          <div className="web-ticket-table-time">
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
    </AccountLayout>
  );
};
