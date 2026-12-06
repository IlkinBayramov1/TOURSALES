import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageCircle,
  MessageSquare,
  X,
  Send,
  CheckCheck,
  Check,
  Loader2,
  ArrowRight,
  ArrowLeft,
  LogIn,
  Image as ImageIcon,
  Paperclip,
  Trash2,
  FileText,
  Download
} from 'lucide-react';
import { chatApi } from '../../api/chatApi';
import { Conversation, ChatMessage, PinnedContextMeta } from '@toursales/types';
import { resolveMediaUrl } from '@toursales/ui';
import { useSocket } from '../../../../shared/context/SocketContext';
import { useAuth } from '../../../../shared/context/AuthContext';
import './FloatingChatWidget.css';

interface FloatingChatWidgetProps {
  initialCompanyId?: string;
  contextType?: 'TOUR' | 'HOTEL' | 'BOOKING' | 'CUSTOM_TOUR' | 'GENERAL';
  contextTourId?: string;
  contextHotelId?: string;
  contextBookingId?: string;
  contextCustomTourRequestId?: string;
  contextCustomTourBidId?: string;
  hideLauncher?: boolean;
}

type ViewMode = 'INBOX' | 'THREAD';

interface ChatAttachment {
  url: string;
  name: string;
  size?: number;
  type?: string;
}

const parseAttachments = (raw: unknown): ChatAttachment[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.filter((a) => a && a.url) : [];
  } catch {
    return [];
  }
};

const isImageAttachment = (att: ChatAttachment): boolean =>
  Boolean(att.type?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(att.url || att.name));

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const QUICK_FAQ_CHIPS = [
  'Turun toplanış yeri və saatı haradadır?',
  'Rezervasiyanı necə dəyişə və ya ləğv edə bilərəm?',
  '30% depozit ödəmişəm, qalan balansı necə ödəyim?',
  'Bələdçi ilə necə əlaqə saxlaya bilərəm?'
];

const parsePinnedMeta = (raw: any): PinnedContextMeta | null => {
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
};

export const FloatingChatWidget: React.FC<FloatingChatWidgetProps> = ({
  initialCompanyId = '',
  contextType = 'GENERAL',
  contextTourId,
  contextHotelId,
  contextBookingId,
  contextCustomTourRequestId,
  contextCustomTourBidId,
  hideLauncher = false,
}) => {
  const { user, isAuthenticated } = useAuth();
  const { isConnected, socketService, joinChat, leaveChat, playChime } = useSocket();

  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(
    initialCompanyId || contextTourId || contextHotelId || contextBookingId || contextCustomTourRequestId
      ? 'THREAD'
      : 'INBOX'
  );
  const [context, setContext] = useState<{
    companyId: string;
    contextType: 'TOUR' | 'HOTEL' | 'BOOKING' | 'CUSTOM_TOUR' | 'GENERAL';
    contextTourId?: string;
    contextHotelId?: string;
    contextBookingId?: string;
    contextCustomTourRequestId?: string;
    contextCustomTourBidId?: string;
    conversationId?: string;
  }>({
    companyId: initialCompanyId,
    contextType,
    contextTourId,
    contextHotelId,
    contextBookingId,
    contextCustomTourRequestId,
    contextCustomTourBidId,
  });

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Operator typing state
  const [operatorTyping, setOperatorTyping] = useState<{ isTyping: boolean; name: string }>({
    isTyping: false,
    name: 'Operator',
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const conversationRef = useRef<Conversation | null>(conversation);
  conversationRef.current = conversation;

  const joinedConvIdsRef = useRef<Set<string>>(new Set());
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const userTypingDebounceRef = useRef<NodeJS.Timeout | null>(null);

  const totalUnreadCount = conversations.reduce((sum, c) => sum + (c.unreadCountUser || 0), 0);

  const fetchConversations = useCallback(async (showSpinner = false) => {
    if (!isAuthenticated) {
      setConversations([]);
      return [];
    }
    if (showSpinner) setLoadingConversations(true);
    try {
      const list = await chatApi.getMyConversations();
      setConversations(list);
      return list;
    } catch (err) {
      console.error('Failed to fetch conversations:', err);
      return [];
    } finally {
      if (showSpinner) setLoadingConversations(false);
    }
  }, [isAuthenticated]);

  // Fetch conversations on mount / auth change
  useEffect(() => {
    if (isAuthenticated) {
      fetchConversations(true);
    } else {
      setConversations([]);
      setConversation(null);
      setMessages([]);
    }
  }, [isAuthenticated, fetchConversations]);

  // Join chat rooms for all conversations so INBOX & closed state get instant updates
  useEffect(() => {
    if (!isAuthenticated) {
      joinedConvIdsRef.current.forEach((id) => leaveChat(id));
      joinedConvIdsRef.current.clear();
      return;
    }

    conversations.forEach((conv) => {
      if (!joinedConvIdsRef.current.has(conv.id)) {
        joinChat(conv.id);
        joinedConvIdsRef.current.add(conv.id);
      }
    });
  }, [conversations, isAuthenticated, joinChat, leaveChat]);

  useEffect(() => {
    return () => {
      joinedConvIdsRef.current.forEach((id) => leaveChat(id));
      joinedConvIdsRef.current.clear();
    };
  }, [leaveChat]);

  // Listen for external open-chat custom events
  useEffect(() => {
    const handleOpenChat = (event: Event) => {
      const customEvent = event as CustomEvent<{
        conversationId?: string;
        companyId?: string;
        contextType?: 'TOUR' | 'HOTEL' | 'BOOKING' | 'CUSTOM_TOUR' | 'GENERAL';
        contextTourId?: string;
        contextHotelId?: string;
        contextBookingId?: string;
        contextCustomTourRequestId?: string;
        contextCustomTourBidId?: string;
      }>;
      const detail = customEvent.detail;
      const hasSpecificTarget = Boolean(
        detail &&
          (detail.conversationId ||
            detail.companyId ||
            detail.contextCustomTourRequestId ||
            detail.contextTourId ||
            detail.contextHotelId ||
            detail.contextBookingId)
      );

      if (hasSpecificTarget && detail) {
        setContext({
          conversationId: detail.conversationId,
          companyId: detail.companyId || '',
          contextType: detail.contextType || 'GENERAL',
          contextTourId: detail.contextTourId,
          contextHotelId: detail.contextHotelId,
          contextBookingId: detail.contextBookingId,
          contextCustomTourRequestId: detail.contextCustomTourRequestId,
          contextCustomTourBidId: detail.contextCustomTourBidId,
        });
        setViewMode('THREAD');
      } else {
        setViewMode('INBOX');
      }
      setIsOpen(true);
    };

    window.addEventListener('open-chat', handleOpenChat);
    return () => window.removeEventListener('open-chat', handleOpenChat);
  }, []);

  // Load thread when opening in THREAD mode via context
  const initConversation = useCallback(async () => {
    if (!user || !isAuthenticated) {
      setConversation(null);
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      let conv: Conversation | undefined;
      if (context.conversationId) {
        const myConvs = await chatApi.getMyConversations();
        setConversations(myConvs);
        conv = myConvs.find((c) => c.id === context.conversationId);
      }
      if (
        !conv &&
        (context.companyId ||
          context.contextCustomTourRequestId ||
          context.contextTourId ||
          context.contextHotelId ||
          context.contextBookingId)
      ) {
        conv = await chatApi.startOrGetConversation({
          companyId: context.companyId || '',
          contextType: context.contextType,
          contextTourId: context.contextTourId,
          contextHotelId: context.contextHotelId,
          contextBookingId: context.contextBookingId,
          contextCustomTourRequestId: context.contextCustomTourRequestId,
          contextCustomTourBidId: context.contextCustomTourBidId,
        });
      }
      setConversation(conv || null);
      if (conv) {
        joinChat(conv.id);
        joinedConvIdsRef.current.add(conv.id);
        const msgs = await chatApi.getMessages(conv.id);
        setMessages(msgs);
        if (conv.unreadCountUser > 0) {
          await chatApi.markAsRead(conv.id);
          setConversations((prev) =>
            prev.map((c) => (c.id === conv!.id ? { ...c, unreadCountUser: 0 } : c))
          );
        }
      }
    } catch (err) {
      console.error('Failed to init chat conversation:', err);
    } finally {
      setLoading(false);
    }
  }, [context, user, isAuthenticated, joinChat]);

  useEffect(() => {
    return () => {
      if (userTypingDebounceRef.current) {
        clearTimeout(userTypingDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    if (viewMode === 'THREAD') {
      initConversation();
    } else {
      fetchConversations(conversations.length === 0);
    }
  }, [isOpen, viewMode, initConversation, fetchConversations]);

  // Global Real-Time Socket.io Listeners (active even when closed or in INBOX)
  useEffect(() => {
    if (!isAuthenticated) return;

    const unsubMsg = socketService.onNewMessage((newMsg: any) => {
      const activeConv = conversationRef.current;

      if (activeConv && newMsg.conversationId === activeConv.id) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
      }

      if (newMsg.senderRole !== 'USER') {
        playChime();
        if (activeConv && newMsg.conversationId === activeConv.id) {
          setOperatorTyping({ isTyping: false, name: '' });
        }
      }

      const isViewingThisThread =
        isOpenRef.current &&
        viewModeRef.current === 'THREAD' &&
        activeConv?.id === newMsg.conversationId;

      if (isViewingThisThread && newMsg.senderRole !== 'USER') {
        chatApi.markAsRead(newMsg.conversationId).catch(() => {});
      }

      setConversations((prev) => {
        const exists = prev.some((c) => c.id === newMsg.conversationId);
        if (!exists) {
          fetchConversations();
          return prev;
        }
        return prev.map((c) => {
          if (c.id !== newMsg.conversationId) return c;
          return {
            ...c,
            lastMessageText: newMsg.content || c.lastMessageText,
            lastMessageAt: newMsg.createdAt || new Date().toISOString(),
            unreadCountUser:
              isViewingThisThread || newMsg.senderRole === 'USER'
                ? 0
                : (c.unreadCountUser || 0) + 1,
          };
        });
      });
    });

    const unsubConvUpdated = socketService.onConversationUpdated((data) => {
      setConversations((prev) => {
        const exists = prev.some((c) => c.id === data.conversationId);
        if (!exists) {
          fetchConversations();
          return prev;
        }
        return prev.map((c) => {
          if (c.id !== data.conversationId) return c;
          return {
            ...c,
            lastMessageText: data.lastMessageText ?? c.lastMessageText,
            lastMessageAt: data.lastMessageAt ?? c.lastMessageAt,
            unreadCountUser:
              typeof data.unreadCountUser === 'number'
                ? data.unreadCountUser
                : c.unreadCountUser,
          };
        });
      });
      fetchConversations();
    });

    const unsubRead = socketService.onChatRead((data) => {
      const activeConv = conversationRef.current;
      if (activeConv && data.conversationId === activeConv.id && data.readerRole !== 'USER') {
        setMessages((prev) =>
          prev.map((m) => (m.senderRole === 'USER' ? { ...m, isRead: true } : m))
        );
      }
      if (data.readerRole === 'USER') {
        setConversations((prev) =>
          prev.map((c) => (c.id === data.conversationId ? { ...c, unreadCountUser: 0 } : c))
        );
      }
    });

    return () => {
      unsubMsg();
      unsubConvUpdated();
      unsubRead();
    };
  }, [isAuthenticated, playChime, socketService, fetchConversations]);

  // Typing listener for active conversation
  useEffect(() => {
    if (!conversation) return;

    joinChat(conversation.id);

    const unsubTyping = socketService.onTyping((data) => {
      if (data.conversationId === conversation.id && data.senderRole !== 'USER') {
        setOperatorTyping({
          isTyping: data.isTyping,
          name: data.senderName || 'Operator',
        });

        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        if (data.isTyping) {
          typingTimerRef.current = setTimeout(() => {
            setOperatorTyping({ isTyping: false, name: '' });
          }, 3500);
        }
      }
    });

    return () => {
      unsubTyping();
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [conversation, joinChat, socketService]);

  // Periodic fallback refresh (every 12s)
  useEffect(() => {
    if (!isOpen || viewMode !== 'THREAD' || !conversation) return;

    const interval = setInterval(async () => {
      try {
        const fresh = await chatApi.getMessages(conversation.id);
        setMessages(fresh);
      } catch {
        // silent
      }
    }, 12000);

    return () => clearInterval(interval);
  }, [isOpen, viewMode, conversation]);

  useEffect(() => {
    if (viewMode === 'THREAD') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, operatorTyping.isTyping, viewMode]);

  const handleSelectConversation = async (conv: Conversation) => {
    setContext({
      conversationId: conv.id,
      companyId: conv.companyId || '',
      contextType: (conv.contextType as any) || 'GENERAL',
      contextTourId: conv.contextTourId || undefined,
      contextHotelId: conv.contextHotelId || undefined,
      contextBookingId: conv.contextBookingId || undefined,
      contextCustomTourRequestId: conv.contextCustomTourRequestId || undefined,
      contextCustomTourBidId: conv.contextCustomTourBidId || undefined,
    });
    setConversation(conv);
    setOperatorTyping({ isTyping: false, name: '' });
    setPendingAttachments([]);
    setConfirmDeleteId(null);
    setViewMode('THREAD');
  };

  const handleBackToInbox = () => {
    setViewMode('INBOX');
    setOperatorTyping({ isTyping: false, name: '' });
    setPendingAttachments([]);
    setConfirmDeleteId(null);
    fetchConversations();
  };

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
      console.error('Failed to upload file:', err);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setPendingAttachments((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleDeleteConversation = async (convId: string) => {
    if (deletingId) return;
    setDeletingId(convId);
    try {
      await chatApi.deleteConversation(convId);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      leaveChat(convId);
      joinedConvIdsRef.current.delete(convId);
      if (conversationRef.current?.id === convId) {
        setConversation(null);
        setMessages([]);
        setPendingAttachments([]);
        setViewMode('INBOX');
      }
      setConfirmDeleteId(null);
      window.dispatchEvent(new CustomEvent('chat:updated'));
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    } finally {
      setDeletingId(null);
    }
  };

  // Handle typing notification from user to vendor
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInputText(e.target.value);
    if (!conversation) return;

    socketService.sendTyping(conversation.id, user?.name || 'Müştəri', true);

    if (userTypingDebounceRef.current) clearTimeout(userTypingDebounceRef.current);
    userTypingDebounceRef.current = setTimeout(() => {
      if (conversation) {
        socketService.sendTyping(conversation.id, user?.name || 'Müştəri', false);
      }
    }, 2000);
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend ?? inputText).trim();
    const attachmentsToSend = textToSend ? [] : pendingAttachments;
    if ((!text && attachmentsToSend.length === 0) || !conversation || sending || uploading) return;

    if (!textToSend) {
      setInputText('');
      setPendingAttachments([]);
    }
    setSending(true);

    // Stop typing immediately
    socketService.sendTyping(conversation.id, user?.name || 'Müştəri', false);

    try {
      const newMsg = await chatApi.sendMessage(conversation.id, {
        content: text,
        attachments: attachmentsToSend.length > 0 ? attachmentsToSend : undefined,
      });
      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });
      const previewText = text || '📎 Fayl əlavə edildi';
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversation.id
            ? { ...c, lastMessageText: previewText, lastMessageAt: newMsg.createdAt }
            : c
        )
      );
    } catch (err) {
      console.error('Failed to send message:', err);
      if (!textToSend && attachmentsToSend.length > 0) {
        setPendingAttachments(attachmentsToSend);
      }
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage();
  };

  const pinned = parsePinnedMeta(conversation?.pinnedMeta);

  if (hideLauncher && !isOpen) {
    return null;
  }

  return (
    <div className="web-floating-chat-wrap">
      {/* Floating Launcher Button */}
      {!hideLauncher && (
        <button
          type="button"
          className="web-chat-launcher-btn"
          onClick={() => setIsOpen(!isOpen)}
          title="Canlı Dəstək və Çat"
          aria-label="Canlı Dəstək və Çat"
        >
          {isOpen ? <X size={26} /> : <MessageCircle size={26} />}
          {!isOpen && totalUnreadCount > 0 && (
            <span className="web-chat-unread-badge">{totalUnreadCount}</span>
          )}
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="web-chat-window">
          {/* Header */}
          <div className="web-chat-header">
            <div className="web-chat-header-title">
              {viewMode === 'THREAD' && user && (
                <button
                  type="button"
                  className="web-chat-back-btn"
                  onClick={handleBackToInbox}
                  title="Bütün yazışmalar"
                  aria-label="Bütün yazışmalar"
                >
                  <ArrowLeft size={18} />
                </button>
              )}

              {viewMode === 'INBOX' ? (
                <>
                  <div className="web-chat-company-avatar">
                    <MessageSquare size={18} />
                    <span className={`web-chat-avatar-status-dot ${isConnected ? 'online' : 'offline'}`} />
                  </div>
                  <div>
                    <div className="web-chat-header-name">Canlı Çatlarım</div>
                    <div className="web-chat-header-status">
                      <span className="web-chat-pulse-indicator" />
                      <span>{isConnected ? 'Real-vaxtda aktiv' : 'Online • Canlı Çat'}</span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="web-chat-company-avatar">
                    {conversation?.company?.logoUrl ? (
                      <img
                        src={resolveMediaUrl(conversation.company.logoUrl)}
                        alt={conversation.company.name}
                        className="web-chat-company-avatar-img"
                      />
                    ) : (
                      conversation?.company?.name?.charAt(0) || 'T'
                    )}
                    <span className={`web-chat-avatar-status-dot ${isConnected ? 'online' : 'offline'}`} />
                  </div>
                  <div>
                    <div className="web-chat-header-name">
                      {conversation?.company?.name || 'Müştəri Dəstəyi'}
                    </div>
                    <div className="web-chat-header-status">
                      <span className="web-chat-pulse-indicator" />
                      <span>{isConnected ? 'Real-vaxtda aktiv' : 'Online • Canlı Çat'}</span>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="web-chat-header-actions">
              {viewMode === 'THREAD' && user && conversation && (
                <button
                  type="button"
                  className="web-chat-header-delete-btn"
                  onClick={() =>
                    setConfirmDeleteId((prev) => (prev === conversation.id ? null : conversation.id))
                  }
                  title="Söhbəti Sil"
                  aria-label="Söhbəti Sil"
                  disabled={deletingId === conversation.id}
                >
                  <Trash2 size={17} />
                </button>
              )}
              <button
                type="button"
                className="web-chat-close-btn"
                onClick={() => setIsOpen(false)}
                aria-label="Çatı bağla"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {viewMode === 'THREAD' && user && conversation && confirmDeleteId === conversation.id && (
            <div className="web-chat-delete-confirm-bar">
              <span>Bu söhbət siyahınızdan silinsin?</span>
              <div className="web-chat-delete-confirm-actions">
                <button
                  type="button"
                  className="web-chat-confirm-yes"
                  onClick={() => handleDeleteConversation(conversation.id)}
                  disabled={deletingId === conversation.id}
                >
                  {deletingId === conversation.id ? 'Silinir...' : 'Bəli, sil'}
                </button>
                <button
                  type="button"
                  className="web-chat-confirm-no"
                  onClick={() => setConfirmDeleteId(null)}
                  disabled={deletingId === conversation.id}
                >
                  Ləğv et
                </button>
              </div>
            </div>
          )}

          {!user ? (
            <div className="web-chat-messages-area">
              <div className="web-chat-empty-state">
                <div className="web-chat-empty-icon">
                  <LogIn size={28} strokeWidth={1.75} color="#1d4ed8" />
                </div>
                <h4 style={{ margin: '8px 0 4px', fontWeight: 700, color: '#0f172a' }}>
                  Canlı çat üçün daxil olun
                </h4>
                <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0 0 14px' }}>
                  Turizm şirkətləri və dəstək komandası ilə yazışmaq üçün hesabınıza daxil olun.
                </p>
                <Link
                  to="/login"
                  className="web-chat-faq-chip-btn"
                  style={{ justifyContent: 'center', fontWeight: 700, color: '#1d4ed8' }}
                  onClick={() => setIsOpen(false)}
                >
                  <span>Daxil ol</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          ) : viewMode === 'INBOX' ? (
            <div className="web-chat-messages-area web-chat-inbox-area">
              {loadingConversations && conversations.length === 0 ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
                  <Loader2 size={28} className="animate-spin" color="#2563eb" />
                </div>
              ) : conversations.length === 0 ? (
                <div className="web-chat-empty-state">
                  <div className="web-chat-empty-icon">
                    <MessageSquare size={28} color="#3b82f6" />
                  </div>
                  <h4 style={{ margin: '8px 0 4px', fontWeight: 700, color: '#0f172a' }}>
                    Hələ aktiv yazışmanız yoxdur
                  </h4>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>
                    Tur, otel və ya fərdi tur təklifləri səhifəsindən agentliklərlə birbaşa çat başlada bilərsiniz.
                  </p>
                </div>
              ) : (
                <div className="web-chat-inbox-list">
                  {conversations.map((conv) => {
                    const meta = parsePinnedMeta(conv.pinnedMeta);
                    const companyName = conv.company?.name || 'Müştəri Dəstəyi';
                    const titleLabel = meta?.title
                      ? `${meta.title} • ${companyName}`
                      : companyName;
                    const lastMsg = conv.lastMessageText || conv.lastMessage || 'Yeni yazışma';
                    const timeStr = conv.lastMessageAt
                      ? new Date(conv.lastMessageAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '';

                    const isConfirmingDelete = confirmDeleteId === conv.id;
                    const isDeleting = deletingId === conv.id;

                    return (
                      <div
                        key={conv.id}
                        role="button"
                        tabIndex={0}
                        className={`web-chat-inbox-item ${conv.unreadCountUser > 0 ? 'has-unread' : ''}`}
                        onClick={() => handleSelectConversation(conv)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectConversation(conv);
                          }
                        }}
                      >
                        <div className="web-chat-inbox-avatar">
                          {conv.company?.logoUrl ? (
                            <img
                              src={resolveMediaUrl(conv.company.logoUrl)}
                              alt={companyName}
                              className="web-chat-inbox-avatar-img"
                            />
                          ) : (
                            companyName.charAt(0).toUpperCase()
                          )}
                        </div>
                        <div className="web-chat-inbox-content">
                          <div className="web-chat-inbox-top">
                            <span className="web-chat-inbox-title">{titleLabel}</span>
                            <div className="web-chat-inbox-top-right">
                              {timeStr && <span className="web-chat-inbox-time">{timeStr}</span>}
                              {!isConfirmingDelete && (
                                <button
                                  type="button"
                                  className="web-chat-inbox-delete-btn"
                                  title="Söhbəti Sil"
                                  aria-label="Söhbəti Sil"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setConfirmDeleteId(conv.id);
                                  }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          </div>
                          {isConfirmingDelete ? (
                            <div
                              className="web-chat-inbox-confirm"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>Silinsin?</span>
                              <div className="web-chat-inbox-confirm-btns">
                                <button
                                  type="button"
                                  className="web-chat-confirm-yes"
                                  onClick={() => handleDeleteConversation(conv.id)}
                                  disabled={isDeleting}
                                >
                                  {isDeleting ? '...' : 'Bəli'}
                                </button>
                                <button
                                  type="button"
                                  className="web-chat-confirm-no"
                                  onClick={() => setConfirmDeleteId(null)}
                                  disabled={isDeleting}
                                >
                                  Xeyr
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="web-chat-inbox-bottom">
                              <span className="web-chat-inbox-preview">{lastMsg}</span>
                              {conv.unreadCountUser > 0 && (
                                <span className="web-chat-inbox-unread-badge">
                                  {conv.unreadCountUser > 99 ? '99+' : conv.unreadCountUser}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Pinned Context Meta Banner */}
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

              {/* Messages Feed */}
              <div className="web-chat-messages-area">
                {loading ? (
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
                    <Loader2 size={28} className="animate-spin" color="#2563eb" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="web-chat-empty-state">
                    <div className="web-chat-empty-icon">
                      <MessageCircle size={32} color="#3b82f6" />
                    </div>
                    <h4 style={{ margin: '8px 0 4px', fontWeight: 700, color: '#0f172a' }}>
                      Salam! Sizə necə kömək edə bilərik?
                    </h4>
                    <p style={{ fontSize: '0.8rem', color: '#64748b', margin: 0 }}>
                      Sualınızı yazın və ya aşağıdakı tez-tez verilən suallardan birini seçin:
                    </p>
                    <div className="web-chat-chips-grid">
                      {QUICK_FAQ_CHIPS.map((chip, idx) => (
                        <button
                          key={idx}
                          type="button"
                          className="web-chat-faq-chip-btn"
                          onClick={() => handleSendMessage(chip)}
                        >
                          <span>{chip}</span>
                          <ArrowRight size={12} />
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    {messages.map((msg) => {
                      const isMe = msg.senderRole === 'USER';
                      const msgAttachments = parseAttachments(msg.attachments);
                      return (
                        <div
                          key={msg.id}
                          className={`web-chat-bubble ${isMe ? 'user' : 'vendor'}`}
                        >
                          {msg.content && (
                            <div className="web-chat-bubble-content">{msg.content}</div>
                          )}
                          {msgAttachments.length > 0 && (
                            <div className="web-chat-msg-attachments">
                              {msgAttachments.map((att, idx) => {
                                const fullUrl = resolveMediaUrl(att.url);
                                if (isImageAttachment(att)) {
                                  return (
                                    <a
                                      key={`${att.url}-${idx}`}
                                      href={fullUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="web-chat-attachment-img-link"
                                    >
                                      <img
                                        src={fullUrl}
                                        alt={att.name || 'Şəkil'}
                                        className="web-chat-attachment-img"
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
                                    className="web-chat-attachment-doc-chip"
                                  >
                                    <FileText size={14} className="web-chat-doc-icon" />
                                    <span className="web-chat-doc-name">{att.name || 'Fayl'}</span>
                                    {att.size ? (
                                      <span className="web-chat-doc-size">{formatFileSize(att.size)}</span>
                                    ) : null}
                                    <Download size={13} className="web-chat-doc-dl" />
                                  </a>
                                );
                              })}
                            </div>
                          )}
                          <div className="web-chat-time">
                            <span>
                              {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            {isMe && (
                              <span className="web-chat-check-icon" title={msg.isRead ? 'Oxundu' : 'Çatdırıldı'}>
                                {msg.isRead ? (
                                  <CheckCheck size={13} color="#93c5fd" />
                                ) : (
                                  <Check size={13} color="rgba(255,255,255,0.7)" />
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Operator Typing Indicator */}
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
                  </>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick FAQ Suggestion Bar (when messages exist) */}
              {messages.length > 0 && !loading && (
                <div className="web-chat-quick-chips-bar">
                  {QUICK_FAQ_CHIPS.slice(0, 2).map((chip, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="web-chat-quick-chip-pill"
                      onClick={() => handleSendMessage(chip)}
                      disabled={sending}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Pending Attachments Preview Bar */}
              {pendingAttachments.length > 0 && (
                <div className="web-chat-pending-attachments">
                  {pendingAttachments.map((att, idx) => {
                    const isImg = isImageAttachment(att);
                    const fullUrl = resolveMediaUrl(att.url);
                    return (
                      <div key={`${att.url}-${idx}`} className="web-chat-pending-item">
                        {isImg ? (
                          <img src={fullUrl} alt={att.name} className="web-chat-pending-thumb" />
                        ) : (
                          <span className="web-chat-pending-file-icon">
                            <FileText size={14} />
                          </span>
                        )}
                        <span className="web-chat-pending-name" title={att.name}>
                          {att.name}
                        </span>
                        <button
                          type="button"
                          className="web-chat-pending-remove"
                          onClick={() => handleRemoveAttachment(idx)}
                          aria-label="Faylı sil"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Input Bar */}
              <form onSubmit={handleSubmit} className="web-chat-input-bar">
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
                  aria-label="Şəkil əlavə et"
                >
                  {uploading ? <Loader2 size={16} className="animate-spin" /> : <ImageIcon size={17} />}
                </button>
                <button
                  type="button"
                  className="web-chat-attach-btn"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={sending || uploading}
                  title="Fayl əlavə et"
                  aria-label="Fayl əlavə et"
                >
                  <Paperclip size={17} />
                </button>
                <input
                  type="text"
                  placeholder="Mesajınızı daxil edin..."
                  value={inputText}
                  onChange={handleInputChange}
                  disabled={sending}
                />
                <button
                  type="submit"
                  disabled={
                    sending ||
                    uploading ||
                    (!inputText.trim() && pendingAttachments.length === 0)
                  }
                  className="web-chat-send-btn"
                  title="Göndər"
                >
                  {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </div>
  );
};
