import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  LifeBuoy,
  ArrowLeft,
  Send,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Clock,
  User,
  Building,
  ExternalLink,
  MessageSquare,
  X
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { ConfirmModal } from '@toursales/ui';
import { ticketApi } from '../api/ticketApi';
import { getTicketCategoryLabel } from '../utils/ticketLabels';
import { SupportTicket, TicketMessage } from '@toursales/types';
import { useSocket } from '../../../shared/context/SocketContext';
import { useToast } from '../../../shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import './CustomerTicketsPage.css';

const ESCALATION_REASONS = [
  'Tərəfdaş şirkət 24 saatdır cavab vermir və ya müraciəti gecikdirir',
  'Qanuni geri qaytarılma (Refund) siyasətindən əsassız imtina edildi',
  'Göstərilən xidmət təsvir edilən standart və keyfiyyətə uyğun olmadı',
  'Bələdçi və ya nəqliyyatla bağlı ciddi qayda pozuntusu baş verdi',
  'Digər əsaslı səbəb (aşağıda izah edin)'
];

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

export const TicketDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { joinTicket, leaveTicket, socketService, playChime } = useSocket();
  const { success, error: toastError, info } = useToast();

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);

  // Escalation Modal
  const [isEscalateModalOpen, setIsEscalateModalOpen] = useState(false);
  const [escalateReasonPreset, setEscalateReasonPreset] = useState(ESCALATION_REASONS[0]);
  const [escalateCustomText, setEscalateCustomText] = useState('');
  const [escalating, setEscalating] = useState(false);
  const [escalateSuccess, setEscalateSuccess] = useState(false);

  // Close Ticket Confirm Modal
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadTicket = useCallback(async () => {
    if (!id) return;
    try {
      const data = await ticketApi.getTicketDetails(id);
      setTicket(data);
    } catch (err: any) {
      console.error('Failed to load ticket:', err);
      setError('Bilet məlumatları yüklənərkən xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  // Real-time socket events for ticket replies and status changes
  useEffect(() => {
    if (!id) return;

    joinTicket(id);

    // Listen to new reply in room
    const unsubReply = socketService.onTicketReply((data: any) => {
      if (data.ticketId === id && data.reply) {
        if (data.reply.senderRole !== 'USER') {
          playChime();
          info('Dəstək menecerindən yeni cavab daxil oldu.');
        }

        setTicket((prev) => {
          if (!prev) return null;
          const currentMsgs = prev.messages || [];
          if (currentMsgs.some((m) => m.id === data.reply.id)) return prev;

          return {
            ...prev,
            status: data.ticket?.status || prev.status,
            messages: [...currentMsgs, data.reply],
          };
        });
      }
    });

    // Listen to status change
    const unsubStatus = socketService.onTicketStatusChange((data: any) => {
      if (data.ticketId === id && data.ticket) {
        setTicket((prev) => (prev ? { ...prev, status: data.ticket.status } : null));
        info(`Müraciətin statusu yeniləndi: ${data.ticket.status}`);
      }
    });

    return () => {
      leaveTicket(id);
      unsubReply();
      unsubStatus();
    };
  }, [id, joinTicket, leaveTicket, socketService, playChime, info]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ticket?.messages]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !replyText.trim() || sending) return;

    const text = replyText.trim();
    setSending(true);
    try {
      const reply = await ticketApi.replyTicket(id, {
        message: text,
      });
      setReplyText('');
      setTicket((prev) => {
        if (!prev) return null;
        const currentMsgs = prev.messages || [];
        if (currentMsgs.some((m) => m.id === reply.id)) return prev;
        return {
          ...prev,
          messages: [...currentMsgs, reply],
        };
      });
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Cavab göndərilərkən xəta baş verdi.'));
    } finally {
      setSending(false);
    }
  };

  const handleConfirmEscalate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;

    const finalReason = escalateReasonPreset === 'Digər əsaslı səbəb (aşağıda izah edin)'
      ? escalateCustomText.trim()
      : `${escalateReasonPreset}${escalateCustomText.trim() ? `: ${escalateCustomText.trim()}` : ''}`;

    if (!finalReason) {
      toastError('Zəhmət olmasa yönləndirmə səbəbini qeyd edin.');
      return;
    }

    setEscalating(true);
    try {
      await ticketApi.escalateTicket(id, finalReason);
      setEscalateSuccess(true);
      setIsEscalateModalOpen(false);
      success('Müraciət SuperAdmin komandasına yönləndirildi!');
      await loadTicket();
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Yönləndirmə zamanı xəta baş verdi.'));
    } finally {
      setEscalating(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!ticket) return;
    setIsClosing(true);
    try {
      const updated = await ticketApi.updateStatus(ticket.id, 'CLOSED');
      setTicket((prev) => (prev ? { ...prev, status: updated?.status || 'CLOSED' } : null));
      setIsCloseModalOpen(false);
      success('Müraciət uğurla bağlandı.');
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Müraciət bağlanarkən xəta baş verdi.'));
    } finally {
      setIsClosing(false);
    }
  };

  if (loading) {
    return (
      <AccountLayout>
        <div className="web-tickets-page" style={{ display: 'flex', justifyContent: 'center', padding: '100px 0' }}>
          <Loader2 size={36} className="animate-spin" color="#2563eb" />
        </div>
      </AccountLayout>
    );
  }

  if (error || !ticket) {
    return (
      <AccountLayout>
        <div className="web-tickets-page">
          <div style={{ background: '#fef2f2', padding: 24, borderRadius: 16, color: '#dc2626' }}>
            {error || 'Müraciət tapılmadı.'}
            <div style={{ marginTop: 16 }}>
              <Link to="/account/tickets" className="web-ticket-btn-primary">
                Müraciətlərə Qayıt
              </Link>
            </div>
          </div>
        </div>
      </AccountLayout>
    );
  }

  return (
    <AccountLayout>
      <div className="web-tickets-page">
      {/* Header */}
      <div className="web-ticket-details-top-nav">
        <Link
          to="/account/tickets"
          className="web-ticket-btn-secondary"
        >
          <ArrowLeft size={16} />
          <span>Bütün Müraciətlər</span>
        </Link>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED' && (
            <button
              type="button"
              onClick={() => setIsCloseModalOpen(true)}
              className="web-ticket-btn-secondary"
            >
              <CheckCircle2 size={16} />
              <span>Müraciəti Bağla</span>
            </button>
          )}

          {ticket.status !== 'RESOLVED' && ticket.status !== 'CLOSED' && ticket.status !== 'ESCALATED_TO_ADMIN' && (
            <button
              type="button"
              onClick={() => setIsEscalateModalOpen(true)}
              className="web-ticket-btn-escalate"
            >
              <ShieldAlert size={16} />
              <span>Moderatora Yönləndir (Mübahisə)</span>
            </button>
          )}
        </div>
      </div>

      <div className="web-ticket-details-header">
        <div className="web-ticket-meta-badges">
          <span className="web-ticket-badge-code">{ticket.ticketNumber}</span>
          {getStatusBadge(ticket.status)}
          <span className="web-ticket-badge-category">
            {getTicketCategoryLabel(ticket.category)}
          </span>
        </div>
        <h1 className="web-ticket-details-title">{ticket.subject}</h1>
      </div>

      {escalateSuccess && (
        <div className="web-ticket-alert-success">
          <CheckCircle2 size={18} />
          <div>
            <strong>Müraciətiniz SuperAdmin Moderator Komandasına yönləndirildi!</strong>
            <p>Məsələ müstəqil qaydada araşdırılacaq və tərəflərlə əlaqə saxlanılacaqdır.</p>
          </div>
        </div>
      )}

      {/* Ticket Details Summary Card */}
      <div className="web-ticket-summary-card">
        <div className="web-ticket-summary-grid">
          <div>
            <span className="web-ticket-label">Kateqoriya:</span>
            <div className="web-ticket-value">{getTicketCategoryLabel(ticket.category)}</div>
          </div>
          <div>
            <span className="web-ticket-label">Cavabdeh Tərəf:</span>
            <div className="web-ticket-value">
              {ticket.company?.name || 'TOURSALES Müştəri Dəstəyi'}
            </div>
          </div>
          {ticket.requestedRefund && (
            <div>
              <span className="web-ticket-label">Tələb Olunan Qaytarılma:</span>
              <div className="web-ticket-value highlight-amount">
                {ticket.requestedRefund} ₼
              </div>
            </div>
          )}
          {ticket.bookingId && (
            <div>
              <span className="web-ticket-label">Əlaqəli Sifariş:</span>
              <div className="web-ticket-value">
                <Link
                  to={`/account/bookings`}
                  className="web-ticket-booking-link"
                >
                  <span>{ticket.bookingId}</span>
                  <ExternalLink size={13} />
                </Link>
              </div>
            </div>
          )}
          <div>
            <span className="web-ticket-label">Açılma Tarixi:</span>
            <div className="web-ticket-value">
              {new Date(ticket.createdAt).toLocaleDateString('az-AZ', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </div>
          </div>
        </div>

        {ticket.description && (
          <div className="web-ticket-initial-desc">
            <span className="web-ticket-label">İlkin Müraciət Təsviri:</span>
            <p>{ticket.description}</p>
          </div>
        )}
      </div>

      {/* Messages Timeline Feed */}
      <div className="web-ticket-messages-wrapper">
        <h3 className="web-ticket-section-title">
          <MessageSquare size={18} />
          <span>Yazışma Tarixçəsi ({ticket.messages?.length || 0})</span>
        </h3>

        <div className="web-ticket-messages-feed">
          {ticket.messages && ticket.messages.map((m) => {
            const isUser = m.senderRole === 'USER';
            const isAdmin = m.senderRole === 'ADMIN';

            return (
              <div
                key={m.id}
                className={`web-ticket-msg-bubble ${isUser ? 'user' : isAdmin ? 'admin' : 'vendor'}`}
              >
                <div className="web-ticket-msg-author-row">
                  <div className="web-ticket-msg-author-info">
                    {isUser ? (
                      <User size={15} />
                    ) : isAdmin ? (
                      <ShieldAlert size={15} />
                    ) : (
                      <Building size={15} />
                    )}
                    <span className="web-ticket-msg-author-name">
                      {isUser
                        ? 'Siz'
                        : isAdmin
                        ? 'TOURSALES Baş Moderator'
                        : ticket.company?.name || 'Tur Meneceri'}
                    </span>
                  </div>
                  <span className="web-ticket-msg-time">
                    {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <div className="web-ticket-msg-text">{m.message}</div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Reply Composer */}
      {ticket.status !== 'CLOSED' && ticket.status !== 'RESOLVED' ? (
        <form onSubmit={handleSendReply} className="web-ticket-reply-box">
          <textarea
            rows={3}
            placeholder="Cavabınızı və ya tələbinizi ətraflı qeyd edin..."
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            disabled={sending}
          />
          <div className="web-ticket-reply-actions">
            <span className="web-ticket-reply-hint">
              Real-vaxtda sinxronlaşır • Tərəflər dərhal bildiriş alır
            </span>
            <button
              type="submit"
              disabled={sending || !replyText.trim()}
              className="web-ticket-btn-primary"
            >
              {sending ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Göndərilir...</span>
                </>
              ) : (
                <>
                  <Send size={16} />
                  <span>Cavab Göndər</span>
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="web-ticket-closed-callout">
          <CheckCircle2 size={20} color="#16a34a" />
          <span>Bu müraciət həll olunmuş və ya bağlanmış hesab edilir. Yeni sualınız varsa, yeni bilet aça bilərsiniz.</span>
        </div>
      )}

      {/* Escalation Modal */}
      {isEscalateModalOpen && (
        <div className="web-ticket-modal-backdrop" onClick={() => setIsEscalateModalOpen(false)}>
          <div className="web-ticket-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="web-ticket-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="web-ticket-modal-icon-wrap">
                  <ShieldAlert size={22} color="#dc2626" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Moderatora Yönləndir</h3>
                  <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                    Tur şirkəti ilə mübahisə yarandıqda SuperAdmin müstəqil araşdırma aparır
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="web-ticket-modal-close"
                onClick={() => setIsEscalateModalOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmEscalate} className="web-ticket-modal-body">
              <div className="web-ticket-field">
                <label>Əsas Səbəb *</label>
                <select
                  value={escalateReasonPreset}
                  onChange={(e) => setEscalateReasonPreset(e.target.value)}
                >
                  {ESCALATION_REASONS.map((r, idx) => (
                    <option key={idx} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="web-ticket-field">
                <label>
                  Mübahisənin Təfərrüatları {escalateReasonPreset.startsWith('Digər') ? '*' : '(İxtiyari)'}
                </label>
                <textarea
                  rows={4}
                  required={escalateReasonPreset.startsWith('Digər')}
                  placeholder="Baş verən hadisəni, ziyanı və platformadan tələbinizi detallı izah edin..."
                  value={escalateCustomText}
                  onChange={(e) => setEscalateCustomText(e.target.value)}
                />
              </div>

              <div className="web-ticket-modal-footer">
                <button
                  type="button"
                  className="web-ticket-btn-secondary"
                  onClick={() => setIsEscalateModalOpen(false)}
                  disabled={escalating}
                >
                  Ləğv Et
                </button>
                <button
                  type="submit"
                  className="web-ticket-btn-escalate-confirm"
                  disabled={escalating}
                >
                  {escalating ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Yönləndirilir...</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert size={16} />
                      <span>Moderatora Təqdim Et</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmModal
        isOpen={isCloseModalOpen}
        title="Müraciəti Bağla"
        message="Bu dəstək müraciətini bağlamaq istədiyinizə əminsiniz? Bağlandıqdan sonra yeni cavab əlavə edə bilməyəcəksiniz."
        confirmText="Müraciəti Bağla"
        cancelText="Ləğv Et"
        variant="warning"
        isLoading={isClosing}
        onConfirm={handleCloseTicket}
        onCancel={() => setIsCloseModalOpen(false)}
      />
      </div>
    </AccountLayout>
  );
};
