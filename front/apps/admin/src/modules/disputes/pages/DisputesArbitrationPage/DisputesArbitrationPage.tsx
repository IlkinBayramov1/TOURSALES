import React, { useState, useEffect, useCallback } from 'react';
import { Button, Badge, Spinner } from '@toursales/ui';
import {
  Scale,
  Search,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  Send,
  MessageSquare,
  X,
} from 'lucide-react';
import { adminDisputesApi } from '../../api/adminDisputesApi';
import { SupportTicket } from '@toursales/types';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './DisputesArbitrationPage.css';

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Açıq',
  IN_PROGRESS: 'İcradadır',
  WAITING_CUSTOMER: 'Müştəri Cavabı Gözlənilir',
  WAITING_VENDOR: 'Agentlik Cavabı Gözlənilir',
  RESOLVED: 'Həll Edildi',
  CLOSED: 'Bağlandı',
  ESCALATED: 'Arbitraja Verilib',
};

const CATEGORY_LABELS: Record<string, string> = {
  REFUND: 'Geri Ödəniş',
  BOOKING_ISSUE: 'Rezervasiya Problemi',
  TOUR_QUALITY: 'Tur Keyfiyyəti',
  PAYMENT: 'Ödəniş',
  OTHER: 'Digər',
};

export const DisputesArbitrationPage: React.FC = () => {
  const toast = useAdminToast();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterEscalated, setFilterEscalated] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [modalLoading, setModalLoading] = useState(false);
  const [resolutionReason, setResolutionReason] = useState('');
  const [approvedRefund, setApprovedRefund] = useState('');
  const [rulingStatus, setRulingStatus] = useState('RESOLVED');
  const [submittingRuling, setSubmittingRuling] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 350);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminDisputesApi.getTickets({
        escalatedOnly: filterEscalated ? true : undefined,
        search: debouncedSearch || undefined,
      });
      setTickets(Array.isArray(data) ? data : []);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Mübahisəli biletlər yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [filterEscalated, debouncedSearch]);

  useEffect(() => {
    fetchTickets();
  }, [fetchTickets]);

  const openTicketModal = async (id: string) => {
    setModalLoading(true);
    try {
      const full = await adminDisputesApi.getTicket(id);
      setSelectedTicket(full);
      setResolutionReason(full.resolutionReason || '');
      setApprovedRefund(full.approvedRefund != null ? String(full.approvedRefund) : '');
      setRulingStatus(full.status || 'RESOLVED');
      setReplyText('');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bilet detalları yüklənmədi.'));
    } finally {
      setModalLoading(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim() || sendingReply) return;

    setSendingReply(true);
    try {
      await adminDisputesApi.replyTicket(selectedTicket.id, {
        message: replyText.trim(),
      });
      setReplyText('');
      const refreshed = await adminDisputesApi.getTicket(selectedTicket.id);
      setSelectedTicket(refreshed);
      toast.success('Cavab göndərildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Cavab göndərilmədi.'));
    } finally {
      setSendingReply(false);
    }
  };

  const handleApplyRuling = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || submittingRuling) return;

    setSubmittingRuling(true);
    try {
      const refundNum = approvedRefund ? parseFloat(approvedRefund) : undefined;
      const updated = await adminDisputesApi.updateTicketRuling(selectedTicket.id, {
        status: rulingStatus,
        approvedRefund: refundNum,
        resolutionReason: resolutionReason.trim(),
      });
      setSelectedTicket(updated);
      toast.success('Arbitraj qərarı tətbiq edildi.');
      fetchTickets();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Qərar tətbiq edilərkən xəta baş verdi.'));
    } finally {
      setSubmittingRuling(false);
    }
  };

  const getStatusVariant = (status?: string) => {
    const s = String(status || '').toUpperCase();
    if (s === 'RESOLVED') return 'success';
    if (s === 'CLOSED') return 'neutral';
    if (s === 'WAITING_CUSTOMER' || s === 'WAITING_VENDOR') return 'warning';
    return 'error';
  };

  return (
    <div className="disputes-page">
      <div className="disputes-header">
        <div>
          <h1 className="disputes-title">Arbitraj və Mübahisəli Biletlər</h1>
          <p className="disputes-subtitle">
            Müştəri və turizm agentliyi arasında razılaşdırılmayan eskalasiya olunmuş şikayətlər
          </p>
        </div>

        <div className="disputes-tabs">
          <button
            type="button"
            onClick={() => setFilterEscalated(true)}
            className={`disputes-tab-btn ${filterEscalated ? 'active' : ''}`}
          >
            Yalnız Arbitraja Verilənlər
          </button>
          <button
            type="button"
            onClick={() => setFilterEscalated(false)}
            className={`disputes-tab-btn ${!filterEscalated ? 'active' : ''}`}
          >
            Bütün Biletlər
          </button>
        </div>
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
            placeholder="Bilet №, müştəri və ya mövzu üzrə axtarış..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <Button variant="primary" size="md" onClick={fetchTickets}>
          Axtar
        </Button>
      </div>

      <div className="disputes-table-card">
        {loading ? (
          <div className="disputes-loading-box">
            <Spinner size="lg" />
            <span>Biletlər yüklənir...</span>
          </div>
        ) : tickets.length === 0 ? (
          <div className="disputes-empty-box">
            Arbitrajda gözləyən bilet tapılmadı.
          </div>
        ) : (
          <div className="disputes-table-scroll">
            <table className="disputes-table">
              <thead>
                <tr>
                  <th>Bilet №</th>
                  <th>Müştəri</th>
                  <th>Agentlik</th>
                  <th>Mövzu</th>
                  <th>Status</th>
                  <th>Geri Qaytarılma</th>
                  <th>Əməliyyat</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((ticket) => (
                  <tr key={ticket.id}>
                    <td>
                      <span className="disputes-ticket-num">{ticket.ticketNumber}</span>
                      {ticket.escalatedToAdmin && (
                        <span className="disputes-escalated-tag">
                          <AlertTriangle size={12} strokeWidth={2} />
                          Arbitraj
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="disputes-cell-main">{ticket.user?.name || 'Müştəri'}</div>
                      <div className="disputes-cell-sub">
                        {ticket.user?.phoneNumber || ticket.user?.email || '-'}
                      </div>
                    </td>
                    <td>
                      <div className="disputes-cell-main">{ticket.company?.name || '-'}</div>
                    </td>
                    <td>
                      <div className="disputes-cell-main">{ticket.subject}</div>
                      <div className="disputes-cell-sub">
                        {CATEGORY_LABELS[ticket.category] || ticket.category}
                      </div>
                    </td>
                    <td>
                      <Badge variant={getStatusVariant(ticket.status)}>
                        {STATUS_LABELS[ticket.status] || ticket.status}
                      </Badge>
                    </td>
                    <td>
                      <div>Tələb: {ticket.requestedRefund ? `${ticket.requestedRefund} AZN` : '0 AZN'}</div>
                      {ticket.approvedRefund != null && (
                        <div className="disputes-refund-approved">
                          Təsdiq: {ticket.approvedRefund} AZN
                        </div>
                      )}
                    </td>
                    <td>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openTicketModal(ticket.id)}
                      >
                        Arbitraj Qərarı
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {(selectedTicket || modalLoading) && (
        <div
          className="disputes-modal-overlay"
          onClick={() => !modalLoading && setSelectedTicket(null)}
        >
          <div className="disputes-modal-card" onClick={(e) => e.stopPropagation()}>
            {modalLoading && !selectedTicket ? (
              <div className="disputes-loading-box">
                <Spinner size="lg" />
              </div>
            ) : selectedTicket ? (
              <>
                <div className="disputes-modal-header">
                  <div className="disputes-modal-title-wrap">
                    <Scale size={18} strokeWidth={1.75} color="#475569" />
                    <h3 className="disputes-modal-title">
                      SuperAdmin Arbitraj Qərarı: {selectedTicket.ticketNumber}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="disputes-modal-close"
                    onClick={() => setSelectedTicket(null)}
                    aria-label="Bağla"
                  >
                    <X size={20} strokeWidth={1.75} />
                  </button>
                </div>

                <div className="disputes-claim-box">
                  <div className="disputes-claim-label">Müştəri İddiası / Təsvir:</div>
                  <div className="disputes-claim-text">{selectedTicket.description}</div>
                </div>

                {selectedTicket.internalNotes && (
                  <div className="disputes-internal-box">
                    <div className="disputes-internal-label">Agentliyin Daxili Qeydləri:</div>
                    <div className="disputes-internal-text">{selectedTicket.internalNotes}</div>
                  </div>
                )}

                <div className="disputes-thread-section">
                  <div className="disputes-thread-header">
                    <MessageSquare size={15} strokeWidth={1.75} />
                    <span>Yazışma Tarixçəsi ({selectedTicket.messages?.length || 0})</span>
                  </div>

                  <div className="disputes-thread-messages">
                    {!selectedTicket.messages || selectedTicket.messages.length === 0 ? (
                      <div className="disputes-thread-empty">Hələ mesaj yoxdur.</div>
                    ) : (
                      selectedTicket.messages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`disputes-msg-item ${msg.isInternalNote ? 'internal' : ''} ${
                            msg.sender?.role === 'SuperAdmin' ? 'admin' : ''
                          }`}
                        >
                          <div className="disputes-msg-meta">
                            <strong>
                              {msg.sender?.name || 'İstifadəçi'}{' '}
                              {msg.sender?.role ? `(${msg.sender.role})` : ''}
                            </strong>
                            <span>{formatAzDateTime(msg.createdAt)}</span>
                          </div>
                          <div className="disputes-msg-body">{msg.message}</div>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendReply} className="disputes-reply-form">
                    <input
                      type="text"
                      className="disputes-reply-input"
                      placeholder="Müştəri və agentliyə rəsmi arbitraj mesajı yazın..."
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                    />
                    <Button
                      type="submit"
                      variant="secondary"
                      size="sm"
                      isLoading={sendingReply}
                      disabled={!replyText.trim()}
                    >
                      <Send size={14} strokeWidth={1.75} />
                      <span>Göndər</span>
                    </Button>
                  </form>
                </div>

                <form onSubmit={handleApplyRuling} className="disputes-ruling-form">
                  <div className="disputes-form-group">
                    <label>Arbitraj Qərarı (Status)</label>
                    <select
                      className="disputes-form-control"
                      value={rulingStatus}
                      onChange={(e) => setRulingStatus(e.target.value)}
                    >
                      <option value="RESOLVED">Həll Edildi (Müştəri lehinə və ya qarşılıqlı razılıq)</option>
                      <option value="CLOSED">Bağlandı (Agentlik lehinə / Şikayət əsassız)</option>
                      <option value="WAITING_CUSTOMER">Müştəridən Əlavə Sübut Tələb Edilir</option>
                      <option value="WAITING_VENDOR">Agentlikdən Əlavə Məlumat Tələb Edilir</option>
                    </select>
                  </div>

                  <div className="disputes-form-group">
                    <label>Təsdiq Edilən Platforma Qaytarılma Məbləği (AZN)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className="disputes-form-control"
                      placeholder="Məsələn: 45"
                      value={approvedRefund}
                      onChange={(e) => setApprovedRefund(e.target.value)}
                    />
                  </div>

                  <div className="disputes-form-group">
                    <label>Arbitraj Qərarının Rəsmi Əsaslandırması</label>
                    <textarea
                      rows={3}
                      required
                      className="disputes-form-control"
                      placeholder="Platforma qaydalarına və tərəflərin təqdim etdiyi sübutlara əsasən..."
                      value={resolutionReason}
                      onChange={(e) => setResolutionReason(e.target.value)}
                    />
                  </div>

                  <div className="disputes-form-actions">
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setSelectedTicket(null)}
                      disabled={submittingRuling}
                    >
                      Ləğv et
                    </Button>
                    <Button
                      type="submit"
                      variant="danger"
                      isLoading={submittingRuling}
                    >
                      Qərarı Təsdiq Et
                    </Button>
                  </div>
                </form>
              </>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
};
