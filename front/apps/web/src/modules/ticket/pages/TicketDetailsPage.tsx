'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from '@/shared/navigation';
import {
  ArrowLeft,
  Send,
  ShieldAlert,
  CheckCircle2,
  Loader2,
  Clock,
  User,
  Headphones,
  ExternalLink,
  MessageSquare,
  X,
  Paperclip,
  FileText,
  Download,
  Star,
  RotateCcw,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { ConfirmModal, resolveMediaUrl } from '@toursales/ui';
import { ticketApi, UploadedAttachment } from '../api/ticketApi';
import {
  REFUND_STEPS,
  getPriorityLabel,
  getRefundStageMeta,
  getTicketCategoryLabel,
  getTicketStatusInfo,
} from '../utils/ticketLabels';
import { SupportTicket } from '@toursales/types';
import { useSocket } from '../../../shared/context/SocketContext';
import { useToast } from '../../../shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import './CustomerTicketsPage.css';

const ESCALATION_REASONS = [
  'Tərəfdaş şirkət 24 saatdır cavab vermir və ya müraciəti gecikdirir',
  'Qanuni geri qaytarılma (Refund) siyasətindən əsassız imtina edildi',
  'Göstərilən xidmət təsvir edilən standart və keyfiyyətə uyğun olmadı',
  'Bələdçi və ya nəqliyyatla bağlı ciddi qayda pozuntusu baş verdi',
  'Digər əsaslı səbəb (aşağıda izah edin)',
];

const RATING_LABELS: Record<number, string> = {
  1: 'Çox zəif',
  2: 'Zəif',
  3: 'Normal',
  4: 'Yaxşı',
  5: 'Əla',
};

const getStatusBadge = (status: string, requesterType?: string) => {
  const info = getTicketStatusInfo(status, requesterType);
  return <span className={`web-ticket-badge-status ${info.badgeClass}`}>{info.label}</span>;
};

const isImageAttachment = (att: { name?: string; url?: string; type?: string }) => {
  if (att.type?.startsWith('image/')) return true;
  const target = (att.name || att.url || '').toLowerCase();
  return /\.(jpg|jpeg|png|gif|webp)$/i.test(target);
};

export const TicketDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { joinTicket, leaveTicket, socketService, playChime } = useSocket();
  const { success, error: toastError, info } = useToast();

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState('');
  const [replyAttachments, setReplyAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sending, setSending] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Star rating state
  const [starHover, setStarHover] = useState(0);
  const [selectedStars, setSelectedStars] = useState<number>(0);
  const [ratingComment, setRatingComment] = useState('');
  const [submittingRating, setSubmittingRating] = useState(false);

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
      if (data?.rating) {
        setSelectedStars(data.rating);
        setRatingComment(data.ratingComment || '');
      }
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

    const unsubReply = socketService.onTicketReply((data: any) => {
      if (data.ticketId === id && data.reply) {
        const vis = data.reply.visibility || (data.reply.isInternalNote ? 'INTERNAL_NOTE' : 'PUBLIC');
        if (vis !== 'PUBLIC' || data.reply.isInternalNote || data.reply.senderRole === 'VENDOR') {
          return;
        }
        if (data.reply.senderRole !== 'USER') {
          playChime();
          info('Support mütəxəssisindən yeni cavab daxil oldu.');
          ticketApi.markAsRead(id).catch(() => {});
        }

        setTicket((prev) => {
          if (!prev) return null;
          const currentMsgs = prev.messages || [];
          if (currentMsgs.some((m) => m.id === data.reply.id)) return prev;

          return {
            ...prev,
            ...(data.ticket || {}),
            unreadByRequester: false,
            hasUnreadReply: false,
            status: data.ticket?.status || prev.status,
            messages: [...currentMsgs, data.reply],
          };
        });
      }
    });

    const unsubStatus = socketService.onTicketStatusChange((data: any) => {
      if (data.ticketId === id && data.ticket) {
        setTicket((prev) => (prev ? { ...prev, ...data.ticket, status: data.ticket.status } : null));
        const label = getTicketStatusInfo(data.ticket.status, data.ticket.requesterType).label;
        info(`Müraciətin statusu yeniləndi: ${label}`);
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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploadingFile(true);
    try {
      for (const f of files) {
        const uploaded = await ticketApi.uploadAttachment(f);
        setReplyAttachments((prev) => [...prev, uploaded]);
      }
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Fayl yüklənərkən xəta baş verdi.'));
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || (!replyText.trim() && replyAttachments.length === 0) || sending) return;

    const text = replyText.trim() || 'Fayl əlavə edildi';
    setSending(true);
    try {
      const payloadAttachments =
        replyAttachments.length > 0
          ? replyAttachments.map((a) => ({ url: a.url, name: a.name, size: a.size, type: a.type }))
          : undefined;
      const reply = await ticketApi.replyTicket(id, {
        message: text,
        attachments: payloadAttachments,
      });
      setReplyText('');
      setReplyAttachments([]);
      setTicket((prev) => {
        if (!prev) return null;
        const currentMsgs = prev.messages || [];
        if (currentMsgs.some((m) => m.id === reply.id)) return prev;
        return {
          ...prev,
          status: 'CUSTOMER_REPLY',
          turnOwner: 'SUPPORT',
          autoCloseWarnedAt: null,
          messages: [
            ...currentMsgs,
            {
              ...reply,
              attachmentsList: payloadAttachments || [],
            },
          ],
        };
      });
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Cavab göndərilərkən xəta baş verdi.'));
    } finally {
      setSending(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || selectedStars < 1 || submittingRating) return;
    setSubmittingRating(true);
    try {
      const updated = await ticketApi.rateTicket(id, {
        rating: selectedStars,
        comment: ratingComment.trim() || undefined,
      });
      setTicket((prev) => (prev ? { ...prev, ...updated } : updated));
      success('Qiymətləndirməniz üçün təşəkkür edirik!');
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Qiymətləndirmə göndərilmədi.'));
    } finally {
      setSubmittingRating(false);
    }
  };

  const handleConfirmEscalate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;

    const finalReason =
      escalateReasonPreset === 'Digər əsaslı səbəb (aşağıda izah edin)'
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
      setTicket((prev) => (prev ? { ...prev, ...updated, status: updated?.status || 'CLOSED' } : null));
      setIsCloseModalOpen(false);
      success('Bilet uğurla bağlandı.');
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Bilet bağlanarkən xəta baş verdi.'));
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
                Biletlərə Qayıt
              </Link>
            </div>
          </div>
        </div>
      </AccountLayout>
    );
  }

  const statusMeta = getTicketStatusInfo(ticket.status, ticket.requesterType);
  const publicMessages = (ticket.messages || []).filter((m) => {
    const vis = (m.visibility || (m.isInternalNote ? 'INTERNAL_NOTE' : 'PUBLIC')).toUpperCase();
    if (m.isInternalNote || vis !== 'PUBLIC') return false;
    if ((ticket.requesterType || 'CUSTOMER') === 'CUSTOMER' && m.senderRole === 'VENDOR') return false;
    return true;
  });

  const showRefundCard =
    ticket.department === 'CANCELLATION_REFUND' ||
    ticket.category === 'REFUND_REQUEST' ||
    ticket.requestedRefund !== null && ticket.requestedRefund !== undefined ||
    ticket.approvedRefund !== null && ticket.approvedRefund !== undefined;

  const refundStageMeta = getRefundStageMeta(ticket.refundStage);
  const canRateTicket =
    Boolean(ticket.answeredAt) ||
    ['ANSWERED', 'CUSTOMER_REPLY', 'CLOSED', 'RESOLVED', 'WAITING_CUSTOMER'].includes(
      String(ticket.status || '').toUpperCase()
    );

  return (
    <AccountLayout>
      <div className="web-tickets-page">
        {/* Top Nav */}
        <div className="web-ticket-details-top-nav">
          <Link to="/account/tickets" className="web-ticket-btn-secondary">
            <ArrowLeft size={16} />
            <span>Bütün Biletlər</span>
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {!statusMeta.isClosed && (
              <button
                type="button"
                onClick={() => setIsCloseModalOpen(true)}
                className="web-ticket-btn-secondary"
              >
                <CheckCircle2 size={16} />
                <span>Bileti Bağla</span>
              </button>
            )}

            {!statusMeta.isClosed && ticket.status !== 'ESCALATED_TO_ADMIN' && (
              <button
                type="button"
                onClick={() => setIsEscalateModalOpen(true)}
                className="web-ticket-btn-escalate"
              >
                <ShieldAlert size={16} />
                <span>Moderatora Yönləndir</span>
              </button>
            )}
          </div>
        </div>

        {ticket.parentTicket && (
          <div className="web-ticket-parent-banner" style={{ marginBottom: 14 }}>
            <Clock size={16} />
            <div style={{ flex: 1 }}>
              <strong>Köhnə bağlı bilet əsasında açılıb:</strong>{' '}
              <span>{ticket.parentTicket.ticketNumber} — {ticket.parentTicket.subject}</span>
            </div>
            <Link to={`/account/tickets/${ticket.parentTicket.id}`} className="web-ticket-parent-link">
              Köhnə biletə keçid
            </Link>
          </div>
        )}

        {ticket.followUpTickets && ticket.followUpTickets.length > 0 && (
          <div className="web-ticket-parent-banner followup" style={{ marginBottom: 14 }}>
            <MessageSquare size={16} />
            <div style={{ flex: 1 }}>
              <strong>Bu biletdən açılmış yeni bilet:</strong>{' '}
              {ticket.followUpTickets.map((ft) => (
                <Link key={ft.id} to={`/account/tickets/${ft.id}`} className="web-ticket-parent-link" style={{ marginRight: 10 }}>
                  {ft.ticketNumber} — {ft.subject}
                </Link>
              ))}
            </div>
          </div>
        )}

        <div className="web-ticket-details-header">
          <div className="web-ticket-meta-badges">
            <span className="web-ticket-badge-code">{ticket.ticketNumber}</span>
            {getStatusBadge(ticket.status, ticket.requesterType)}
            <span className="web-ticket-badge-category">
              {getTicketCategoryLabel(ticket.department || ticket.category)}
            </span>
            <span className={`web-ticket-turn-pill ${statusMeta.turnOwner.toLowerCase()}`}>
              Növbə: {statusMeta.turnLabel}
            </span>
          </div>
          <h1 className="web-ticket-details-title">{ticket.subject}</h1>
        </div>

        {statusMeta.code === 'ANSWERED' && (
          <div className={`web-ticket-sla-notice ${ticket.autoCloseWarnedAt ? 'warned' : ''}`}>
            <Clock size={18} />
            <div>
              {ticket.autoCloseWarnedAt ? (
                <>
                  <strong>Avto-bağlanma xəbərdarlığı!</strong>{' '}
                  <span>
                    Bu biletə 5 gündür cavab yazılmadığı üçün xəbərdarlıq edilib. 2 gün ərzində cavab verilməzsə bilet avtomatik bağlanacaq.
                  </span>
                </>
              ) : (
                <span>
                  Support cavab verib (növbə sizdədir). 5 gün cavab yazılmasa xəbərdarlıq göndəriləcək, 2 gün sonra isə bilet avtomatik bağlanacaq.
                </span>
              )}
            </div>
          </div>
        )}

        {escalateSuccess && (
          <div className="web-ticket-alert-success">
            <CheckCircle2 size={18} />
            <div>
              <strong>Müraciətiniz SuperAdmin Moderator Komandasına yönləndirildi!</strong>
              <p>Məsələ müstəqil qaydada araşdırılacaq və sizinlə əlaqə saxlanılacaq.</p>
            </div>
          </div>
        )}

        {/* Ticket Summary Meta Card */}
        <div className="web-ticket-summary-card">
          <div className="web-ticket-summary-grid">
            <div>
              <span className="web-ticket-label">Şöbə:</span>
              <div className="web-ticket-value">{getTicketCategoryLabel(ticket.department || ticket.category)}</div>
            </div>
            <div>
              <span className="web-ticket-label">Support İşçisi:</span>
              <div className="web-ticket-value">
                {ticket.assignedAdmin?.name || 'Növbətçi Support Mütəxəssisi'}
              </div>
            </div>
            <div>
              <span className="web-ticket-label">Prioritet:</span>
              <div className="web-ticket-value">{getPriorityLabel(ticket.priority)}</div>
            </div>
            <div>
              <span className="web-ticket-label">Növbə Kimdədir:</span>
              <div className="web-ticket-value">{statusMeta.turnLabel}</div>
            </div>
            {ticket.bookingId && (
              <div>
                <span className="web-ticket-label">Əlaqəli Sifariş:</span>
                <div className="web-ticket-value">
                  <Link to="/account/bookings" className="web-ticket-booking-link">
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

          {ticket.attachmentsList && ticket.attachmentsList.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <span className="web-ticket-label" style={{ display: 'block', marginBottom: 8 }}>
                Əlavə Edilmiş Fayllar ({ticket.attachmentsList.length}):
              </span>
              <div className="web-ticket-attachments-bar">
                {ticket.attachmentsList.map((att, idx) => {
                  const fullUrl = resolveMediaUrl(att.url);
                  return (
                    <a
                      key={idx}
                      href={fullUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="web-ticket-file-link-card"
                    >
                      {isImageAttachment(att) ? (
                        <img src={fullUrl} alt={att.name} className="web-ticket-file-thumb" />
                      ) : (
                        <FileText size={16} color="#2563eb" />
                      )}
                      <span>{att.name}</span>
                      <Download size={14} color="#64748b" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Refund Tracker Card */}
        {showRefundCard && (
          <div className="web-ticket-refund-panel">
            <div className="web-ticket-refund-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <RotateCcw size={18} color="#2563eb" />
                <h3>Geri Ödəniş Məlumatları və Mərhələ</h3>
              </div>
              <span className={`web-refund-stage-badge ${refundStageMeta.isRejected ? 'rejected' : ''}`}>
                {refundStageMeta.label}
              </span>
            </div>

            <div className="web-ticket-refund-amounts">
              <div className="web-refund-amt-box">
                <span>Tələb olunan məbləğ</span>
                <strong>{ticket.requestedRefund !== null && ticket.requestedRefund !== undefined ? `${ticket.requestedRefund} AZN` : '—'}</strong>
              </div>
              <div className="web-refund-amt-box approved">
                <span>Təsdiqlənən məbləğ</span>
                <strong>
                  {ticket.approvedRefund !== null && ticket.approvedRefund !== undefined
                    ? `${ticket.approvedRefund} AZN`
                    : 'Dəyərləndirilir'}
                </strong>
              </div>
            </div>

            <div className="web-refund-stepper">
              {REFUND_STEPS.map((st, idx) => {
                const isDone = !refundStageMeta.isRejected && idx <= refundStageMeta.stepIndex;
                const isRejectedStep = refundStageMeta.isRejected && idx === 2;
                return (
                  <div
                    key={st.key}
                    className={`web-refund-step ${isDone ? 'done' : ''} ${isRejectedStep ? 'rejected' : ''}`}
                  >
                    <div className="web-refund-step-dot">{idx + 1}</div>
                    <span>{isRejectedStep ? 'İmtina edildi' : st.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Messages Timeline Feed (Yalnız müştəriyə açıq cavablar) */}
        <div className="web-ticket-messages-wrapper">
          <h3 className="web-ticket-section-title">
            <MessageSquare size={18} />
            <span>Yazışma Tarixçəsi ({publicMessages.length})</span>
          </h3>

          <div className="web-ticket-messages-feed">
            {publicMessages.map((m) => {
              const isUser = m.senderRole === 'USER';

              return (
                <div
                  key={m.id}
                  className={`web-ticket-msg-bubble ${isUser ? 'user' : 'admin'}`}
                >
                  <div className="web-ticket-msg-author-row">
                    <div className="web-ticket-msg-author-info">
                      {isUser ? <User size={15} /> : <Headphones size={15} />}
                      <span className="web-ticket-msg-author-name">
                        {isUser
                          ? 'Siz'
                          : m.sender?.name || ticket.assignedAdmin?.name || 'Support Mütəxəssisi'}
                      </span>
                    </div>
                    <span className="web-ticket-msg-time">
                      {new Date(m.createdAt).toLocaleString('az-AZ', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <div className="web-ticket-msg-text">{m.message}</div>

                  {m.attachmentsList && m.attachmentsList.length > 0 && (
                    <div className="web-ticket-attachments-bar" style={{ marginTop: 10 }}>
                      {m.attachmentsList.map((att, idx) => {
                        const fullUrl = resolveMediaUrl(att.url);
                        return (
                          <a
                            key={idx}
                            href={fullUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="web-ticket-file-link-card msg-level"
                          >
                            {isImageAttachment(att) ? (
                              <img src={fullUrl} alt={att.name} className="web-ticket-file-thumb" />
                            ) : (
                              <FileText size={14} color="#2563eb" />
                            )}
                            <span>{att.name}</span>
                            <Download size={12} color="#64748b" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Reply Composer or Closed Box */}
        {!statusMeta.isClosed ? (
          <form onSubmit={handleSendReply} className="web-ticket-reply-box">
            <input
              type="file"
              ref={fileInputRef}
              multiple
              style={{ display: 'none' }}
              onChange={handleFileUpload}
            />

            {replyAttachments.length > 0 && (
              <div className="web-ticket-attachments-bar" style={{ marginBottom: 10 }}>
                {replyAttachments.map((att, idx) => (
                  <div key={`${att.url}-${idx}`} className="web-ticket-attachment-chip">
                    <FileText size={13} />
                    <span>{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Faylı sil"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={3}
              placeholder="Cavabınızı ətraflı yazın..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              disabled={sending}
            />
            <div className="web-ticket-reply-actions">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="web-ticket-btn-secondary"
                  disabled={uploadingFile}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingFile ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />}
                  <span>{uploadingFile ? 'Yüklənir...' : 'Fayl əlavə et'}</span>
                </button>
                <span className="web-ticket-reply-hint">
                  Cavab göndərdikdə status avtomatik "Müştəri cavabı" olaraq yenilənir
                </span>
              </div>

              <button
                type="submit"
                disabled={sending || uploadingFile || (!replyText.trim() && replyAttachments.length === 0)}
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
              <CheckCircle2 size={20} color="#475569" />
              <div>
                <strong>Bu bilet bağlıdır və yenidən açıla bilməz.</strong>
                {ticket.autoClosed && (
                  <div style={{ fontSize: '0.82rem', color: '#64748b', marginTop: 2 }}>
                    Cavab gözləmə müddəti bitdiyi üçün avtomatik bağlanıb.
                  </div>
                )}
              </div>
            </div>
            <Link
              to={`/account/tickets/new?parentTicketId=${encodeURIComponent(ticket.id)}`}
              className="web-ticket-btn-primary"
              style={{ whiteSpace: 'nowrap' }}
            >
              Yeni bilet aç
            </Link>
          </div>
        )}

        {/* Star Rating Card (Ulduz ver) */}
        {canRateTicket && (
          <div className="web-ticket-rating-card">
            <div className="web-ticket-rating-header">
              <Star size={18} color="#f59e0b" fill="#f59e0b" />
              <div>
                <h3>Support Xidmətini Qiymətləndirin</h3>
                <p>
                  {ticket.rating
                    ? `Verdiyiniz qiymət: ${ticket.rating} / 5 ulduz`
                    : 'Dəstək əməkdaşımızın cavabından nə dərəcədə razı qaldınız?'}
                </p>
              </div>
            </div>

            <form onSubmit={handleSubmitRating} className="web-ticket-rating-form">
              <div className="web-ticket-stars-row">
                {[1, 2, 3, 4, 5].map((starVal) => {
                  const active = (starHover || selectedStars || ticket.rating || 0) >= starVal;
                  return (
                    <button
                      key={starVal}
                      type="button"
                      className={`web-ticket-star-btn ${active ? 'filled' : ''}`}
                      onMouseEnter={() => setStarHover(starVal)}
                      onMouseLeave={() => setStarHover(0)}
                      onClick={() => setSelectedStars(starVal)}
                      aria-label={`${starVal} ulduz`}
                    >
                      <Star size={26} fill={active ? '#f59e0b' : 'none'} />
                    </button>
                  );
                })}
                {(starHover || selectedStars || ticket.rating) ? (
                  <span className="web-ticket-star-label">
                    {RATING_LABELS[starHover || selectedStars || ticket.rating || 5]}
                  </span>
                ) : null}
              </div>

              <div className="web-ticket-rating-inputs">
                <input
                  type="text"
                  placeholder="Qiymətləndirmə qeydi (ixtiyari)..."
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                />
                <button
                  type="submit"
                  className="web-ticket-btn-primary"
                  disabled={submittingRating || selectedStars < 1}
                >
                  {submittingRating ? 'Göndərilir...' : ticket.rating ? 'Qiyməti Yenilə' : 'Qiymət Ver'}
                </button>
              </div>
            </form>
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
                    placeholder="Baş verən hadisəni və platformadan tələbinizi detallı izah edin..."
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
          title="Bileti Bağla"
          message="Bu dəstək biletini bağlamaq istədiyinizə əminsiniz? Bağlandıqdan sonra yeni cavab əlavə edə bilməyəcəksiniz."
          confirmText="Bileti Bağla"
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
