'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from '@/shared/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  FileText,
  Image as ImageIcon,
  LifeBuoy,
  Loader2,
  Lock,
  MessageCircle,
  MessageSquare,
  Paperclip,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { ChatMessage, Conversation } from '@toursales/types';
import { resolveMediaUrl } from '@toursales/ui';
import { chatApi } from '../../api/chatApi';
import { useAuth } from '@/shared/context/AuthContext';
import { useSocket } from '@/shared/context/SocketContext';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import { ChatMessageBubble } from '../../components/ChatMessageBubble/ChatMessageBubble';
import {
  ChatAttachment,
  WEB_CHAT_QUICK_QUESTIONS,
  buildSupportTicketUrl,
  formatInboxDateTime,
  formatPreviewText,
  isImageAttachment,
  parsePinnedMeta,
} from '../../utils/chatMessageHelpers';
import './CustomerChatPage.css';

export const CustomerChatPage: React.FC = () => {
  const { conversationId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { isConnected, socketService, joinChat, leaveChat } = useSocket();
  const { addToast } = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [operatorTyping, setOperatorTyping] = useState<{ isTyping: boolean; name: string }>({
    isTyping: false,
    name: 'Agentlik',
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selectedIdRef = useRef<string | null>(null);
  selectedIdRef.current = selectedConv?.id || null;

  const loadConversations = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      setLoadingList(true);
      const list = await chatApi.getMyConversations();
      let merged = Array.isArray(list) ? list : [];

      if (conversationId && !merged.some((c) => c.id === conversationId)) {
        try {
          const single = await chatApi.getConversationById(conversationId);
          if (single) merged = [single, ...merged];
        } catch {
          // unavailable or unauthorized
        }
      }

      setConversations(merged);
      if (conversationId) {
        const found = merged.find((c) => c.id === conversationId);
        if (found) setSelectedConv(found);
      } else if (merged.length > 0 && !selectedIdRef.current) {
        setSelectedConv(merged[0]);
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    } finally {
      setLoadingList(false);
    }
  }, [isAuthenticated, conversationId]);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedConv?.id) {
      setMessages([]);
      return;
    }

    const convId = selectedConv.id;
    let active = true;
    setLoadingMsgs(true);
    joinChat(convId);

    const fetchMsgs = async () => {
      try {
        const msgs = await chatApi.getMessages(convId);
        if (!active) return;
        setMessages(msgs);
        if ((selectedConv.unreadCountUser || 0) > 0) {
          await chatApi.markAsRead(convId).catch(() => {});
          setConversations((prev) =>
            prev.map((c) => (c.id === convId ? { ...c, unreadCountUser: 0 } : c))
          );
          window.dispatchEvent(new CustomEvent('chat:updated'));
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
      } finally {
        if (active) setLoadingMsgs(false);
      }
    };

    fetchMsgs();
    const timer = setInterval(() => {
      chatApi.getMessages(convId).then((m) => active && setMessages(m)).catch(() => {});
    }, 12000);

    return () => {
      active = false;
      clearInterval(timer);
      leaveChat(convId);
    };
  }, [selectedConv?.id, selectedConv?.unreadCountUser, joinChat, leaveChat]);

  useEffect(() => {
    if (!isAuthenticated) return;

    const unsubMsg = socketService.onNewMessage((msg: any) => {
      if (selectedIdRef.current === msg.conversationId) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.senderRole !== 'USER') {
          chatApi.markAsRead(msg.conversationId).catch(() => {});
          setOperatorTyping({ isTyping: false, name: '' });
        }
      }
      loadConversations();
    });

    const unsubConv = socketService.onConversationUpdated((data: any) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === data.conversationId
            ? {
                ...c,
                lastMessageText: data.lastMessageText ?? c.lastMessageText,
                lastMessageAt: data.lastMessageAt ?? c.lastMessageAt,
                status: data.status ?? c.status,
              }
            : c
        )
      );
      setSelectedConv((prev) =>
        prev && prev.id === data.conversationId && data.status
          ? { ...prev, status: data.status }
          : prev
      );
    });

    const unsubRead = socketService.onChatRead((data: any) => {
      if (selectedIdRef.current === data.conversationId && data.readerRole !== 'USER') {
        setMessages((prev) => prev.map((m) => (m.senderRole === 'USER' ? { ...m, isRead: true } : m)));
      }
    });

    const unsubTyping = socketService.onTyping((data: any) => {
      if (selectedIdRef.current === data.conversationId && data.senderRole !== 'USER') {
        setOperatorTyping({ isTyping: data.isTyping, name: data.senderName || 'Agentlik' });
      }
    });

    return () => {
      unsubMsg();
      unsubConv();
      unsubRead();
      unsubTyping();
    };
  }, [isAuthenticated, socketService, loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, operatorTyping.isTyping]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploading(true);
    try {
      const uploadedList: ChatAttachment[] = [];
      for (const file of files) {
        const res = await chatApi.uploadFile(file);
        if (res?.url) {
          uploadedList.push({
            url: res.url,
            name: res.originalName || file.name,
            size: res.size || file.size,
            type: res.mimetype || file.type,
          });
        }
      }
      if (uploadedList.length > 0) {
        setPendingAttachments((prev) => [...prev, ...uploadedList]);
      }
    } catch (err) {
      addToast({ type: 'error', message: parseApiError(err, 'Fayl yüklənmədi.') });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSend = async (presetText?: string) => {
    if (!selectedConv || selectedConv.status === 'BLOCKED') return;
    const text = (presetText ?? inputText).trim();
    const atts = presetText ? [] : pendingAttachments;
    if ((!text && atts.length === 0) || sending || uploading) return;

    if (!presetText) {
      setInputText('');
      setPendingAttachments([]);
    }
    setSending(true);
    try {
      const msg = await chatApi.sendMessage(selectedConv.id, {
        content: text,
        attachments: atts.length > 0 ? atts : undefined,
      });
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    } catch (err) {
      addToast({ type: 'error', message: parseApiError(err, 'Mesaj göndərilmədi.') });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteConv = async (convId: string) => {
    try {
      await chatApi.deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (selectedConv?.id === convId) {
        setSelectedConv(null);
        navigate('/chat');
      }
      setConfirmDeleteId(null);
      window.dispatchEvent(new CustomEvent('chat:updated'));
    } catch (err) {
      addToast({ type: 'error', message: parseApiError(err, 'Söhbət silinmədi.') });
    }
  };

  const pinned = parsePinnedMeta(selectedConv?.pinnedMeta);
  const isBlocked = selectedConv?.status === 'BLOCKED';
  const show24hBanner =
    selectedConv &&
    !isBlocked &&
    (selectedConv.isSupportSuggested24h ||
      (selectedConv.lastUnansweredUserMessageAt &&
        Date.now() - new Date(selectedConv.lastUnansweredUserMessageAt).getTime() >= 24 * 3600 * 1000));

  return (
    <div className="web-chat-page-wrap">
      <div className="web-container">
        <div className="web-chat-page-topbar">
          <Link to="/account/bookings" className="web-chat-page-back">
            <ArrowLeft size={16} />
            <span>Sifarişlərimə qayıt</span>
          </Link>
          <span className="web-chat-page-rule">
            Çat tur sualları üçündür. Problem və geri ödənişlər{' '}
            <Link to="/account/tickets/new">Dəstək Biletində</Link> həll olunur.
          </span>
        </div>

        <div className="web-chat-page-shell">
          {/* Sol: Söhbət siyahısı */}
          <aside className="web-chat-page-sidebar">
            <div className="web-chat-page-sidebar-head">
              <h2>Agentliklərlə Çat</h2>
              <span>{isConnected ? 'Canlı' : 'Bağlanır...'}</span>
            </div>

            {loadingList ? (
              <div className="web-chat-page-loading">
                <Loader2 size={24} className="animate-spin" color="#2563eb" />
              </div>
            ) : conversations.length === 0 ? (
              <div className="web-chat-page-empty-list">
                <MessageSquare size={28} color="#94a3b8" />
                <p>Hələ yazışmanız yoxdur. İstənilən tur və ya sifarişdən "Agentliyə yaz" düyməsini seçə bilərsiniz.</p>
              </div>
            ) : (
              <div className="web-chat-page-list">
                {conversations.map((conv) => {
                  const active = selectedConv?.id === conv.id;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      className={`web-chat-page-item ${active ? 'active' : ''}`}
                      onClick={() => {
                        setSelectedConv(conv);
                        navigate(`/chat/${conv.id}`);
                      }}
                    >
                      <div className="web-chat-page-avatar">
                        {conv.company?.logoUrl ? (
                          <img src={resolveMediaUrl(conv.company.logoUrl)} alt={conv.company.name} />
                        ) : (
                          (conv.company?.name || 'A').charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="web-chat-page-item-body">
                        <div className="web-chat-page-item-row">
                          <strong>{conv.company?.name || 'Tur Agentliyi'}</strong>
                          <span>{formatInboxDateTime(conv.lastMessageAt)}</span>
                        </div>
                        <div className="web-chat-page-item-row">
                          <span className="web-chat-page-preview">{formatPreviewText(conv)}</span>
                          {conv.unreadCountUser > 0 && (
                            <span className="web-chat-page-badge">{conv.unreadCountUser}</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Sağ: Aktiv Söhbət */}
          <main className="web-chat-page-main">
            {!selectedConv ? (
              <div className="web-chat-page-empty-thread">
                <MessageCircle size={40} color="#94a3b8" />
                <h3>Söhbət seçin</h3>
                <p>Sol siyahıdan agentliyi seçərək sual-cavab tarixçəsinə baxa bilərsiniz.</p>
              </div>
            ) : (
              <>
                <div className="web-chat-page-thread-head">
                  <div className="web-chat-page-thread-company">
                    <div className="web-chat-page-avatar">
                      {selectedConv.company?.logoUrl ? (
                        <img
                          src={resolveMediaUrl(selectedConv.company.logoUrl)}
                          alt={selectedConv.company.name}
                        />
                      ) : (
                        (selectedConv.company?.name || 'A').charAt(0).toUpperCase()
                      )}
                    </div>
                    <div>
                      <div className="web-chat-page-thread-title">
                        <strong>{selectedConv.company?.name || 'Tur Agentliyi'}</strong>
                        {isBlocked && <span className="web-chat-blocked-pill">Bloklanıb</span>}
                      </div>
                      <div className="web-chat-page-thread-sub">
                        <Clock size={12} />
                        <span>
                          {selectedConv.company?.avgResponseText || 'Tur sualları üçün birbaşa yazışma'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {confirmDeleteId === selectedConv.id ? (
                    <div className="web-chat-delete-confirm-actions">
                      <button
                        type="button"
                        className="web-chat-confirm-yes"
                        onClick={() => handleDeleteConv(selectedConv.id)}
                      >
                        Təsdiqlə
                      </button>
                      <button
                        type="button"
                        className="web-chat-confirm-no"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Ləğv et
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="web-chat-page-del-btn"
                      onClick={() => setConfirmDeleteId(selectedConv.id)}
                      title="Söhbəti mənim siyahımdan sil"
                    >
                      <Trash2 size={15} />
                      <span>Sil</span>
                    </button>
                  )}
                </div>

                {pinned && (
                  <div className="web-chat-pinned-meta">
                    {pinned.image && (
                      <img src={resolveMediaUrl(pinned.image)} alt={pinned.title} className="web-chat-pinned-img" />
                    )}
                    <div className="web-chat-pinned-info">
                      <strong>{pinned.title}</strong>
                      <span>
                        {pinned.price ? `${pinned.price} ₼` : ''}{' '}
                        {pinned.bookingNumber ? `• Sifariş: ${pinned.bookingNumber}` : ''}
                      </span>
                    </div>
                  </div>
                )}

                <div className="web-chat-messages-area">
                  {loadingMsgs ? (
                    <div className="web-chat-page-loading">
                      <Loader2 size={24} className="animate-spin" color="#2563eb" />
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="web-chat-empty-state">
                      <div className="web-chat-empty-icon">
                        <MessageCircle size={30} color="#2563eb" />
                      </div>
                      <h4>Tur haqqında sualınızı yazın</h4>
                      <p>Hazır suallardan birini seçə və ya mesaj yaza bilərsiniz:</p>
                      <div className="web-chat-chips-grid">
                        {WEB_CHAT_QUICK_QUESTIONS.map((q) => (
                          <button
                            key={q}
                            type="button"
                            className="web-chat-faq-chip-btn"
                            disabled={isBlocked}
                            onClick={() => handleSend(q)}
                          >
                            <span>{q}</span>
                            <ArrowRight size={12} />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <>
                      {messages.map((m) => (
                        <ChatMessageBubble key={m.id} message={m} />
                      ))}
                      {operatorTyping.isTyping && (
                        <div className="web-chat-typing-row">
                          <div className="web-chat-typing-bubble">
                            <span className="web-chat-typing-name">{operatorTyping.name} yazır</span>
                            <div className="web-chat-typing-dots">
                              <span />
                              <span />
                              <span />
                            </div>
                          </div>
                        </div>
                      )}
                      <div ref={messagesEndRef} />
                    </>
                  )}
                </div>

                {show24hBanner && (
                  <div className="web-chat-24h-nudge-bar">
                    <span>Agentlik 24 saatdan artıqdır cavab verməyib.</span>
                    <Link to={buildSupportTicketUrl(selectedConv)}>Dəstəyə yaz →</Link>
                  </div>
                )}

                {!isBlocked && messages.length > 0 && (
                  <div className="web-chat-quick-chips-bar">
                    {WEB_CHAT_QUICK_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        className="web-chat-quick-chip-pill"
                        onClick={() => handleSend(q)}
                        disabled={sending}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}

                {pendingAttachments.length > 0 && (
                  <div className="web-chat-pending-attachments">
                    {pendingAttachments.map((att, idx) => (
                      <div key={idx} className="web-chat-pending-item">
                        {isImageAttachment(att) ? (
                          <img src={resolveMediaUrl(att.url)} alt={att.name} className="web-chat-pending-thumb" />
                        ) : (
                          <span className="web-chat-pending-file-icon">
                            <FileText size={14} />
                          </span>
                        )}
                        <span className="web-chat-pending-name">{att.name}</span>
                        <button
                          type="button"
                          className="web-chat-pending-remove"
                          onClick={() => setPendingAttachments((p) => p.filter((_, i) => i !== idx))}
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {isBlocked ? (
                  <div className="web-chat-blocked-banner">
                    <Lock size={15} />
                    <span>
                      Bu söhbət bloklanıb.{selectedConv.blockedReason ? ` Səbəb: ${selectedConv.blockedReason}` : ''}
                    </span>
                  </div>
                ) : (
                  <form
                    className="web-chat-input-bar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleSend();
                    }}
                  >
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={handleFileSelect}
                    />
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.zip,.rar,image/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={handleFileSelect}
                    />
                    <button
                      type="button"
                      className="web-chat-attach-btn"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={sending || uploading}
                      title="Şəkil əlavə et"
                    >
                      <ImageIcon size={17} />
                    </button>
                    <button
                      type="button"
                      className="web-chat-attach-btn"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending || uploading}
                      title="Fayl əlavə et"
                    >
                      <Paperclip size={17} />
                    </button>
                    <input
                      type="text"
                      placeholder="Tur haqqında sualınızı yazın..."
                      value={inputText}
                      onChange={(e) => {
                        setInputText(e.target.value);
                        if (selectedConv) socketService.sendTyping(selectedConv.id, user?.name || 'Müştəri', true);
                      }}
                    />
                    <button
                      type="submit"
                      className="web-chat-send-btn"
                      disabled={sending || uploading || (!inputText.trim() && pendingAttachments.length === 0)}
                    >
                      {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                    </button>
                  </form>
                )}

                <div className="web-chat-support-footer">
                  <LifeBuoy size={14} />
                  <span>Problem var?</span>
                  <Link to={buildSupportTicketUrl(selectedConv)}>Dəstəyə yaz</Link>
                </div>
              </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
