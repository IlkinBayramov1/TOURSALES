import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  LifeBuoy,
  Plus,
  ChevronRight,
  AlertCircle,
  Loader2,
  MessageSquare,
  Search,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { ticketApi } from '../api/ticketApi';
import { getTicketCategoryLabel } from '../utils/ticketLabels';
import { SupportTicket } from '@toursales/types';
import { useSocket } from '../../../shared/context/SocketContext';
import './CustomerTicketsPage.css';

type FilterTab = 'ALL' | 'ACTIVE' | 'ESCALATED' | 'RESOLVED';

const getStatusBadge = (status: string) => {
  switch (status) {
    case 'OPEN':
      return <span className="web-ticket-badge-status open">Yeni Açıldı</span>;
    case 'IN_PROGRESS':
      return <span className="web-ticket-badge-status waiting">İcrada</span>;
    case 'WAITING_CUSTOMER':
      return <span className="web-ticket-badge-status waiting">Cavabınız Gözlənilir</span>;
    case 'RESOLVED':
    case 'CLOSED':
      return <span className="web-ticket-badge-status resolved">Həll Olundu</span>;
    case 'ESCALATED_TO_ADMIN':
      return <span className="web-ticket-badge-status escalated">Moderatora Yönləndirilib</span>;
    default:
      return <span className="web-ticket-badge-status">{status}</span>;
  }
};

export const CustomerTicketsPage: React.FC = () => {
  const { socketService } = useSocket();

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<FilterTab>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const fetchTickets = async () => {
    try {
      const data = await ticketApi.getMyTickets();
      setTickets(data);
    } catch (err: any) {
      console.error('Failed to load tickets:', err);
      setError('Biletlər yüklənərkən xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, []);

  // Real-time update listeners
  useEffect(() => {
    const unsubUpdated = socketService.onTicketUpdated((data: any) => {
      if (data?.ticketId) {
        setTickets((prev) =>
          prev.map((t) => (t.id === data.ticketId ? { ...t, ...data.ticket, status: data.status || data.ticket?.status || t.status } : t))
        );
      }
    });

    return () => {
      unsubUpdated();
    };
  }, [socketService]);

  const safeTickets = Array.isArray(tickets) ? tickets : [];

  const filteredTickets = useMemo(() => {
    return safeTickets.filter((t) => {
      // Tab filter
      if (activeTab === 'ACTIVE') {
        if (['RESOLVED', 'CLOSED', 'ESCALATED_TO_ADMIN'].includes(t.status)) return false;
      } else if (activeTab === 'ESCALATED') {
        if (t.status !== 'ESCALATED_TO_ADMIN') return false;
      } else if (activeTab === 'RESOLVED') {
        if (!['RESOLVED', 'CLOSED'].includes(t.status)) return false;
      }

      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesSubject = t.subject.toLowerCase().includes(query);
        const matchesNumber = t.ticketNumber?.toLowerCase().includes(query);
        const matchesCategory = t.category.toLowerCase().includes(query);
        if (!matchesSubject && !matchesNumber && !matchesCategory) return false;
      }

      return true;
    });
  }, [safeTickets, activeTab, searchQuery]);

  const counts = useMemo(() => {
    return {
      all: safeTickets.length,
      active: safeTickets.filter((t) => !['RESOLVED', 'CLOSED', 'ESCALATED_TO_ADMIN'].includes(t.status)).length,
      escalated: safeTickets.filter((t) => t.status === 'ESCALATED_TO_ADMIN').length,
      resolved: safeTickets.filter((t) => ['RESOLVED', 'CLOSED'].includes(t.status)).length,
    };
  }, [safeTickets]);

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
          <h1>Müştəri Dəstəyi və Müraciətlər</h1>
          <p>Ləğvetmə, pulun geri qaytarılması, bilet dəyişimi və rəsmi şikayətləriniz</p>
        </div>

        <Link to="/account/tickets/new" className="web-ticket-btn-primary">
          <Plus size={18} />
          <span>Yeni Müraciət Yarat</span>
        </Link>
      </div>

      {error && (
        <div className="web-ticket-alert-error" style={{ marginBottom: 20 }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Tabs and Search Bar */}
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
            className={`web-ticket-tab-btn ${activeTab === 'ACTIVE' ? 'active' : ''}`}
            onClick={() => setActiveTab('ACTIVE')}
          >
            Aktiv ({counts.active})
          </button>
          <button
            type="button"
            className={`web-ticket-tab-btn ${activeTab === 'ESCALATED' ? 'active' : ''}`}
            onClick={() => setActiveTab('ESCALATED')}
          >
            Moderasiyada ({counts.escalated})
          </button>
          <button
            type="button"
            className={`web-ticket-tab-btn ${activeTab === 'RESOLVED' ? 'active' : ''}`}
            onClick={() => setActiveTab('RESOLVED')}
          >
            Həll Olunanlar ({counts.resolved})
          </button>
        </div>

        <div className="web-ticket-search-box">
          <Search size={16} color="#94a3b8" />
          <input
            type="text"
            placeholder="Mövzu və ya bilet nömrəsi ilə axtar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="web-tickets-card">
        {filteredTickets.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
            <LifeBuoy size={44} color="#94a3b8" style={{ marginBottom: 12 }} />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
              {searchQuery ? 'Axtarışa uyğun müraciət tapılmadı' : 'Bu bölmədə aktiv müraciətiniz yoxdur'}
            </h3>
            <p style={{ fontSize: '0.9rem', marginBottom: 20 }}>
              Səyahətinizlə bağlı hər hansı sual, geri qaytarma və ya dəyişiklik tələbiniz varsa, yeni bilet aça bilərsiniz.
            </p>
            <Link to="/account/tickets/new" className="web-ticket-btn-primary">
              <Plus size={18} />
              <span>Yeni Müraciət Aç</span>
            </Link>
          </div>
        ) : (
          <div className="web-tickets-list">
            {filteredTickets.map((t) => (
              <Link key={t.id} to={`/account/tickets/${t.id}`} className="web-ticket-item-row">
                <div className="web-ticket-item-main">
                  <div className="web-ticket-meta-badges">
                    <span className="web-ticket-badge-code">{t.ticketNumber}</span>
                    {getStatusBadge(t.status)}
                    <span className="web-ticket-badge-category">
                      {getTicketCategoryLabel(t.category)}
                    </span>
                    {t.requestedRefund && (
                      <span className="web-ticket-badge-refund">
                        {t.requestedRefund} ₼
                      </span>
                    )}
                  </div>

                  <h3 className="web-ticket-item-title">{t.subject}</h3>

                  <div className="web-ticket-item-submeta">
                    <span>Cavabdeh: {t.company?.name || 'Müştəri Dəstəyi'}</span>
                    <span>•</span>
                    <span>Son yenilənmə: {new Date(t.updatedAt).toLocaleDateString('az-AZ')}</span>
                    {((t as any).messagesCount ?? (t as any)._count?.messages ?? t.messages?.length ?? 0) > 0 && (
                      <>
                        <span>•</span>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <MessageSquare size={13} />
                          {(t as any).messagesCount ?? (t as any)._count?.messages ?? t.messages?.length ?? 0} mesaj
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <ChevronRight size={20} color="#94a3b8" />
              </Link>
            ))}
          </div>
        )}
      </div>
      </div>
    </AccountLayout>
  );
};
