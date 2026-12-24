import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Spinner, resolveMediaUrl } from '@toursales/ui';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  ChatMessageItem,
  ConversationItem,
  conversationsAdminApi,
} from '../../conversationsAdminApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './ChatMonitorPage.css';

const CONTEXT_OPTIONS = [
  { value: 'ALL', label: 'Hamısı (Bütün Kontekstlər)' },
  { value: 'CUSTOM_TOUR', label: 'CUSTOM_TOUR (Fərdi Tur Tenderi)' },
  { value: 'TOUR', label: 'TOUR (Tur Paketi)' },
  { value: 'HOTEL', label: 'HOTEL (Otel)' },
  { value: 'BOOKING', label: 'BOOKING (Rezervasiya)' },
  { value: 'GENERAL', label: 'GENERAL (Ümumi)' },
];

const STATUS_FILTER_OPTIONS = [
  { value: 'ALL', label: 'Bütün Vəziyyətlər' },
  { value: 'HAS_TICKET', label: 'Şikayət / Bilet Bağlı Olanlar' },
  { value: 'BLOCKED', label: 'Bloklanmış Söhbətlər' },
  { value: 'ACTIVE', label: 'Aktiv Söhbətlər' },
];

const AUDIT_REASONS = [
  'Müştəri şikayəti araşdırması',
  'Qayda pozuntusu şübhəsi (Audit)',
  'Geri ödəniş mübahisəsi yoxlaması',
];

const CONTEXT_LABELS: Record<string, string> = {
  CUSTOM_TOUR: 'Fərdi Tur',
  TOUR: 'Tur',
  HOTEL: 'Otel',
  BOOKING: 'Rezervasiya',
  GENERAL: 'Ümumi',
};

function getContextVariant(contextType: string): 'success' | 'info' | 'warning' | 'neutral' {
  switch (String(contextType || '').toUpperCase()) {
    case 'CUSTOM_TOUR':
      return 'info';
    case 'BOOKING':
      return 'success';
    case 'TOUR':
    case 'HOTEL':
      return 'warning';
    default:
      return 'neutral';
  }
}

interface AdminChatAttachment {
  url: string;
  name: string;
  size?: number;
  type?: string;
}

const parseAttachments = (raw: unknown): AdminChatAttachment[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.filter((a) => a && a.url) : [];
  } catch {
    return [];
  }
};

const isImageAttachment = (att: AdminChatAttachment): boolean =>
  Boolean(att.type?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(att.url || att.name));

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const ChatMonitorPage: React.FC = () => {
  const toast = useAdminToast();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [contextFilter, setContextFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [auditReason, setAuditReason] = useState<string>(AUDIT_REASONS[0]);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [selectedConv, setSelectedConv] = useState<ConversationItem | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [blockReason, setBlockReason] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadConversations = useCallback(async () => {
    try {
      setLoadingList(true);
      setError(null);
      const data = await conversationsAdminApi.getConversations({
        contextType: contextFilter !== 'ALL' ? contextFilter : undefined,
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        search: debouncedSearch || undefined,
      });
      setConversations(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Söhbətlər yüklənmədi.'));
    } finally {
      setLoadingList(false);
    }
  }, [contextFilter, statusFilter, debouncedSearch]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const loadMessages = useCallback(
    async (conv: ConversationItem) => {
      setSelectedConv(conv);
      setLoadingMessages(true);
      try {
        const msgs = await conversationsAdminApi.getConversationMessages(conv.id, {
          reason: auditReason,
        });
        setMessages(msgs);
      } catch (err: unknown) {
        toast.error(getApiErrorMessage(err, 'Mesaj tarixçəsi yüklənmədi.'));
        setMessages([]);
      } finally {
        setLoadingMessages(false);
      }
    },
    [toast, auditReason]
  );

  const handleToggleBlock = async () => {
    if (!selectedConv || updatingStatus) return;
    const nextStatus = selectedConv.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
    try {
      setUpdatingStatus(true);
      const updated = await conversationsAdminApi.updateConversationStatus(
        selectedConv.id,
        nextStatus,
        nextStatus === 'BLOCKED' ? blockReason.trim() || auditReason : undefined
      );
      setSelectedConv((prev) => (prev ? { ...prev, ...updated, status: nextStatus } : null));
      setConversations((prev) =>
        prev.map((c) => (c.id === selectedConv.id ? { ...c, status: nextStatus } : c))
      );
      setBlockReason('');
      toast.success(nextStatus === 'BLOCKED' ? 'Söhbət bloklandı.' : 'Söhbət aktiv edildi.');
      const refreshed = await conversationsAdminApi.getConversationMessages(selectedConv.id, {
        reason: auditReason,
      });
      setMessages(refreshed);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Status dəyişdirilmədi.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const filteredConversations = conversations.filter((c) => {
    if (contextFilter !== 'ALL' && String(c.contextType).toUpperCase() !== contextFilter) {
      return false;
    }
    if (!debouncedSearch) return true;
    const q = debouncedSearch.toLowerCase();
    return (
      (c.id || '').toLowerCase().includes(q) ||
      (c.user?.name || '').toLowerCase().includes(q) ||
      (c.user?.email || '').toLowerCase().includes(q) ||
      (c.company?.name || '').toLowerCase().includes(q) ||
      (c.lastMessageText || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="chat-monitor-page">
      <div className="chat-monitor-header">
        <div>
          <h1>Mesajlaşma Auditi (Oxunuş Rejimi)</h1>
          <p>Admin çatda iştirak etmir — yalnız şikayət və ya qayda pozuntusu zamanı baxılır (hər baxış jurnala yazılır)</p>
        </div>

        <Button variant="secondary" size="sm" onClick={loadConversations} disabled={loadingList}>
          <RefreshCw size={14} strokeWidth={1.75} />
          Yenilə
        </Button>
      </div>

      {error && (
        <div className="chat-monitor-error-banner">
          <span className="chat-monitor-error-text">
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadConversations}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <div className="chat-monitor-split">
        {/* Left List */}
        <div className="cm-left-pane">
          <div className="cm-left-controls">
            <div className="cm-search-box">
              <Search size={15} className="cm-search-icon" />
              <input
                type="text"
                placeholder="Müştəri, agentlik, ID və ya mətn..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <select
              className="cm-context-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Status filtri"
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              className="cm-context-select"
              value={contextFilter}
              onChange={(e) => setContextFilter(e.target.value)}
              aria-label="Kontekst filtri"
            >
              {CONTEXT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              className="cm-context-select"
              value={auditReason}
              onChange={(e) => setAuditReason(e.target.value)}
              aria-label="Baxış səbəbi"
              title="Audit jurnalı üçün baxış səbəbi"
            >
              {AUDIT_REASONS.map((r) => (
                <option key={r} value={r}>
                  Səbəb: {r}
                </option>
              ))}
            </select>
          </div>

          <div className="cm-conv-list">
            {loadingList ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#64748b' }}>
                <Spinner size="md" />
                <div style={{ marginTop: '0.5rem', fontSize: '0.8125rem' }}>
                  Söhbətlər yüklənir...
                </div>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#64748b' }}>
                <MessageSquare size={28} style={{ opacity: 0.5 }} />
                <div style={{ marginTop: '0.5rem', fontSize: '0.8125rem' }}>
                  Söhbət tapılmadı.
                </div>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = selectedConv?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    className={`cm-conv-item ${isActive ? 'active' : ''}`}
                    onClick={() => loadMessages(conv)}
                  >
                    <div className="cm-conv-top">
                      <span className="cm-conv-parties">
                        {conv.user?.name || 'Müştəri'} ↔ {conv.company?.name || 'Agentlik'}
                      </span>
                      <Badge variant={getContextVariant(conv.contextType)}>
                        {CONTEXT_LABELS[conv.contextType] || conv.contextType}
                      </Badge>
                    </div>
                    <div className="cm-conv-preview">
                      {conv.lastMessageText || 'Hələlik mesaj yoxdur'}
                    </div>
                    {(conv.deletedByUserAt || conv.deletedByVendorAt || conv.status === 'BLOCKED') && (
                      <div className="cm-conv-badges">
                        {conv.status === 'BLOCKED' && (
                          <span className="cm-deleted-badge user">Bloklanıb</span>
                        )}
                        {conv.deletedByUserAt && (
                          <span className="cm-deleted-badge user">Müştəri silib</span>
                        )}
                        {conv.deletedByVendorAt && (
                          <span className="cm-deleted-badge vendor">Vendor silib</span>
                        )}
                      </div>
                    )}
                    <div className="cm-conv-meta">
                      <span>{conv.id}</span>
                      <span>{formatAzDateTime(conv.lastMessageAt)}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Thread */}
        <div className="cm-right-pane">
          {!selectedConv ? (
            <div className="cm-thread-empty">
              <MessageSquare size={40} strokeWidth={1.5} style={{ opacity: 0.45 }} />
              <div style={{ fontWeight: 600, color: '#0f172a' }}>
                Audit üçün söhbət seçin
              </div>
              <div style={{ fontSize: '0.8125rem', maxWidth: 340 }}>
                Sol siyahıdan istənilən müştəri-agentlik yazışmasını seçərək tam mesaj tarixçəsinə baxa bilərsiniz.
              </div>
            </div>
          ) : (
            <>
              <div className="cm-thread-header">
                <div>
                  <div className="cm-thread-title">
                    {selectedConv.user?.id ? (
                      <Link
                        to={`/users/${selectedConv.user.id}`}
                        className="cm-entity-link"
                      >
                        {selectedConv.user?.name || 'Müştəri'}
                      </Link>
                    ) : (
                      selectedConv.user?.name || 'Müştəri'
                    )}{' '}
                    ({selectedConv.user?.email || '-'}) ↔{' '}
                    {selectedConv.company?.id ? (
                      <Link
                        to={`/companies/${selectedConv.company.id}`}
                        className="cm-entity-link"
                      >
                        {selectedConv.company?.name || 'Agentlik'}
                        <ExternalLink size={13} className="cm-entity-link-icon" />
                      </Link>
                    ) : (
                      selectedConv.company?.name || 'Agentlik'
                    )}
                  </div>
                  <div className="cm-thread-sub">
                    Söhbət ID: {selectedConv.id} • Status: {selectedConv.status} • Kontekst:{' '}
                    {selectedConv.contextType}
                    {selectedConv.contextCustomTourRequestId
                      ? ` • Sorğu: ${selectedConv.contextCustomTourRequestId}`
                      : ''}
                  </div>
                  {(selectedConv.deletedByUserAt || selectedConv.deletedByVendorAt) && (
                    <div className="cm-conv-badges" style={{ marginTop: 6 }}>
                      {selectedConv.deletedByUserAt && (
                        <span className="cm-deleted-badge user">Müştəri silib</span>
                      )}
                      {selectedConv.deletedByVendorAt && (
                        <span className="cm-deleted-badge vendor">Vendor silib</span>
                      )}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <Button
                    variant={selectedConv.status === 'BLOCKED' ? 'secondary' : 'danger'}
                    size="sm"
                    onClick={handleToggleBlock}
                    disabled={updatingStatus}
                  >
                    {selectedConv.status === 'BLOCKED' ? (
                      <>
                        <CheckCircle2 size={14} /> Bloku Aç
                      </>
                    ) : (
                      <>
                        <Lock size={14} /> Söhbəti Blokla
                      </>
                    )}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => loadMessages(selectedConv)}
                    disabled={loadingMessages}
                  >
                    <RefreshCw size={14} />
                    Yenilə
                  </Button>
                </div>
              </div>

              <div className="cm-messages-area">
                {loadingMessages ? (
                  <div className="cm-thread-empty">
                    <Spinner size="md" />
                    <span>Mesajlar yüklənir...</span>
                  </div>
                ) : messages.length === 0 ? (
                  <div className="cm-thread-empty">
                    <span>Bu söhbətdə hələlik mesaj yoxdur.</span>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const roleLower = String(msg.senderRole || 'USER').toLowerCase();
                    const rowClass =
                      roleLower === 'vendor'
                        ? 'vendor'
                        : roleLower === 'admin'
                        ? 'admin'
                        : roleLower === 'system'
                        ? 'system'
                        : 'user';

                    const senderLabel =
                      roleLower === 'vendor'
                        ? selectedConv.company?.name || 'Agentlik'
                        : roleLower === 'admin'
                        ? 'SuperAdmin'
                        : roleLower === 'system'
                        ? 'Sistem'
                        : selectedConv.user?.name || 'Müştəri';

                    const msgAttachments = parseAttachments(msg.attachments);

                    return (
                      <div key={msg.id} className={`cm-msg-row ${rowClass}`}>
                        <div className="cm-msg-bubble">
                          <div className="cm-msg-header">
                            <span>
                              {senderLabel} ({msg.senderRole})
                            </span>
                            <span>{formatAzDateTime(msg.createdAt)}</span>
                          </div>
                          {msg.content && <div>{msg.content}</div>}
                          {msgAttachments.length > 0 && (
                            <div className="cm-msg-attachments">
                              {msgAttachments.map((att, idx) => {
                                const fullUrl = resolveMediaUrl(att.url);
                                if (isImageAttachment(att)) {
                                  return (
                                    <a
                                      key={`${att.url}-${idx}`}
                                      href={fullUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="cm-msg-attachment-img-link"
                                    >
                                      <img
                                        src={fullUrl}
                                        alt={att.name || 'Şəkil'}
                                        className="cm-msg-attachment-img"
                                        loading="lazy"
                                      />
                                    </a>
                                  );
                                }
                                return (
                                  <a
                                    key={`${att.url}-${idx}`}
                                    href={fullUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    download={att.name}
                                    className="cm-msg-attachment-doc-link"
                                  >
                                    <FileText size={14} />
                                    <span className="cm-msg-doc-name">{att.name || 'Fayl'}</span>
                                    {att.size ? (
                                      <span className="cm-msg-doc-size">
                                        {formatFileSize(att.size)}
                                      </span>
                                    ) : null}
                                    <Download size={13} />
                                  </a>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="cm-intervene-bar cm-readonly-audit-bar">
                <div className="cm-intervene-hint">
                  <ShieldAlert size={14} />
                  <span>
                    Oxunuş və Audit Rejimi: Admin çatda mesaj yazmır (baxışlar Audit Jurnalına yazılır). Müştəriyə rəsmi cavab Dəstək Biletində yazılır.
                  </span>
                </div>
                {selectedConv.status !== 'BLOCKED' && (
                  <div className="cm-block-reason-row">
                    <input
                      type="text"
                      placeholder="Bloklama səbəbi (ixtiyari)..."
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                    />
                    <Link to="/disputes" className="cm-ticket-jump-link">
                      Dəstək Biletlərinə Keç →
                    </Link>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
