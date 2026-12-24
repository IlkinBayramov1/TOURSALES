import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  AlertCircle,
  CheckCircle2,
  Loader2,
  MessageSquare,
  Plus,
  Link2,
  Clock,
  Paperclip,
  FileText,
  Download,
  Star,
  UserCheck,
  X,
  Lock,
} from 'lucide-react';
import { resolveMediaUrl } from '@toursales/ui';
import { SupportTicket } from '@toursales/types';
import { vendorSupportApi } from '../../api/vendorSupportApi';
import { useVendorAuth } from '../../../../shared/context/VendorAuthContext';
import vendorSocketService, { playNotificationSound } from '../../../../shared/services/vendorSocketService';
import {
  getPriorityLabel,
  getVendorDepartmentLabel,
  getVendorTicketStatusInfo,
  isAccountantFinanceDepartment,
} from '../../utils/vendorTicketLabels';
import './VendorTicketsPage.css';

const RATING_LABELS: Record<number, string> = {
  1: 'Çox zəif',
  2: 'Zəif',
  3: 'Normal',
  4: 'Yaxşı',
  5: 'Əla',
};

const isImageAttachment = (att: { name?: string; type?: string; url?: string }) => {
  const t = (att.type || '').toLowerCase();
  const n = (att.name || att.url || '').toLowerCase();
  return t.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(n);
};

export const VendorTicketDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeAgencyRole } = useVendorAuth();
  const isAccountant = activeAgencyRole === 'ACCOUNTANT';

  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const [replyMessage, setReplyMessage] = useState('');
  const [replyAttachments, setReplyAttachments] = useState<
    Array<{ url: string; name: string; size?: number; type?: string }>
  >([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [closing, setClosing] = useState(false);

  const [starHover, setStarHover] = useState<number>(0);
  const [selectedStars, setSelectedStars] = useState<number>(0);
  const [ratingComment, setRatingComment] = useState<string>('');
  const [submittingRating, setSubmittingRating] = useState(false);

  const feedEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchTicketDetails = useCallback(async () => {
    if (!id) return;
    try {
      setError(null);
      const data = await vendorSupportApi.getTicket(id);
      if (data.requesterType && data.requesterType !== 'AGENCY') {
        setError('Müştəri biletlərinə və şikayətlərinə giriş icazəniz yoxdur.');
        setTicket(null);
        return;
      }
      if (isAccountant && !isAccountantFinanceDepartment(data.department || data.category)) {
        setError('Mühasib (ACCOUNTANT) yalnız Maliyyə və Çıxarış şöbəsinin biletlərinə baxa bilər.');
        setTicket(null);
        return;
      }
      setTicket(data);
      if (data.rating) {
        setSelectedStars(data.rating);
        setRatingComment(data.ratingComment || '');
      }
      if (data.unreadByRequester || data.hasUnreadReply) {
        vendorSupportApi.markTicketAsRead(id).catch(() => {});
      }
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Bilet detalları yüklənə bilmədi.');
    } finally {
      setLoading(false);
    }
  }, [id, isAccountant]);

  useEffect(() => {
    fetchTicketDetails();
  }, [fetchTicketDetails]);

  useEffect(() => {
    if (!id) return;
    vendorSocketService.connect();
    vendorSocketService.joinTicket(id);

    const unsubReply = vendorSocketService.onTicketReply(({ ticketId: evtTicketId, reply, ticket: evtTicket }) => {
      if (evtTicketId !== id) return;
      if (reply?.isInternalNote || (reply?.visibility && reply.visibility !== 'PUBLIC')) return;

      playNotificationSound();
      setTicket((prev) => {
        if (!prev) return prev;
        const alreadyExists = (prev.messages || []).some((m) => m.id === reply.id);
        if (alreadyExists) {
          return evtTicket ? { ...prev, ...evtTicket, messages: prev.messages } : prev;
        }
        return {
          ...prev,
          ...(evtTicket || {}),
          messages: [...(prev.messages || []), reply],
        };
      });
      vendorSupportApi.markTicketAsRead(id).catch(() => {});
      setTimeout(() => feedEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 120);
    });

    const unsubStatus = vendorSocketService.onTicketStatusChange(({ ticketId: evtTicketId, ticket: evtTicket }) => {
      if (evtTicketId !== id) return;
      playNotificationSound();
      if (evtTicket) {
        setTicket((prev) => (prev ? { ...prev, ...evtTicket } : prev));
      } else {
        fetchTicketDetails();
      }
    });

    return () => {
      unsubReply();
      unsubStatus();
      vendorSocketService.leaveTicket(id);
    };
  }, [id, fetchTicketDetails]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setError(null);
    try {
      const uploaded = await vendorSupportApi.uploadFile(file);
      setReplyAttachments((prev) => [
        ...prev,
        {
          url: uploaded.url,
          name: uploaded.originalName || uploaded.filename || file.name,
          size: uploaded.size,
          type: uploaded.mimetype,
        },
      ]);
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Fayl yüklənə bilmədi.');
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !replyMessage.trim() || sendingReply) return;

    setSendingReply(true);
    setError(null);
    setSuccessNotice(null);
    try {
      await vendorSupportApi.replyTicket(id, {
        message: replyMessage.trim(),
        visibility: 'PUBLIC',
        attachments: replyAttachments.length > 0 ? replyAttachments : undefined,
      });
      setReplyMessage('');
      setReplyAttachments([]);
      await fetchTicketDetails();
      setTimeout(() => feedEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 150);
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Cavab göndərilə bilmədi.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!id || closing) return;
    setClosing(true);
    setError(null);
    setSuccessNotice(null);
    try {
      const updated = await vendorSupportApi.updateTicket(id, { status: 'CLOSED' });
      setTicket(updated);
      setSuccessNotice('Bilet agentlik tərəfindən bağlandı. Davam etmək üçün köhnə biletə istinadla yeni bilet aça bilərsiniz.');
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Bilet bağlanarkən xəta baş verdi.');
    } finally {
      setClosing(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || selectedStars < 1 || submittingRating) return;
    setSubmittingRating(true);
    setError(null);
    setSuccessNotice(null);
    try {
      const updated = await vendorSupportApi.rateTicket(id, {
        rating: selectedStars,
        comment: ratingComment.trim() || undefined,
      });
      setTicket(updated);
      setSuccessNotice('Support xidmətinə verdiyiniz qiymət qeydə alındı.');
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Qiymətləndirmə göndərilə bilmədi.');
    } finally {
      setSubmittingRating(false);
    }
  };

  if (loading) {
    return (
      <div className="vendor-tickets-page" style={{ display: 'flex', justifyContent: 'center', padding: '100px 20px' }}>
        <Loader2 size={36} className="animate-spin" color="#2563eb" />
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="vendor-tickets-page">
        <div className="vendor-ticket-alert-error">
          <AlertCircle size={20} />
          <div>
            <strong>Giriş məhduddur və ya bilet tapılmadı:</strong>
            <p style={{ margin: '4px 0 0' }}>{error || 'Bilet mövcud deyil.'}</p>
            <Link to="/tickets" className="vendor-ticket-btn-primary" style={{ marginTop: 14, display: 'inline-flex' }}>
              Biletlərə qayıt
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const statusMeta = getVendorTicketStatusInfo(ticket.status);

  // Daxili qeydləri və gizli yazışmaları tam süz
  const publicMessages = (ticket.messages || []).filter((m) => {
    if (m.isInternalNote) return false;
    if (m.visibility && m.visibility !== 'PUBLIC') return false;
    return true;
  });

  const canRateTicket =
    Boolean(ticket.answeredAt) ||
    ['ANSWERED', 'AGENCY_REPLY', 'CLOSED', 'RESOLVED', 'WAITING_VENDOR'].includes(
      String(ticket.status || '').toUpperCase()
    ) ||
    publicMessages.some((m) => m.senderRole === 'ADMIN' && m.senderId !== 'SYSTEM');

  const canOperateOnTicket = !isAccountant || isAccountantFinanceDepartment(ticket.department || ticket.category);

  const renderRelatedSummary = () => {
    if (ticket.relatedPayout) {
      return (
        <Link to="/finance" className="vendor-ticket-object-link">
          Çıxarış: {ticket.relatedPayout.id} — {ticket.relatedPayout.amount} AZN ({ticket.relatedPayout.status})
        </Link>
      );
    }
    if (ticket.relatedBooking) {
      return (
        <Link to="/bookings" className="vendor-ticket-object-link">
          Sifariş: {ticket.relatedBooking.id} — {ticket.relatedBooking.tourTitle || ticket.relatedBooking.title || 'Tur sifarişi'}
        </Link>
      );
    }
    if (ticket.relatedTour) {
      return (
        <Link to="/tours" className="vendor-ticket-object-link">
          Tur: {ticket.relatedTour.title}
        </Link>
      );
    }
    if (ticket.relatedTender) {
      return (
        <span className="vendor-ticket-object-link">
          Tender: {ticket.relatedTender.requestNumber || ticket.customTourRequestId} — {ticket.relatedTender.title}
        </span>
      );
    }
    return <span>—</span>;
  };

  return (
    <div className="vendor-tickets-page">
      <div className="vendor-ticket-details-top-nav">
        <Link to="/tickets" className="vendor-ticket-btn-secondary">
          <ArrowLeft size={16} />
          <span>Biletlərə Qayıt</span>
        </Link>

        {!statusMeta.isClosed && canOperateOnTicket && (
          <button
            type="button"
            className="vendor-ticket-btn-danger-outline"
            disabled={closing}
            onClick={handleCloseTicket}
          >
            {closing ? <Loader2 size={15} className="animate-spin" /> : <X size={15} />}
            <span>Bileti Bağla</span>
          </button>
        )}
      </div>

      {isAccountant && (
        <div className="vendor-ticket-rbac-banner">
          <Lock size={15} />
          <span>Mühasib (ACCOUNTANT) icazəsi ilə maliyyə biletinə baxırsınız. Cavab yazmaq, fayl göndərmək, bağlamaq və ulduz vermək aktivdir.</span>
        </div>
      )}

      {ticket.parentTicket && (
        <div className="vendor-ticket-parent-banner">
          <Link2 size={16} color="#2563eb" />
          <span>
            <strong>Əvvəlki bağlı bilet:</strong> {ticket.parentTicket.ticketNumber} — {ticket.parentTicket.subject}
          </span>
          <Link to={`/tickets/${ticket.parentTicket.id}`} className="vendor-ticket-parent-link">
            Köhnə bileti aç →
          </Link>
        </div>
      )}

      {ticket.followUpTickets && ticket.followUpTickets.length > 0 && (
        <div className="vendor-ticket-parent-banner followup">
          <Link2 size={16} color="#2563eb" />
          <span>
            <strong>Bu bilet əsasında açılmış yeni bilet:</strong>{' '}
            {ticket.followUpTickets.map((ft) => (
              <Link key={ft.id} to={`/tickets/${ft.id}`} className="vendor-ticket-parent-link" style={{ marginLeft: 8 }}>
                {ft.ticketNumber} ({ft.subject})
              </Link>
            ))}
          </span>
        </div>
      )}

      <div className="vendor-ticket-details-header">
        <div className="vendor-ticket-meta-badges">
          <span className="vendor-ticket-badge-code">{ticket.ticketNumber}</span>
          <span className={`vendor-ticket-badge-status ${statusMeta.badgeClass}`}>
            {statusMeta.isClosed && <CheckCircle2 size={12} />}
            <span>{statusMeta.label}</span>
          </span>
          <span className="vendor-ticket-badge-category">
            {getVendorDepartmentLabel(ticket.department || ticket.category)}
          </span>
          <span className={`vendor-ticket-turn-pill ${statusMeta.turnOwner.toLowerCase()}`}>
            Növbə: {statusMeta.turnLabel}
          </span>
        </div>
        <h1 className="vendor-ticket-details-title">{ticket.subject}</h1>
      </div>

      {statusMeta.code === 'ANSWERED' && (
        <div className={`vendor-ticket-sla-notice ${ticket.autoCloseWarnedAt ? 'warned' : ''}`}>
          <Clock size={16} />
          <div>
            {ticket.autoCloseWarnedAt
              ? 'Diqqət: 5 gündür cavab gözlənilir. 2 gün ərzində cavab yazılmasa bilet avtomatik Bağlı statusuna keçəcək.'
              : 'Support cavabı göndərildi. 5 gün cavab verilməsə xəbərdarlıq, daha sonra 2 gün ərzində cavab gəlməsə avtomatik bağlanma tətbiq edilir.'}
          </div>
        </div>
      )}

      {successNotice && (
        <div className="vendor-ticket-alert-success">
          <CheckCircle2 size={18} />
          <span>{successNotice}</span>
        </div>
      )}

      {error && (
        <div className="vendor-ticket-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Bilet Məlumat Kartı */}
      <div className="vendor-ticket-summary-card">
        <div className="vendor-ticket-summary-grid">
          <div>
            <span className="vendor-ticket-label">Şöbə:</span>
            <div className="vendor-ticket-value">
              {getVendorDepartmentLabel(ticket.department || ticket.category)}
            </div>
          </div>
          <div>
            <span className="vendor-ticket-label">Support İşçisi:</span>
            <div className="vendor-ticket-value" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <UserCheck size={14} color="#2563eb" />
              <span>{ticket.assignedAdmin?.name || 'Təyin olunmayıb'}</span>
            </div>
          </div>
          <div>
            <span className="vendor-ticket-label">Prioritet:</span>
            <div className="vendor-ticket-value">{getPriorityLabel(ticket.priority)}</div>
          </div>
          <div>
            <span className="vendor-ticket-label">Açan Əməkdaş:</span>
            <div className="vendor-ticket-value">{ticket.user?.name || 'Şirkət Əməkdaşı'}</div>
          </div>
          <div>
            <span className="vendor-ticket-label">Əlaqəli Obyekt:</span>
            <div className="vendor-ticket-value">{renderRelatedSummary()}</div>
          </div>
          <div>
            <span className="vendor-ticket-label">Açılma Tarixi:</span>
            <div className="vendor-ticket-value">
              {new Date(ticket.createdAt).toLocaleString('az-AZ')}
            </div>
          </div>
        </div>

        <div className="vendor-ticket-initial-desc">
          <span className="vendor-ticket-label">İlkin Müraciət Mətni:</span>
          <p>{ticket.description}</p>
        </div>

        {ticket.attachmentsList && ticket.attachmentsList.length > 0 && (
          <div style={{ marginTop: 14 }}>
            <span className="vendor-ticket-label" style={{ display: 'block', marginBottom: 8 }}>
              Əlavə Edilmiş Fayllar ({ticket.attachmentsList.length}):
            </span>
            <div className="vendor-ticket-attachments-bar">
              {ticket.attachmentsList.map((att, idx) => {
                const fullUrl = resolveMediaUrl(att.url);
                return (
                  <a
                    key={idx}
                    href={fullUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="vendor-ticket-file-link-card"
                  >
                    {isImageAttachment(att) ? (
                      <img src={fullUrl} alt={att.name} className="vendor-ticket-file-thumb" />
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

      {/* Yazışma Tarixçəsi */}
      <div className="vendor-ticket-messages-wrapper">
        <h3 className="vendor-ticket-section-title">
          <MessageSquare size={18} />
          <span>Yazışma Tarixçəsi ({publicMessages.length})</span>
        </h3>

        <div className="vendor-ticket-messages-feed">
          {publicMessages.map((m) => {
            const isAgency = m.senderRole === 'VENDOR';
            const authorName = isAgency
              ? `${ticket.user?.name || 'Siz'} (Agentlik)`
              : m.senderId === 'SYSTEM'
                ? 'Sistem (Support SLA)'
                : ticket.assignedAdmin?.name
                  ? `${ticket.assignedAdmin.name} (Support)`
                  : m.sender?.name || 'Platforma Support';

            return (
              <div
                key={m.id}
                className={`vendor-ticket-msg-bubble ${isAgency ? 'agency' : 'support'}`}
              >
                <div className="vendor-ticket-msg-author-row">
                  <span className="vendor-ticket-msg-author-name">{authorName}</span>
                  <span className="vendor-ticket-msg-time">
                    {new Date(m.createdAt).toLocaleString('az-AZ', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="vendor-ticket-msg-text">{m.message}</div>

                {m.attachmentsList && m.attachmentsList.length > 0 && (
                  <div className="vendor-ticket-attachments-bar" style={{ marginTop: 10 }}>
                    {m.attachmentsList.map((att, idx) => {
                      const fullUrl = resolveMediaUrl(att.url);
                      return (
                        <a
                          key={idx}
                          href={fullUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="vendor-ticket-file-link-card msg-level"
                        >
                          {isImageAttachment(att) ? (
                            <img src={fullUrl} alt={att.name} className="vendor-ticket-file-thumb" />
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
          <div ref={feedEndRef} />
        </div>

        {/* Cavab və Fayl Göndərmə Forması */}
        {!statusMeta.isClosed && canOperateOnTicket ? (
          <form onSubmit={handleSendReply} className="vendor-ticket-reply-box">
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
              style={{ display: 'none' }}
              onChange={handleFileUpload}
            />

            {replyAttachments.length > 0 && (
              <div className="vendor-ticket-attachments-bar" style={{ marginBottom: 10 }}>
                {replyAttachments.map((att, idx) => (
                  <div key={`${att.url}-${idx}`} className="vendor-ticket-attachment-chip">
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
              placeholder="Support komandasına cavabınızı yazın..."
              rows={3}
              value={replyMessage}
              onChange={(e) => setReplyMessage(e.target.value)}
              disabled={sendingReply}
            />

            <div className="vendor-ticket-reply-actions">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="vendor-ticket-btn-secondary"
                  disabled={uploadingFile}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploadingFile ? <Loader2 size={14} className="animate-spin" /> : <Paperclip size={14} />}
                  <span>{uploadingFile ? 'Yüklənir...' : 'Fayl / Şəkil Seç'}</span>
                </button>
                <span className="vendor-ticket-reply-hint">
                  Cavab göndərdikdə status avtomatik "Agentlik cavabı" olur.
                </span>
              </div>

              <button
                type="submit"
                disabled={sendingReply || uploadingFile || !replyMessage.trim()}
                className="vendor-ticket-btn-primary"
              >
                {sendingReply ? (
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
        ) : statusMeta.isClosed ? (
          <div className="vendor-ticket-closed-callout">
            <div>
              <strong>Bu bilet Bağlı statusundadır və yenidən açıla bilməz.</strong>
              <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#475569' }}>
                Məsələ davam edirsə, köhnə biletə keçidi saxlayaraq yeni bilet aça bilərsiniz.
              </p>
            </div>
            <button
              type="button"
              className="vendor-ticket-btn-primary"
              onClick={() => navigate(`/tickets/new?parentTicketId=${ticket.id}`)}
            >
              <Plus size={16} />
              <span>Yeni bilet aç</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Ulduz Qiymətləndirmə Kartı (OWNER, MANAGER, ACCOUNTANT hamısı üçün açıq) */}
      {canRateTicket && (
        <div className="vendor-ticket-rating-card">
          <div className="vendor-ticket-rating-header">
            <Star size={18} color="#f59e0b" fill="#f59e0b" />
            <div>
              <h3>Support Cavabını Qiymətləndirin</h3>
              <p>
                {ticket.rating
                  ? `Verilmiş qiymət: ${ticket.rating} / 5 ulduz`
                  : 'Support komandasının agentliyə dəstəyini neçə ulduzla qiymətləndirirsiniz?'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmitRating} className="vendor-ticket-rating-form">
            <div className="vendor-ticket-stars-row">
              {[1, 2, 3, 4, 5].map((starVal) => {
                const active = (starHover || selectedStars || ticket.rating || 0) >= starVal;
                return (
                  <button
                    key={starVal}
                    type="button"
                    className={`vendor-ticket-star-btn ${active ? 'filled' : ''}`}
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
                <span className="vendor-ticket-star-label">
                  {RATING_LABELS[starHover || selectedStars || ticket.rating || 5]}
                </span>
              ) : null}
            </div>

            <div className="vendor-ticket-rating-inputs">
              <input
                type="text"
                placeholder="Qiymətləndirmə qeydi (ixtiyari)..."
                value={ratingComment}
                onChange={(e) => setRatingComment(e.target.value)}
              />
              <button
                type="submit"
                className="vendor-ticket-btn-primary"
                disabled={submittingRating || selectedStars < 1}
              >
                {submittingRating ? 'Göndərilir...' : ticket.rating ? 'Qiyməti Yenilə' : 'Qiymət Ver'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
