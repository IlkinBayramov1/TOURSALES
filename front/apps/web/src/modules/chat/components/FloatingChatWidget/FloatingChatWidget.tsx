import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageCircle,
  X,
  Send,
  CheckCheck,
  Check,
  Loader2,
  ArrowRight,
  LogIn
} from 'lucide-react';
import { chatApi } from '../../api/chatApi';
import { Conversation, ChatMessage, PinnedContextMeta } from '@toursales/types';
import { useSocket } from '../../../../shared/context/SocketContext';
import { useAuth } from '../../../../shared/context/AuthContext';
import './FloatingChatWidget.css';

interface FloatingChatWidgetProps {
  initialCompanyId?: string;
  contextType?: 'TOUR' | 'HOTEL' | 'BOOKING' | 'GENERAL';
  contextTourId?: string;
  contextHotelId?: string;
  contextBookingId?: string;
  hideLauncher?: boolean;
}

const QUICK_FAQ_CHIPS = [
  'Turun toplanış yeri və saatı haradadır?',
  'Rezervasiyanı necə dəyişə və ya ləğv edə bilərəm?',
  '30% depozit ödəmişəm, qalan balansı necə ödəyim?',
  'Bələdçi ilə necə əlaqə saxlaya bilərəm?'
];

export const FloatingChatWidget: React.FC<FloatingChatWidgetProps> = ({
  initialCompanyId = '',
  contextType = 'GENERAL',
  contextTourId,
  contextHotelId,
  contextBookingId,
  hideLauncher = false,
}) => {
  const { user } = useAuth();
  const { isConnected, socketService, joinChat, leaveChat, playChime } = useSocket();

  const [isOpen, setIsOpen] = useState(false);
  const [context, setContext] = useState({
    companyId: initialCompanyId,
    contextType,
    contextTourId,
    contextHotelId,
    contextBookingId,
  });
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Operator typing state
  const [operatorTyping, setOperatorTyping] = useState<{ isTyping: boolean; name: string }>({
    isTyping: false,
    name: 'Operator',
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const userTypingDebounceRef = useRef<NodeJS.Timeout | null>(null);

  // Listen for external open-chat custom events
  useEffect(() => {
    const handleOpenChat = (event: Event) => {
      const customEvent = event as CustomEvent<{
        companyId?: string;
        contextType?: 'TOUR' | 'HOTEL' | 'BOOKING' | 'GENERAL';
        contextTourId?: string;
        contextHotelId?: string;
        contextBookingId?: string;
      }>;
      if (customEvent.detail) {
        setContext(prev => ({
          ...prev,
          companyId: customEvent.detail.companyId || prev.companyId,
          contextType: customEvent.detail.contextType || 'GENERAL',
          contextTourId: customEvent.detail.contextTourId,
          contextHotelId: customEvent.detail.contextHotelId,
          contextBookingId: customEvent.detail.contextBookingId,
        }));
      }
      setIsOpen(true);
    };

    window.addEventListener('open-chat', handleOpenChat);
    return () => window.removeEventListener('open-chat', handleOpenChat);
  }, []);

  // Initialize or fetch conversation
  const initConversation = useCallback(async () => {
    if (!user) {
      setConversation(null);
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const conv = await chatApi.startOrGetConversation({
        companyId: context.companyId || '',
        contextType: context.contextType,
        contextTourId: context.contextTourId,
        contextHotelId: context.contextHotelId,
        contextBookingId: context.contextBookingId,
      });
      setConversation(conv);
      if (conv) {
        setUnreadCount(conv.unreadCountUser || 0);
        const msgs = await chatApi.getMessages(conv.id);
        setMessages(msgs);
        if (conv.unreadCountUser > 0) {
          await chatApi.markAsRead(conv.id);
          setUnreadCount(0);
        }
      }
    } catch (err) {
      console.error('Failed to init chat conversation:', err);
    } finally {
      setLoading(false);
    }
  }, [context, user]);

  useEffect(() => {
    return () => {
      if (userTypingDebounceRef.current) {
        clearTimeout(userTypingDebounceRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isOpen) {
      initConversation();
    }
  }, [isOpen, initConversation]);

  // Real-Time Socket.io Connection & Listeners
  useEffect(() => {
    if (!conversation) return;

    // 1. Join room
    joinChat(conversation.id);

    // 2. Listen to instant new messages
    const unsubMsg = socketService.onNewMessage((newMsg: any) => {
      if (newMsg.conversationId !== conversation.id) return;

      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });

      // Play chime if message came from vendor/support
      if (newMsg.senderRole !== 'USER') {
        playChime();
        setOperatorTyping({ isTyping: false, name: '' });
      }

      if (isOpenRef.current) {
        chatApi.markAsRead(conversation.id).catch(() => {});
        setUnreadCount(0);
      } else {
        setUnreadCount((prev) => prev + 1);
      }
    });

    // 3. Listen to typing events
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

    // 4. Listen to read events
    const unsubRead = socketService.onChatRead((data) => {
      if (data.conversationId === conversation.id && data.readerRole !== 'USER') {
        setMessages((prev) =>
          prev.map((m) => (m.senderRole === 'USER' ? { ...m, isRead: true } : m))
        );
      }
    });

    return () => {
      leaveChat(conversation.id);
      unsubMsg();
      unsubTyping();
      unsubRead();
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, [conversation, joinChat, leaveChat, playChime, socketService]);

  // Periodic fallback refresh (every 12s)
  useEffect(() => {
    if (!isOpen || !conversation) return;

    const interval = setInterval(async () => {
      try {
        const fresh = await chatApi.getMessages(conversation.id);
        setMessages(fresh);
      } catch (e) {
        // silent
      }
    }, 12000);

    return () => clearInterval(interval);
  }, [isOpen, conversation]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, operatorTyping.isTyping]);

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
    const text = (textToSend || inputText).trim();
    if (!text || !conversation || sending) return;

    if (!textToSend) setInputText('');
    setSending(true);

    // Stop typing immediately
    socketService.sendTyping(conversation.id, user?.name || 'Müştəri', false);

    try {
      const newMsg = await chatApi.sendMessage(conversation.id, {
        content: text,
      });
      setMessages((prev) => {
        if (prev.some((m) => m.id === newMsg.id)) return prev;
        return [...prev, newMsg];
      });
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage();
  };

  let pinned: PinnedContextMeta | null = null;
  if (conversation?.pinnedMeta) {
    try {
      pinned = typeof conversation.pinnedMeta === 'string'
        ? JSON.parse(conversation.pinnedMeta)
        : conversation.pinnedMeta;
    } catch (e) {
      pinned = null;
    }
  }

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
          {!isOpen && unreadCount > 0 && (
            <span className="web-chat-unread-badge">{unreadCount}</span>
          )}
        </button>
      )}

      {/* Chat Window */}
      {isOpen && (
        <div className="web-chat-window">
          {/* Header */}
          <div className="web-chat-header">
            <div className="web-chat-header-title">
              <div className="web-chat-company-avatar">
                {conversation?.company?.logoUrl ? (
                  <img
                    src={conversation.company.logoUrl}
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
            </div>

            <button
              type="button"
              className="web-chat-close-btn"
              onClick={() => setIsOpen(false)}
              aria-label="Çatı bağla"
            >
              <X size={20} />
            </button>
          </div>

          {/* Pinned Context Meta Banner */}
          {pinned && (
            <div className="web-chat-pinned-meta">
              {pinned.image && (
                <img src={pinned.image} alt={pinned.title} className="web-chat-pinned-img" />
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
            {!user ? (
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
            ) : loading ? (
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
                  return (
                    <div
                      key={msg.id}
                      className={`web-chat-bubble ${isMe ? 'user' : 'vendor'}`}
                    >
                      <div className="web-chat-bubble-content">{msg.content}</div>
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

          {/* Input Bar */}
          {user && (
            <form onSubmit={handleSubmit} className="web-chat-input-bar">
              <input
                type="text"
                placeholder="Mesajınızı daxil edin..."
                value={inputText}
                onChange={handleInputChange}
                disabled={sending}
              />
              <button
                type="submit"
                disabled={sending || !inputText.trim()}
                className="web-chat-send-btn"
                title="Göndər"
              >
                {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};
