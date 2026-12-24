import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, Spinner } from '@toursales/ui';
import {
  Search,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  UserCheck,
  Clock,
  Inbox,
  BarChart3,
  Settings,
} from 'lucide-react';
import { SupportTicket } from '@toursales/types';
import { adminDisputesApi } from '../../api/adminDisputesApi';
import { useAdminAuth } from '../../../../shared/context/AdminAuthContext';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import {
  CUSTOMER_DEPARTMENTS,
  AGENCY_DEPARTMENTS,
  ALL_DEPARTMENTS_MAP,
  isClosedStatus,
  getStatusVariant,
  getStatusLabel,
  getTurnMeta,
  getPriorityMeta,
} from '../../utils/supportCenterConstants';
import { SupportTicketModal } from '../../components/SupportTicketModal/SupportTicketModal';
import { SupportReportsView } from '../../components/SupportReportsView/SupportReportsView';
import { SupportSettingsView } from '../../components/SupportSettingsView/SupportSettingsView';
import './DisputesArbitrationPage.css';

type SectionView = 'QUEUES' | 'REPORTS' | 'SETTINGS';
type QueueTab = 'CUSTOMER' | 'AGENCY' | 'ALL';
type OwnershipFilter = 'ALL' | 'MINE' | 'UNASSIGNED';

export const DisputesArbitrationPage: React.FC = () => {
  const toast = useAdminToast();
  const { isSuperAdmin } = useAdminAuth();

  const [section, setSection] = useState<SectionView>('QUEUES');
  const [queueTab, setQueueTab] = useState<QueueTab>('CUSTOMER');
  const [ownershipFilter, setOwnershipFilter] = useState<OwnershipFilter>('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [turnFilter, setTurnFilter] = useState<string>('ALL');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchTickets = useCallback(async () => {
    if (section !== 'QUEUES') return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminDisputesApi.getTickets({
        requesterType: queueTab === 'ALL' ? undefined : queueTab,
        ownership: ownershipFilter !== 'ALL' ? ownershipFilter : undefined,
        overdueOnly: overdueOnly || undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        turnOwner: turnFilter !== 'ALL' ? turnFilter : undefined,
        department: departmentFilter !== 'ALL' ? departmentFilter : undefined,
        search: debouncedSearch || undefined,
      });
      setTickets(Array.isArray(res.tickets) ? res.tickets : []);
      if (res.stats) setStats(res.stats);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Dəstək biletləri yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [section, queueTab, ownershipFilter, overdueOnly, statusFilter, turnFilter, departmentFilter, debouncedSearch]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const openTicketModal = async (id: string) => {
    setModalLoading(true);
    try {
      const full = await adminDisputesApi.getTicket(id);
      setSelectedTicket(full);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bilet detalları yüklənmədi.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleClaimTicket = async (id: string) => {
    setClaimingId(id);
    try {
      const updated = await adminDisputesApi.claimTicket(id);
      toast.success('Bilet icraya götürüldü.');
      if (selectedTicket?.id === id) setSelectedTicket(updated);
      fetchTickets();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bilet icraya götürülə bilmədi.'));
    } finally {
      setClaimingId(null);
    }
  };

  const statusTabs = [
    { key: 'ALL', label: 'Hamısı', count: stats.total ?? tickets.length },
    { key: 'OPEN', label: 'Açıq', count: stats.open ?? 0 },
    { key: 'IN_PROGRESS', label: 'Araşdırılır', count: stats.inProgress ?? 0 },
    { key: 'CUSTOMER_REPLY', label: 'Müştəri cavabı', count: stats.customerReply ?? 0 },
    { key: 'AGENCY_REPLY', label: 'Agentlik cavabı', count: stats.agencyReply ?? 0 },
    { key: 'ANSWERED', label: 'Cavablandırıldı', count: stats.answered ?? 0 },
    { key: 'CLOSED', label: 'Bağlı', count: stats.closed ?? 0 },
  ];

  return (
    <div className="disputes-page">
      {/* Main Support Center Header + Section Switcher */}
      <div className="disputes-header">
        <div>
          <h1 className="disputes-title">Support Mərkəzi</h1>
          <p className="disputes-subtitle">
            Müştəri və Agentlik növbələri, SLA nəzarəti, geri ödənişlər, hesabatlar və ayarlar
          </p>
        </div>

        <div className="disputes-tabs">
          <button
            type="button"
            className={`disputes-tab-btn ${section === 'QUEUES' ? 'active' : ''}`}
            onClick={() => setSection('QUEUES')}
          >
            <Inbox size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />
            Növbələr
          </button>
          <button
            type="button"
            className={`disputes-tab-btn ${section === 'REPORTS' ? 'active' : ''}`}
            onClick={() => setSection('REPORTS')}
          >
            <BarChart3 size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />
            Hesabat
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              className={`disputes-tab-btn ${section === 'SETTINGS' ? 'active' : ''}`}
              onClick={() => setSection('SETTINGS')}
            >
              <Settings size={14} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 5 }} />
              Ayarlar
            </button>
          )}
        </div>
      </div>

      {section === 'REPORTS' && <SupportReportsView />}
      {section === 'SETTINGS' && isSuperAdmin && <SupportSettingsView />}

      {section === 'QUEUES' && (
        <>
          {/* Ayrı Növbələr: Müştəri Biletləri, Agentlik Biletləri + Mənim / Sahibsiz / Gecikənlər */}
          <div className="support-queue-bar">
            <div className="disputes-tabs">
              <button
                type="button"
                className={`disputes-tab-btn ${queueTab === 'CUSTOMER' ? 'active' : ''}`}
                onClick={() => setQueueTab('CUSTOMER')}
              >
                Müştəri Biletləri ({stats.customerCount ?? 0})
              </button>
              <button
                type="button"
                className={`disputes-tab-btn ${queueTab === 'AGENCY' ? 'active' : ''}`}
                onClick={() => setQueueTab('AGENCY')}
              >
                Agentlik Biletləri ({stats.agencyCount ?? 0})
              </button>
              <button
                type="button"
                className={`disputes-tab-btn ${queueTab === 'ALL' ? 'active' : ''}`}
                onClick={() => setQueueTab('ALL')}
              >
                Hamısı ({stats.total ?? 0})
              </button>
            </div>

            <div className="support-ownership-pills">
              <button
                type="button"
                className={`support-own-pill ${ownershipFilter === 'ALL' && !overdueOnly ? 'active' : ''}`}
                onClick={() => {
                  setOwnershipFilter('ALL');
                  setOverdueOnly(false);
                }}
              >
                Bütün Növbə
              </button>
              <button
                type="button"
                className={`support-own-pill ${ownershipFilter === 'MINE' ? 'active' : ''}`}
                onClick={() => {
                  setOwnershipFilter((p) => (p === 'MINE' ? 'ALL' : 'MINE'));
                  setOverdueOnly(false);
                }}
              >
                Mənim biletlərim ({stats.mineCount ?? 0})
              </button>
              <button
                type="button"
                className={`support-own-pill ${ownershipFilter === 'UNASSIGNED' ? 'active' : ''}`}
                onClick={() => {
                  setOwnershipFilter((p) => (p === 'UNASSIGNED' ? 'ALL' : 'UNASSIGNED'));
                  setOverdueOnly(false);
                }}
              >
                Sahibsiz biletlər ({stats.unassignedCount ?? 0})
              </button>
              <button
                type="button"
                className={`support-own-pill danger ${overdueOnly ? 'active' : ''}`}
                onClick={() => {
                  setOverdueOnly((p) => !p);
                  setOwnershipFilter('ALL');
                }}
              >
                <Clock size={13} /> Gecikənlər ({stats.overdueCount ?? 0})
              </button>
            </div>
          </div>

          {/* Status Filter Row */}
          <div className="support-status-pills-row">
            {statusTabs.map((st) => (
              <button
                key={st.key}
                type="button"
                className={`support-status-pill ${statusFilter === st.key ? 'active' : ''}`}
                onClick={() => setStatusFilter(st.key)}
              >
                <span>{st.label}</span>
                <span className="support-status-count">{st.count}</span>
              </button>
            ))}
          </div>

          {error && (
            <div className="disputes-error-banner">
              <span className="disputes-error-text">
                <AlertCircle size={18} strokeWidth={1.75} />
                {error}
              </span>
              <Button variant="secondary" size="sm" onClick={fetchTickets}>
                <RefreshCw size={14} strokeWidth={1.75} />
                Yenidən cəhd et
              </Button>
            </div>
          )}

          <div className="disputes-search-bar">
            <div className="disputes-search-input-wrap">
              <Search size={16} strokeWidth={1.75} className="disputes-search-icon" />
              <input
                type="text"
                className="disputes-search-input"
                placeholder="Bilet №, müştəri, agentlik və ya mövzu üzrə axtarış..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="disputes-form-control"
              style={{ width: 'auto', minWidth: 190 }}
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
            >
              <option value="ALL">Bütün Şöbələr</option>
              <optgroup label="Müştəri Şöbələri">
                {CUSTOMER_DEPARTMENTS.map((d) => (
                  <option key={`c-${d.key}`} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Agentlik Şöbələri">
                {AGENCY_DEPARTMENTS.map((d) => (
                  <option key={`a-${d.key}`} value={d.key}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
            </select>

            <select
              className="disputes-form-control"
              style={{ width: 'auto', minWidth: 170 }}
              value={turnFilter}
              onChange={(e) => setTurnFilter(e.target.value)}
            >
              <option value="ALL">Növbə: Hamısı</option>
              <option value="SUPPORT">Növbə Supportdadır</option>
              <option value="REQUESTER">Növbə Bileti Açandadır</option>
            </select>

            <Button variant="primary" size="md" onClick={fetchTickets}>
              Yenilə
            </Button>
          </div>

          <div className="disputes-table-card">
            {loading ? (
              <div className="disputes-loading-box">
                <Spinner size="lg" />
                <span>Biletlər yüklənir...</span>
              </div>
            ) : tickets.length === 0 ? (
              <div className="disputes-empty-box">Seçilmiş filtrlərə uyğun dəstək bileti tapılmadı.</div>
            ) : (
              <div className="disputes-table-scroll">
                <table className="disputes-table">
                  <thead>
                    <tr>
                      <th>Bilet № & SLA</th>
                      <th>Tərəf & Açan</th>
                      <th>Şöbə & Mövzu</th>
                      <th>Status</th>
                      <th>Növbə</th>
                      <th>İcraçı İşçi</th>
                      <th>Əməliyyat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tickets.map((ticket) => {
                      const turn = getTurnMeta(ticket.status, ticket.requesterType);
                      const isAgency = ticket.requesterType === 'AGENCY';
                      const deptKey = (ticket.department || ticket.category || 'OTHER').toUpperCase();
                      const deptLabel = (ticket as any).departmentLabel || ALL_DEPARTMENTS_MAP[deptKey] || deptKey;
                      const priMeta = getPriorityMeta(ticket.priority);
                      const canClaim = !isClosedStatus(ticket.status) && !ticket.assignedAdminId;

                      return (
                        <tr key={ticket.id} className={ticket.isOverdue ? 'support-row-overdue' : ''}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <span className="disputes-ticket-num">{ticket.ticketNumber}</span>
                              <span className={`support-pri-badge ${priMeta.cls}`}>{priMeta.label}</span>
                            </div>
                            {ticket.isOverdue ? (
                              <div style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700, marginTop: 3 }}>
                                <AlertTriangle size={11} style={{ display: 'inline' }} /> {ticket.overdueHours}s gecikib
                              </div>
                            ) : !ticket.firstResponseAt && !isClosedStatus(ticket.status) && ticket.firstResponseDueAt ? (
                              <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: 3 }}>
                                SLA: {ticket.remainingSlaHours}s qalıb
                              </div>
                            ) : null}
                            {ticket.sourceCustomerTicket && (
                              <div style={{ fontSize: '0.7rem', color: '#1d4ed8', marginTop: 2 }}>
                                Sorğu ← {ticket.sourceCustomerTicket.ticketNumber}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={`support-requester-tag ${isAgency ? 'agency' : 'customer'}`}>
                              {isAgency ? 'Agentlik' : 'Müştəri'}
                            </span>
                            <div className="disputes-cell-main" style={{ marginTop: 4 }}>
                              {isAgency ? ticket.company?.name || ticket.user?.name : ticket.user?.name || 'Müştəri'}
                            </div>
                            <div className="disputes-cell-sub">
                              {ticket.user?.email || ticket.user?.phoneNumber || '-'}
                            </div>
                          </td>
                          <td>
                            <div className="disputes-cell-main">{ticket.subject}</div>
                            <div className="disputes-cell-sub">{deptLabel}</div>
                          </td>
                          <td>
                            <Badge variant={getStatusVariant(ticket.status)}>
                              {getStatusLabel(ticket.status)}
                            </Badge>
                            {ticket.refundStageLabel && ticket.requesterType !== 'AGENCY' && (
                              <div style={{ fontSize: '0.7rem', color: '#0369a1', marginTop: 3, fontWeight: 600 }}>
                                {ticket.refundStageLabel}
                              </div>
                            )}
                          </td>
                          <td>
                            <span className={`support-turn-badge ${turn.owner.toLowerCase()}`}>
                              {turn.label}
                            </span>
                          </td>
                          <td>
                            {ticket.assignedAdmin ? (
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0f172a' }}>
                                {ticket.assignedAdmin.name || ticket.assignedAdmin.email}
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.8rem', color: '#94a3b8' }}>Sahibsiz</span>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {canClaim && (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  isLoading={claimingId === ticket.id}
                                  onClick={() => handleClaimTicket(ticket.id)}
                                >
                                  <UserCheck size={14} /> Götür
                                </Button>
                              )}
                              <Button variant="secondary" size="sm" onClick={() => openTicketModal(ticket.id)}>
                                İdarə et
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <SupportTicketModal
        ticket={selectedTicket}
        loading={modalLoading}
        allTickets={tickets}
        onClose={() => setSelectedTicket(null)}
        onOpenTicket={openTicketModal}
        onRefreshList={fetchTickets}
        onTicketUpdated={(updated) => setSelectedTicket(updated)}
      />
    </div>
  );
};
