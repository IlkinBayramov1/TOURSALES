import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquare,
  Search,
  Send,
  ExternalLink,
  Zap,
  Plus,
  Loader2,
  CheckCheck,
  Building,
  Compass,
  Calendar,
  X,
  Trash2,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Download,
  UserCheck,
  Phone,
  ShoppingBag,
  CheckCircle2,
  Sparkles,
  MessageCircle,
  Tag,
  Mail,
  ShieldCheck,
  LifeBuoy,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { resolveMediaUrl } from '@toursales/ui';
import { vendorSupportApi } from '../../api/vendorSupportApi';
import { vendorSocketService, playNotificationSound } from '../../../../shared/services/vendorSocketService';
import { useVendorNotifications } from '../../../../shared/context/VendorNotificationContext';
import { useVendorToast } from '../../../../shared/context/VendorToastContext';
import { Conversation, ChatMessage, CannedResponse, PinnedContextMeta } from '@toursales/types';
import './VendorChatPage.css';

interface CustomerCrmData {
  contactUnlocked: boolean;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    phoneNumber: string | null;
    status: string;
    createdAt: string;
  };
  totalBookingsCount: number;
  recentBookings: Array<{
    id: string;
    bookingNumber?: string;
    kind?: string;
    title: string;
    tripDate?: string | null;
    status: string;
    paymentStatus: string;
    totalAmount: number | string;
    seats: number;
    createdAt: string;
    requestId?: string;
  }>;
}

export const VendorChatPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const targetConversationId = searchParams.get('conversationId');
  const handledTargetConvIdRef = useRef<string | null>(null);
  const { markConversationRead, refreshNotifications } = useVendorNotifications();
  const { error: toastError, success: toastSuccess } = useVendorToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConv, setSelectedConv] = useState<Conversation | null>(null);
  const selectedConvIdRef = useRef<string | null>(null);
  const conversationsRef = useRef<Conversation[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [cannedResponses, setCannedResponses] = useState<CannedResponse[]>([]);
  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'ALL' | 'UNANSWERED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [pendingFiles, setPendingFiles] = useState<Array<{ file: File; preview?: string }>>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [customerTyping, setCustomerTyping] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  // CRM Profile State (Stage 4)
  const [crmProfile, setCrmProfile] = useState<CustomerCrmData | null>(null);
  const [loadingCrm, setLoadingCrm] = useState(false);
  const [showCrmSidebar, setShowCrmSidebar] = useState(true);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Special Offer modal state (Stage 4)
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerTourName, setOfferTourName] = useState('');
  const [offerDiscountPercent, setOfferDiscountPercent] = useState('10');
  const [offerPromoCode, setOfferPromoCode] = useState('');
  const [offerNote, setOfferNote] = useState('Sizin üçün xüsusi endirimli təklif təqdim edirik! Rezervasiya zamanı promokodu qeyd edin.');
  const [sendingOffer, setSendingOffer] = useState(false);

  // New canned modal
  const [showAddCannedModal, setShowAddCannedModal] = useState(false);
  const [newCannedTitle, setNewCannedTitle] = useState('');
  const [newCannedShortcut, setNewCannedShortcut] = useState('');
  const [newCannedContent, setNewCannedContent] = useState('');
  const [savingCanned, setSavingCanned] = useState(false);

  // Delete conversation confirmation modal
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingConv, setDeletingConv] = useState(false);

  // Redirect to Support Modal ("Dəstəyə yönləndir")
  const [showRedirectModal, setShowRedirectModal] = useState(false);
  const [redirectDept, setRedirectDept] = useState('CANCELLATION_REFUND');
  const [redirectBookingId, setRedirectBookingId] = useState('');
  const [redirectReason, setRedirectReason] = useState('');
  const [sendingRedirect, setSendingRedirect] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    selectedConvIdRef.current = selectedConv?.id || null;
  }, [selectedConv?.id]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  // Load conversations and canned responses
  const fetchConversations = useCallback(async () => {
    try {
      const data = await vendorSupportApi.getConversations();
      const sorted = [...data].sort(
        (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
      );
      setConversations(sorted);
      setSelectedConv((prev) => {
        if (targetConversationId) {
          const matched = sorted.find((c) => c.id === targetConversationId);
          if (matched) {
            handledTargetConvIdRef.current = targetConversationId;
            return matched;
          }
          return prev && prev.id === targetConversationId ? prev : null;
        }
        if (prev) {
          const updatedPrev = sorted.find((c) => c.id === prev.id);
          return updatedPrev || (sorted.length > 0 ? sorted[0] : null);
        }
        return sorted.length > 0 ? sorted[0] : null;
      });
    } catch (err) {
      console.error('Failed to load conversations:', err);
    } finally {
      setLoading(false);
    }
  }, [targetConversationId]);

  useEffect(() => {
    if (!targetConversationId) {
      handledTargetConvIdRef.current = null;
      return;
    }
    if (handledTargetConvIdRef.current === targetConversationId) return;
    const matched = conversations.find((c) => c.id === targetConversationId);
    if (matched) {
      handledTargetConvIdRef.current = targetConversationId;
      setSelectedConv(matched);
    } else if (!loading) {
      fetchConversations();
    }
  }, [targetConversationId, conversations, loading, fetchConversations]);

  const fetchCanned = async () => {
    try {
      const data = await vendorSupportApi.getCannedResponses();
      setCannedResponses(data);
    } catch (err) {
      console.error('Failed to load canned responses:', err);
    }
  };

  // Ensure Socket.io is connected on mount (do NOT disconnect shared layout socket on unmount)
  useEffect(() => {
    vendorSocketService.connect();
  }, []);

  useEffect(() => {
    fetchConversations();
    fetchCanned();
  }, [fetchConversations]);

  // Load messages and manage Socket room when selectedConv changes
  useEffect(() => {
    const convId = selectedConv?.id;
    if (!convId) return;

    let isMounted = true;
    setMessagesLoading(true);
    setCustomerTyping(false);

    // Join room
    vendorSocketService.joinChat(convId);

    const loadMsgs = async () => {
      try {
        const msgs = await vendorSupportApi.getMessages(convId);
        if (isMounted) {
          setMessages(msgs);
          if ((selectedConv?.unreadCountVendor || 0) > 0) {
            await vendorSupportApi.markAsRead(convId);
            markConversationRead(convId);
            setConversations(prev =>
              prev.map(c => (c.id === convId ? { ...c, unreadCountVendor: 0 } : c))
            );
          }
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
      } finally {
        if (isMounted) setMessagesLoading(false);
      }
    };

    loadMsgs();

    // Fallback sync polling every 12 seconds
    const interval = setInterval(async () => {
      try {
        const fresh = await vendorSupportApi.getMessages(convId);
        if (isMounted) setMessages(fresh);
      } catch (e) {
        // silent
      }
    }, 12000);

    return () => {
      isMounted = false;
      clearInterval(interval);
      vendorSocketService.leaveChat(convId);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedConv?.id]);

  // Load Customer CRM Profile when selectedConv changes (Stage 4)
  useEffect(() => {
    if (!selectedConv?.id) {
      setCrmProfile(null);
      return;
    }

    let isCurrent = true;
    setLoadingCrm(true);
    vendorSupportApi.getCustomerProfile(selectedConv.id)
      .then(profile => {
        if (isCurrent) {
          setCrmProfile(profile);
        }
      })
      .catch(err => {
        console.error('Failed to load CRM profile:', err);
        if (isCurrent) setCrmProfile(null);
      })
      .finally(() => {
        if (isCurrent) setLoadingCrm(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [selectedConv?.id]);

  // Real-time Socket Event Listeners
  useEffect(() => {
    // 1. Listen for new incoming chat message
    const unsubMsg = vendorSocketService.onNewMessage((newMsg) => {
      const activeConvId = selectedConvIdRef.current;
      const lastText = newMsg.content || '[Fayl]';

      if (activeConvId && newMsg.conversationId === activeConvId) {
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          return [...prev, newMsg];
        });
        setConversations(prev =>
          prev
            .map(c =>
              c.id === activeConvId
                ? {
                    ...c,
                    unreadCountVendor: 0,
                    lastMessageText: lastText,
                    lastMessage: lastText,
                    lastMessageAt: newMsg.createdAt,
                  }
                : c
            )
            .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
        );
        if (newMsg.senderRole === 'USER') {
          playNotificationSound();
          vendorSupportApi.markAsRead(activeConvId).catch(() => {});
          markConversationRead(activeConvId);
        }
      } else {
        // Message arrived in another conversation
        playNotificationSound();
        const exists = conversationsRef.current.some(c => c.id === newMsg.conversationId);
        if (!exists) {
          fetchConversations();
          return;
        }
        setConversations(prev =>
          prev
            .map(c =>
              c.id === newMsg.conversationId
                ? {
                    ...c,
                    unreadCountVendor:
                      newMsg.senderRole === 'USER'
                        ? (c.unreadCountVendor || 0) + 1
                        : c.unreadCountVendor,
                    lastMessageText: lastText,
                    lastMessage: lastText,
                    lastMessageAt: newMsg.createdAt,
                  }
                : c
            )
            .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
        );
      }
    });

    // 2. Listen for customer typing indicator
    let typingTimer: any = null;
    const unsubTyping = vendorSocketService.onTyping(({ conversationId, senderRole, isTyping }) => {
      if (selectedConvIdRef.current === conversationId && senderRole === 'USER') {
        setCustomerTyping(isTyping);
        clearTimeout(typingTimer);
        if (isTyping) {
          typingTimer = setTimeout(() => setCustomerTyping(false), 3500);
        }
      }
    });

    // 3. Listen for read status
    const unsubRead = vendorSocketService.onChatRead(({ conversationId, readerRole }) => {
      if (selectedConvIdRef.current === conversationId && readerRole === 'USER') {
        setMessages(prev => prev.map(m => ({ ...m, isRead: true })));
      }
    });

    // 4. Listen for conversation updates (including status BLOCKED/ACTIVE)
    const unsubUpdate = vendorSocketService.onConversationUpdated(({ conversationId, lastMessageText, lastMessageAt, status }: any) => {
      const exists = conversationsRef.current.some(c => c.id === conversationId);
      if (!exists) {
        fetchConversations();
        return;
      }
      setConversations(prev =>
        prev
          .map(c =>
            c.id === conversationId
              ? { ...c, lastMessageText, lastMessage: lastMessageText, lastMessageAt, ...(status ? { status } : {}) }
              : c
          )
          .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
      );
      if (selectedConvIdRef.current === conversationId && status) {
        setSelectedConv(prev => (prev ? { ...prev, status } : null));
      }
    });

    return () => {
      unsubMsg();
      unsubTyping();
      unsubRead();
      unsubUpdate();
      clearTimeout(typingTimer);
    };
  }, [fetchConversations, markConversationRead]);

  // Scroll to bottom on messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const selected = Array.from(e.target.files);
    const newItems = selected.map(file => {
      const isImg = file.type.startsWith('image/');
      return {
        file,
        preview: isImg ? URL.createObjectURL(file) : undefined,
      };
    });
    setPendingFiles(prev => [...prev, ...newItems]);
    e.target.value = '';
  };

  const handleRemovePendingFile = (index: number) => {
    setPendingFiles(prev => {
      const target = prev[index];
      if (target?.preview) {
        URL.revokeObjectURL(target.preview);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const parseAttachments = (raw?: string | null | any): Array<{ url: string; name: string; size?: number; type?: string }> => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  const formatFileSize = (bytes?: number): string => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  // Send message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedConv || selectedConv.status === 'BLOCKED') return;
    if ((!inputText.trim() && pendingFiles.length === 0) || sending || uploadingFile) return;

    const content = inputText.trim();
    setInputText('');
    setSending(true);

    try {
      let uploadedAttachments: Array<{ url: string; name: string; size?: number; type?: string }> = [];

      if (pendingFiles.length > 0) {
        setUploadingFile(true);
        for (const item of pendingFiles) {
          try {
            const uploaded = await vendorSupportApi.uploadFile(item.file);
            if (!uploaded?.url) {
              throw new Error('Fayl URL-i alınmadı');
            }
            uploadedAttachments.push({
              url: uploaded.url,
              name: uploaded.originalName || item.file.name,
              size: uploaded.size || item.file.size,
              type: uploaded.mimetype || item.file.type,
            });
          } catch (uploadErr) {
            console.error('File upload failed for', item.file.name, uploadErr);
            toastError(`"${item.file.name}" faylı yüklənə bilmədi. Zəhmət olmasa yenidən cəhd edin.`);
            setInputText(content);
            return;
          }
        }
        setPendingFiles([]);
      }

      const sent = await vendorSupportApi.sendMessage(
        selectedConv.id,
        content,
        uploadedAttachments
      );
      setMessages(prev => (prev.some(m => m.id === sent.id) ? prev : [...prev, sent]));

      const displayLastMsg = content || (uploadedAttachments.length > 0 ? `[Fayl: ${uploadedAttachments[0].name}]` : '[Fayl göndərildi]');
      // Update last message & answered status in conversation list
      setConversations(prev =>
        prev.map(c =>
          c.id === selectedConv.id
            ? {
                ...c,
                lastMessageText: displayLastMsg,
                lastMessage: displayLastMsg,
                lastMessageAt: new Date().toISOString(),
                lastMessageSenderRole: 'VENDOR',
                isUnansweredByVendor: false,
                unreadCountVendor: 0,
              }
            : c
        )
      );
    } catch (err: any) {
      console.error('Failed to send message:', err);
      toastError(err?.response?.data?.message || 'Mesaj göndərilərkən xəta baş verdi.');
      setInputText(content);
    } finally {
      setSending(false);
      setUploadingFile(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Canned response selection
  const handleApplyCanned = (canned: CannedResponse) => {
    setInputText(prev => (prev ? `${prev} ${canned.content}` : canned.content));
  };

  // Delete canned response
  const handleDeleteCanned = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await vendorSupportApi.deleteCannedResponse(id);
      setCannedResponses(prev => prev.filter(c => c.id !== id));
    } catch (err) {
      console.error('Failed to delete canned response:', err);
    }
  };

  // Create new canned response
  const handleSaveCanned = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCannedTitle.trim() || !newCannedContent.trim()) return;

    setSavingCanned(true);
    try {
      const shortcut = newCannedShortcut.startsWith('/')
        ? newCannedShortcut
        : `/${newCannedShortcut.replace(/[^a-zA-Z0-9]/g, '')}`;
      const saved = await vendorSupportApi.createCannedResponse({
        title: newCannedTitle.trim(),
        shortcut: shortcut || '/cavab',
        content: newCannedContent.trim(),
      });
      setCannedResponses(prev => [...prev, saved]);
      setShowAddCannedModal(false);
      setNewCannedTitle('');
      setNewCannedShortcut('');
      setNewCannedContent('');
    } catch (err) {
      console.error('Failed to create canned response:', err);
    } finally {
      setSavingCanned(false);
    }
  };

  // Update conversation status (Aktiv / Bloklanıb)
  const handleUpdateStatus = async (newStatus: 'ACTIVE' | 'BLOCKED') => {
    if (!selectedConv || statusUpdating) return;
    setStatusUpdating(true);
    try {
      const updated = await vendorSupportApi.updateConversationStatus(selectedConv.id, newStatus);
      setSelectedConv(prev => (prev ? { ...prev, ...updated, status: newStatus } : null));
      setConversations(prev =>
        prev.map(c => (c.id === selectedConv.id ? { ...c, status: newStatus, blockedByRole: updated?.blockedByRole } : c))
      );
      toastSuccess(newStatus === 'BLOCKED' ? 'Söhbət bloklandı.' : 'Söhbət aktiv edildi.');
    } catch (err: any) {
      toastError(err?.response?.data?.message || 'Status yenilənə bilmədi.');
    } finally {
      setStatusUpdating(false);
    }
  };

  // Redirect customer to Support ("Dəstəyə yönləndir")
  const handleOpenRedirectModal = () => {
    setRedirectDept('CANCELLATION_REFUND');
    setRedirectBookingId(
      selectedConv?.contextBookingId || crmProfile?.recentBookings?.[0]?.id || ''
    );
    setRedirectReason('');
    setShowRedirectModal(true);
  };

  const handleConfirmRedirectSupport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || sendingRedirect) return;
    setSendingRedirect(true);
    try {
      const sent = await vendorSupportApi.redirectSupport(selectedConv.id, {
        department: redirectDept,
        bookingId: redirectBookingId || undefined,
        reason: redirectReason.trim() || undefined,
      });
      setMessages(prev => (prev.some(m => m.id === sent.id) ? prev : [...prev, sent]));
      setConversations(prev =>
        prev.map(c =>
          c.id === selectedConv.id
            ? {
                ...c,
                lastMessageText: 'Dəstək Mərkəzinə yönləndirmə',
                lastMessage: 'Dəstək Mərkəzinə yönləndirmə',
                lastMessageAt: sent.createdAt,
                isUnansweredByVendor: false,
                lastMessageSenderRole: 'VENDOR',
              }
            : c
        )
      );
      setShowRedirectModal(false);
      toastSuccess('Dəstək bileti keçidi müştəriyə göndərildi.');
    } catch (err: any) {
      toastError(err?.response?.data?.message || 'Yönləndirmə göndərilmədi.');
    } finally {
      setSendingRedirect(false);
    }
  };

  // Delete conversation (soft-delete)
  const handleDeleteConversation = async () => {
    if (!selectedConv || deletingConv) return;
    const targetId = selectedConv.id;
    setDeletingConv(true);
    try {
      await vendorSupportApi.deleteConversation(targetId);
      setConversations(prev => prev.filter(c => c.id !== targetId));
      setSelectedConv(null);
      setMessages([]);
      setShowDeleteModal(false);
      toastSuccess('Söhbət silindi.');
      refreshNotifications();
    } catch (err) {
      console.error('Failed to delete conversation:', err);
      toastError('Söhbət silinərkən xəta baş verdi.');
    } finally {
      setDeletingConv(false);
    }
  };

  // Open Special Offer Modal (Stage 4)
  const handleOpenOfferModal = () => {
    if (pinned?.title) {
      setOfferTourName(pinned.title);
    } else {
      setOfferTourName('');
    }
    setShowOfferModal(true);
  };

  // Send Special Offer Message (Stage 4)
  const handleSendSpecialOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || sendingOffer) return;

    setSendingOffer(true);
    try {
      const offerMessage = 
`XÜSUSİ TƏKLİF & ENDİRİM:
──────────────────────
Xidmət: ${offerTourName || 'Seçilmiş Xidmət'}
Endirim: -${offerDiscountPercent}%
Promokod: ${offerPromoCode || 'VIP-ENDİRİM'}
Qeyd: ${offerNote}
──────────────────────
Rezervasiya edərkən bu promokoddan istifadə edərək dərhal endirim əldə edə bilərsiniz!`;

      const sent = await vendorSupportApi.sendMessage(selectedConv.id, offerMessage, []);
      setMessages(prev => (prev.some(m => m.id === sent.id) ? prev : [...prev, sent]));
      setShowOfferModal(false);
      setConversations(prev =>
        prev.map(c =>
          c.id === selectedConv.id
            ? {
                ...c,
                lastMessageText: `Xüsusi Təklif: ${offerDiscountPercent}% endirim`,
                lastMessage: `Xüsusi Təklif: ${offerDiscountPercent}% endirim`,
                lastMessageAt: new Date().toISOString(),
              }
            : c
        )
      );
    } catch (err) {
      console.error('Failed to send special offer:', err);
    } finally {
      setSendingOffer(false);
    }
  };

  // Filter conversations: İki filtr (Hamısı / Cavabsız)
  const isConvUnanswered = (c: Conversation) =>
    Boolean(
      c.isUnansweredByVendor ||
        c.lastMessageSenderRole === 'USER' ||
        c.lastUnansweredUserMessageAt ||
        (c.unreadCountVendor || 0) > 0
    );

  const unansweredCount = conversations.filter(isConvUnanswered).length;

  const filteredConversations = conversations.filter(c => {
    if (filterMode === 'UNANSWERED' && !isConvUnanswered(c)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const userName = c.user?.name?.toLowerCase() || '';
      const lastMsg = (c.lastMessageText || c.lastMessage || '')?.toLowerCase();
      return userName.includes(q) || lastMsg.includes(q);
    }
    return true;
  });

  const totalUnread = conversations.reduce((acc, c) => acc + (c.unreadCountVendor || 0), 0);

  const pinned: PinnedContextMeta | null = useMemo(() => {
    if (!selectedConv?.pinnedMeta) return null;
    if (typeof selectedConv.pinnedMeta === 'object') return selectedConv.pinnedMeta as PinnedContextMeta;
    try {
      return JSON.parse(selectedConv.pinnedMeta) as PinnedContextMeta;
    } catch {
      return null;
    }
  }, [selectedConv]);
  const formatDisplayDate = (d?: string | null) => {
    if (!d) return '';
    try {
      const date = new Date(d);
      if (isNaN(date.getTime())) return d;
      return date.toLocaleDateString('az-AZ', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return d;
    }
  };

  const getPreviewText = (raw?: string | null) => {
    if (!raw) return 'Yeni söhbət başlandı';
    if (raw.includes('XÜSUSİ TƏKLİF')) {
      const discountMatch = raw.match(/Endirim:\s*([^\n]+)/i);
      return discountMatch ? `Fərdi Təklif (${discountMatch[1].trim()})` : 'Fərdi Satış Təklifi';
    }
    return raw;
  };

  const renderSpecialOfferCard = (content: string, isVendor: boolean) => {
    const serviceMatch = content.match(/(?:Xidmət|Tur):\s*([^\n]+)/i);
    const discountMatch = content.match(/Endirim:\s*([^\n]+)/i);
    const promoMatch = content.match(/Promokod:\s*([^\n]+)/i);
    const noteMatch = content.match(/Qeyd:\s*([^\n─━]+)/i);

    const service = serviceMatch ? serviceMatch[1].trim() : 'Fərdi Xidmət / Tur';
    const discount = discountMatch ? discountMatch[1].trim() : '';
    const promo = promoMatch ? promoMatch[1].replace(/[`]/g, '').trim() : '';
    const note = noteMatch ? noteMatch[1].trim() : '';

    return (
      <div className={`vendor-voucher-card ${isVendor ? 'outgoing-voucher' : 'incoming-voucher'}`}>
        <div className="vendor-voucher-badge-row">
          <div className="vendor-voucher-badge">
            <Sparkles size={12} />
            <span>FƏRDİ SATIŞ TƏKLİFİ</span>
          </div>
          {discount && <div className="vendor-voucher-discount-pill">{discount}</div>}
        </div>

        <div className="vendor-voucher-service-title">{service}</div>

        {promo && (
          <div className="vendor-voucher-coupon-wrap">
            <span className="vendor-voucher-coupon-label">Promokod:</span>
            <div className="vendor-voucher-coupon-box">
              <span className="vendor-voucher-coupon-code">{promo}</span>
              <button
                type="button"
                className="vendor-voucher-copy-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  navigator.clipboard.writeText(promo);
                }}
                title="Kodu kopyala"
              >
                Kopyala
              </button>
            </div>
          </div>
        )}

        {note && <div className="vendor-voucher-note">{note}</div>}
      </div>
    );
  };

  return (
    <div className="vendor-chat-container">
      {/* Left Column: Conversation List */}
      <div className="vendor-chat-sidebar">
        <div className="vendor-chat-sidebar-header">
          <div className="vendor-chat-sidebar-title">
            <span>Müştəri Mesajları</span>
            {totalUnread > 0 && (
              <span className="vendor-chat-unread-total">{totalUnread} yeni</span>
            )}
          </div>

          <div className="vendor-chat-search-wrap">
            <Search size={16} />
            <input
              type="text"
              className="vendor-chat-search-input"
              placeholder="Müştəri və ya mesaj axtar..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="vendor-chat-filters">
            <button
              type="button"
              className={`vendor-chat-filter-btn ${filterMode === 'ALL' ? 'active' : ''}`}
              onClick={() => setFilterMode('ALL')}
            >
              Hamısı ({conversations.length})
            </button>
            <button
              type="button"
              className={`vendor-chat-filter-btn ${filterMode === 'UNANSWERED' ? 'active' : ''}`}
              onClick={() => setFilterMode('UNANSWERED')}
            >
              Cavabsız ({unansweredCount})
            </button>
          </div>
        </div>

        <div className="vendor-chat-list">
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
              <Loader2 size={28} className="animate-spin" color="#2563eb" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px 20px', color: '#94a3b8', fontSize: '0.9rem' }}>
              Mesaj tapılmadı.
            </div>
          ) : (
            filteredConversations.map(conv => {
              const isSelected = selectedConv?.id === conv.id;
              const hasUnread = (conv.unreadCountVendor || 0) > 0;
              return (
                <div
                  key={conv.id}
                  className={`vendor-chat-item ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedConv(conv)}
                >
                  <div className="vendor-chat-avatar">
                    {conv.user?.name ? conv.user.name.charAt(0).toUpperCase() : 'M'}
                  </div>
                  <div className="vendor-chat-item-body">
                    <div className="vendor-chat-item-header">
                      <span className="vendor-chat-item-name">
                        {conv.user?.name || 'Müştəri'}
                      </span>
                      <span className="vendor-chat-item-time">
                        {conv.lastMessageAt
                          ? new Date(conv.lastMessageAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : ''}
                      </span>
                    </div>

                    <span className="vendor-chat-item-meta-tag">
                      {conv.threadScope === 'CUSTOM_TOUR' || conv.contextType === 'CUSTOM_TOUR'
                        ? 'Fərdi Tur Tenderi'
                        : conv.status === 'BLOCKED'
                        ? 'Bloklanıb'
                        : 'Tur Sual-Cavabı'}
                    </span>

                    <div className="vendor-chat-item-preview">
                      <span>{getPreviewText(conv.lastMessageText || conv.lastMessage)}</span>
                      {hasUnread && (
                        <span className="vendor-chat-unread-badge">
                          {conv.unreadCountVendor}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Chat Main Area */}
      {selectedConv ? (
        <>
          <div className="vendor-chat-main">
          {/* Header */}
          <div className="vendor-chat-header">
            <div className="vendor-chat-header-user">
              <div className="vendor-chat-avatar">
                {selectedConv.user?.name ? selectedConv.user.name.charAt(0).toUpperCase() : 'M'}
              </div>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="vendor-chat-header-name">
                    {selectedConv.user?.name || 'Müştəri'}
                  </span>
                  <span className={`vendor-status-pill ${selectedConv.status === 'BLOCKED' ? 'blocked' : 'active'}`}>
                    {selectedConv.status === 'BLOCKED' ? 'Bloklanıb' : 'Aktiv'}
                  </span>
                </div>
                <div className="vendor-chat-header-status">
                  <div className="vendor-chat-header-dot" />
                  <span>
                    {selectedConv.contactUnlocked && (selectedConv.user?.phoneNumber || selectedConv.user?.email)
                      ? `Təsdiqlənmiş Müştəri • ${selectedConv.user.phoneNumber || selectedConv.user.email}`
                      : 'Müştəri • Əlaqə sifariş təsdiqindən sonra açılır'}
                  </span>
                </div>
              </div>
            </div>

            <div className="vendor-chat-header-actions">
              {selectedConv.status !== 'BLOCKED' && (
                <button
                  type="button"
                  className="vendor-header-action-btn redirect-support"
                  onClick={handleOpenRedirectModal}
                  title="Pul qaytarma və ya şikayət zamanı müştəriyə Dəstək bileti keçidi göndər"
                >
                  <LifeBuoy size={14} />
                  <span>Dəstəyə yönləndir</span>
                </button>
              )}

              <button
                type="button"
                className="vendor-header-action-btn offer"
                onClick={handleOpenOfferModal}
                disabled={selectedConv.status === 'BLOCKED'}
                title="Müştəriyə Fərdi Endirim & Promokod Təklif Et"
              >
                <Sparkles size={14} />
                <span>Xüsusi Təklif</span>
              </button>

              <button
                type="button"
                className="vendor-header-action-btn secondary"
                onClick={() => setShowAddCannedModal(true)}
                title="Şablon Cavab Əlavə Et"
              >
                <Plus size={14} />
                <span>Tez Cavab</span>
              </button>

              <button
                type="button"
                className={`vendor-header-action-btn ${showCrmSidebar ? 'active-crm' : 'secondary'}`}
                onClick={() => setShowCrmSidebar(prev => !prev)}
                title="Müştəri Kartını aç/bağla"
              >
                <UserCheck size={14} />
                <span>Müştəri Kartı</span>
              </button>

              <button
                type="button"
                className="vendor-header-action-btn danger"
                onClick={() => setShowDeleteModal(true)}
                title="Söhbəti Sil"
              >
                <Trash2 size={14} />
                <span>Söhbəti Sil</span>
              </button>
            </div>
          </div>

          {/* Pinned Context Banner */}
          {pinned && (
            <div className="vendor-chat-pinned-banner">
              <div className="vendor-chat-pinned-info">
                {(pinned.imageUrl || pinned.image) ? (
                  <img src={resolveMediaUrl(pinned.imageUrl || pinned.image)} alt={pinned.title} className="vendor-chat-pinned-thumb" />
                ) : (
                  <div className="vendor-chat-avatar" style={{ borderRadius: 8 }}>
                    <Compass size={20} />
                  </div>
                )}
                <div>
                  <div className="vendor-chat-pinned-title">{pinned.title}</div>
                  <div className="vendor-chat-pinned-sub">
                    {pinned.price && <span className="vendor-pinned-price">{pinned.price} ₼</span>}
                    {pinned.price && pinned.date && <span className="vendor-pinned-dot">•</span>}
                    {pinned.date && <span>{formatDisplayDate(pinned.date)}</span>}
                    {pinned.status && (
                      <>
                        <span className="vendor-pinned-dot">•</span>
                        <span className="vendor-pinned-status">{pinned.status}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {pinned.link && (
                <a
                  href={pinned.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="vendor-chat-pinned-btn"
                >
                  <span>Məhsula Bax</span>
                  <ExternalLink size={14} />
                </a>
              )}
            </div>
          )}

          {/* Messages Thread */}
          <div className="vendor-chat-messages">
            {messagesLoading ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
                <Loader2 size={32} className="animate-spin" color="#2563eb" />
              </div>
            ) : messages.length === 0 ? (
              <div className="vendor-chat-empty-view">
                <MessageSquare size={40} />
                <p>Hələ heç bir mesaj yazılmayıb. İlk mesajı siz göndərin!</p>
              </div>
            ) : (
              messages.map(msg => {
                const msgType = String(msg.messageType || 'TEXT').toUpperCase();
                let parsedMeta: any = null;
                try {
                  parsedMeta = msg.metaJson ? (typeof msg.metaJson === 'string' ? JSON.parse(msg.metaJson) : msg.metaJson) : null;
                } catch {
                  parsedMeta = null;
                }

                if (msgType === 'CONTEXT_CARD' && parsedMeta) {
                  return (
                    <div key={msg.id} className="vendor-chat-inline-context-card">
                      <Compass size={15} color="#2563eb" />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <strong>{parsedMeta.title || msg.content}</strong>
                        <span style={{ marginLeft: 8, color: '#64748b', fontSize: '0.75rem' }}>
                          {parsedMeta.type === 'BOOKING' ? `Sifariş #${parsedMeta.bookingNumber}` : parsedMeta.price ? `${parsedMeta.price} ₼` : ''}
                        </span>
                      </div>
                      {parsedMeta.link && (
                        <a href={parsedMeta.link} target="_blank" rel="noopener noreferrer" className="vendor-chat-pinned-btn" style={{ padding: '4px 8px', fontSize: '0.72rem' }}>
                          Bax <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  );
                }

                if (msgType === 'SUPPORT_REDIRECT' || msgType === 'SUPPORT_NUDGE') {
                  return (
                    <div key={msg.id} className="vendor-chat-redirect-notice-card">
                      <LifeBuoy size={15} color="#b45309" />
                      <div>
                        <strong>{msgType === 'SUPPORT_NUDGE' ? 'Sistem Dəstək Təklifi (24 saat)' : 'Dəstək Mərkəzinə Yönləndirmə'}</strong>
                        <p style={{ margin: '3px 0 0', fontSize: '0.8rem' }}>{msg.content}</p>
                      </div>
                    </div>
                  );
                }

                if (msgType === 'SYSTEM' || (msg.isSystemEvent && msg.senderRole === 'SYSTEM')) {
                  return (
                    <div key={msg.id} className="vendor-chat-system-notice">
                      <AlertCircle size={13} />
                      <span>{msg.content}</span>
                    </div>
                  );
                }

                const isVendor = msg.senderRole === 'VENDOR' || msg.senderRole === 'ADMIN';
                const msgAttachments = parseAttachments(msg.attachments);
                const isSpecialOffer = msgType === 'PROMO_OFFER' || msg.content?.includes('XÜSUSİ TƏKLİF');
                return (
                  <div
                    key={msg.id}
                    className={`vendor-msg-wrap ${isVendor ? 'outgoing' : 'incoming'} ${isSpecialOffer ? 'offer-msg-wrap' : ''}`}
                  >
                    {isSpecialOffer ? (
                      renderSpecialOfferCard(msg.content, isVendor)
                    ) : (
                      <div className="vendor-msg-bubble">
                        {msg.content && <div className="vendor-msg-text">{msg.content}</div>}
                        {msgAttachments.length > 0 && (
                          <div className="vendor-msg-attachments-wrap">
                            {msgAttachments.map((att, idx) => {
                              const isImg = att.type?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(att.url || att.name);
                              const fullFileUrl = resolveMediaUrl(att.url);

                              if (isImg) {
                                return (
                                  <a
                                    key={idx}
                                    href={fullFileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="vendor-msg-attachment-img-link"
                                  >
                                    <img
                                      src={fullFileUrl}
                                      alt={att.name}
                                      className="vendor-msg-attachment-img"
                                      loading="lazy"
                                    />
                                  </a>
                                );
                              }

                              return (
                                <a
                                  key={idx}
                                  href={fullFileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={att.name}
                                  className="vendor-msg-attachment-doc-card"
                                >
                                  <div className="vendor-msg-doc-icon">
                                    <FileText size={18} />
                                  </div>
                                  <div className="vendor-msg-doc-info">
                                    <span className="vendor-msg-doc-name">{att.name}</span>
                                    {att.size && (
                                      <span className="vendor-msg-doc-size">{formatFileSize(att.size)}</span>
                                    )}
                                  </div>
                                  <Download size={14} className="vendor-msg-doc-download-icon" />
                                </a>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="vendor-msg-meta">
                      <span>
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isVendor && (
                        <span title={msg.isRead ? 'Müştəri oxudu' : 'Göndərildi'}>
                          <CheckCheck
                            size={14}
                            color={msg.isRead ? '#38bdf8' : '#94a3b8'}
                          />
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {customerTyping && (
              <div className="vendor-msg-wrap incoming">
                <div className="vendor-msg-bubble vendor-typing-bubble">
                  <span className="vendor-typing-dot" />
                  <span className="vendor-typing-dot" />
                  <span className="vendor-typing-dot" />
                </div>
                <div className="vendor-msg-meta">
                  <span>Müştəri yazır...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Composer or Blocked Notice */}
          {selectedConv.status === 'BLOCKED' ? (
            <div className="vendor-chat-blocked-composer">
              <Lock size={16} />
              <span>
                Bu söhbət bloklanıb.{selectedConv.blockedReason ? ` Səbəb: ${selectedConv.blockedReason}` : ''} Yeni mesaj göndərilə bilməz.
              </span>
            </div>
          ) : (
          <div className="vendor-chat-composer-wrap">
            {/* Canned Response Bar */}
            {cannedResponses.length > 0 && (
              <div className="vendor-chat-canned-bar">
                <span className="vendor-canned-label">
                  <Zap size={13} />
                  <span>Şablonlar:</span>
                </span>
                {cannedResponses.slice(0, 8).map(canned => (
                  <div key={canned.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                    <button
                      type="button"
                      className="vendor-canned-pill"
                      onClick={() => handleApplyCanned(canned)}
                      title={canned.content}
                    >
                      {canned.shortcut} ({canned.title})
                    </button>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteCanned(canned.id, e)}
                      title="Şablonu sil"
                      style={{
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: '2px 4px',
                        color: '#94a3b8',
                        display: 'flex',
                        alignItems: 'center',
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Pending Files Bar */}
            {pendingFiles.length > 0 && (
              <div className="vendor-chat-pending-files-bar">
                {pendingFiles.map((item, idx) => (
                  <div key={idx} className="vendor-chat-pending-chip">
                    {item.preview ? (
                      <img src={item.preview} alt="preview" className="vendor-chat-pending-thumb" />
                    ) : (
                      <FileText size={14} color="#2563eb" />
                    )}
                    <span className="vendor-chat-pending-name">{item.file.name}</span>
                    <button
                      type="button"
                      className="vendor-chat-pending-remove"
                      onClick={() => handleRemovePendingFile(idx)}
                      title="Ləğv et"
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
              multiple
              accept=".pdf,.doc,.docx,.xls,.xlsx,.txt"
            />
            <input
              ref={imageInputRef}
              type="file"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
              multiple
              accept="image/*"
            />

            <div className="vendor-chat-input-row">
              <div className="vendor-chat-attach-group">
                <button
                  type="button"
                  className="vendor-chat-tool-btn"
                  onClick={() => imageInputRef.current?.click()}
                  title="Şəkil əlavə et (JPG, PNG)"
                  disabled={sending || uploadingFile}
                >
                  <ImageIcon size={18} />
                </button>
                <button
                  type="button"
                  className="vendor-chat-tool-btn"
                  onClick={() => fileInputRef.current?.click()}
                  title="Sənəd və ya PDF vauçer əlavə et"
                  disabled={sending || uploadingFile}
                >
                  <Paperclip size={18} />
                </button>
              </div>

              <textarea
                className="vendor-chat-textarea"
                placeholder="Cavabınızı yazın... (Enter ilə göndər)"
                value={inputText}
                onChange={e => {
                  setInputText(e.target.value);
                  if (selectedConv) {
                    vendorSocketService.sendTyping(selectedConv.id, 'Vendor', true);
                  }
                }}
                onKeyDown={handleKeyDown}
                rows={1}
              />
              <button
                type="button"
                className="vendor-chat-send-btn"
                onClick={() => handleSendMessage()}
                disabled={(!inputText.trim() && pendingFiles.length === 0) || sending || uploadingFile}
              >
                {sending || uploadingFile ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <>
                    <Send size={16} />
                    <span>Göndər</span>
                  </>
                )}
              </button>
            </div>
          </div>
          )}
        </div>

        {/* Right Column: Short Customer Card (Ad, Sifarişlər, Səfər tarixi) */}
        {showCrmSidebar && (
          <div className="vendor-chat-crm-sidebar">
            <div className="vendor-crm-header">
              <div className="vendor-crm-header-title">
                <UserCheck size={18} color="#2563eb" />
                <span>Qısa Müştəri Kartı</span>
              </div>
              <button
                type="button"
                className="vendor-crm-close-btn"
                onClick={() => setShowCrmSidebar(false)}
                title="Paneli Gizlət"
              >
                <X size={16} />
              </button>
            </div>

            {loadingCrm ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
                <Loader2 size={28} className="animate-spin" color="#2563eb" />
              </div>
            ) : (
              <div className="vendor-crm-body">
                {/* Customer Identity + Gated Phone/Email */}
                <div className="vendor-crm-profile-card">
                  <div className="vendor-crm-avatar-wrap">
                    <div className="vendor-crm-avatar">
                      {crmProfile?.user?.name ? crmProfile.user.name.charAt(0).toUpperCase() : 'M'}
                    </div>
                    <div>
                      <div className="vendor-crm-name">
                        {crmProfile?.user?.name || selectedConv.user?.name || 'Müştəri'}
                      </div>
                      <div className="vendor-crm-role-badge">
                        <ShieldCheck size={12} />
                        <span>
                          {crmProfile?.contactUnlocked ? 'Sifariş Təsdiqlənib' : 'Məxfilik Qorunur'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {crmProfile?.contactUnlocked ? (
                    <>
                      <div className="vendor-crm-contact-list">
                        {crmProfile.user?.email && (
                          <div className="vendor-crm-contact-item">
                            <Mail size={14} color="#64748b" />
                            <span className="vendor-crm-contact-text">{crmProfile.user.email}</span>
                          </div>
                        )}
                        {crmProfile.user?.phoneNumber && (
                          <div className="vendor-crm-contact-item">
                            <Phone size={14} color="#64748b" />
                            <span className="vendor-crm-contact-text">{crmProfile.user.phoneNumber}</span>
                          </div>
                        )}
                      </div>

                      {crmProfile.user?.phoneNumber && (
                        <div className="vendor-crm-actions-row">
                          <a
                            href={`https://wa.me/${crmProfile.user.phoneNumber.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="vendor-crm-direct-btn wa"
                          >
                            <MessageCircle size={15} />
                            <span>WhatsApp</span>
                          </a>
                          <a
                            href={`tel:${crmProfile.user.phoneNumber}`}
                            className="vendor-crm-direct-btn call"
                          >
                            <Phone size={15} />
                            <span>Zəng Et</span>
                          </a>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="vendor-crm-locked-note">
                      <Lock size={14} />
                      <span>Telefon və e-poçt müştərinin sifarişi təsdiqlənəndən sonra açılır.</span>
                    </div>
                  )}
                </div>

                {/* Söhbət Statusu: Yalnız Aktiv / Bloklanıb */}
                <div className="vendor-crm-section">
                  <div className="vendor-crm-section-title">
                    <Tag size={15} />
                    <span>Söhbət Vəziyyəti</span>
                  </div>

                  <div className="vendor-crm-status-control">
                    {selectedConv.status === 'BLOCKED' ? (
                      <button
                        type="button"
                        className="vendor-crm-status-action-btn resolve"
                        onClick={() => handleUpdateStatus('ACTIVE')}
                        disabled={statusUpdating || selectedConv.blockedByRole === 'ADMIN'}
                        title={
                          selectedConv.blockedByRole === 'ADMIN'
                            ? 'Admin tərəfindən bloklanıb — yalnız Admin aktiv edə bilər'
                            : 'Söhbəti aktiv et'
                        }
                      >
                        <CheckCircle2 size={14} />
                        <span>
                          {selectedConv.blockedByRole === 'ADMIN'
                            ? 'Admin Bloklayıb'
                            : statusUpdating
                            ? 'Yenilənir...'
                            : 'Aktiv Et'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="vendor-crm-status-action-btn archive"
                        onClick={() => handleUpdateStatus('BLOCKED')}
                        disabled={statusUpdating}
                      >
                        <Lock size={14} />
                        <span>{statusUpdating ? 'Bloklanır...' : 'Söhbəti Blokla'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Commercial Offer Trigger */}
                {selectedConv.status !== 'BLOCKED' && (
                  <div className="vendor-crm-section">
                    <button
                      type="button"
                      className="vendor-crm-offer-banner-btn"
                      onClick={handleOpenOfferModal}
                    >
                      <div className="vendor-crm-offer-icon-box">
                        <Sparkles size={18} />
                      </div>
                      <div style={{ textAlign: 'left', minWidth: 0 }}>
                        <div className="vendor-crm-offer-btn-title">Promokod / Endirim Göndər</div>
                        <div className="vendor-crm-offer-btn-sub">Fərdi təklif hazırla</div>
                      </div>
                    </button>
                  </div>
                )}

                {/* Customer Bookings & Departure Dates */}
                <div className="vendor-crm-section">
                  <div className="vendor-crm-section-title">
                    <ShoppingBag size={15} />
                    <span>Sifarişlər və Səfər Tarixi ({crmProfile?.recentBookings?.length || 0})</span>
                  </div>

                  {!crmProfile?.recentBookings || crmProfile.recentBookings.length === 0 ? (
                    <div className="vendor-crm-empty-bookings">
                      <span>Bu müştərinin şirkətinizdə hələ sifarişi yoxdur.</span>
                    </div>
                  ) : (
                    <div className="vendor-crm-bookings-list">
                      {crmProfile.recentBookings.map(b => (
                        <div key={b.id} className="vendor-crm-booking-item">
                          <div className="vendor-crm-booking-header">
                            <span className="vendor-crm-booking-tour">
                              {b.title} (#{b.bookingNumber || b.id})
                            </span>
                            <span className="vendor-crm-booking-price">{b.totalAmount} ₼</span>
                          </div>

                          <div className="vendor-crm-booking-meta">
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                              <Calendar size={12} />
                              {b.tripDate
                                ? `Səfər: ${new Date(b.tripDate).toLocaleDateString('az-AZ')}`
                                : 'Səfər tarixi təyin edilməyib'}
                            </span>
                            <span>• {b.seats} nəfər</span>
                          </div>

                          <div className="vendor-crm-booking-tags">
                            <span className={`vendor-crm-tag status-${b.status?.toLowerCase()}`}>
                              {b.status === 'CONFIRMED' || b.status === 'PAID_CONFIRMED'
                                ? 'Təsdiqləndi'
                                : b.status === 'COMPLETED'
                                ? 'Tamamlandı'
                                : b.status === 'CANCELLED'
                                ? 'Ləğv'
                                : 'Gözləmədə'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </>
    ) : (
        <div className="vendor-chat-empty-view">
          <MessageSquare size={48} />
          <h3>Söhbət seçilməyib</h3>
          <p>Müştəri ilə yazışmaya başlamaq üçün sol siyahıdan bir dialoq seçin.</p>
        </div>
      )}

      {/* Add Canned Response Modal */}
      {showAddCannedModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: 16,
              padding: 24,
              width: 480,
              maxWidth: '90vw',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: '1.1rem', color: '#0f172a' }}>Yeni Şablon Tez Cavab</h3>
              <button
                type="button"
                onClick={() => setShowAddCannedModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCanned}>
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                  Şablon Başlığı
                </label>
                <input
                  type="text"
                  required
                  placeholder="Məsələn: Toplanış Məlumatı"
                  value={newCannedTitle}
                  onChange={e => setNewCannedTitle(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                  Qısa Qovluq (Shortcut)
                </label>
                <input
                  type="text"
                  placeholder="/toplanis"
                  value={newCannedShortcut}
                  onChange={e => setNewCannedShortcut(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: 4 }}>
                  Avtomatik Cavab Mətni
                </label>
                <textarea
                  required
                  rows={4}
                  placeholder="Salam! Tur üçün toplanış saat 06:30-da Gənclik m/s qarşısında olacaq..."
                  value={newCannedContent}
                  onChange={e => setNewCannedContent(e.target.value)}
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: '0.9rem', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setShowAddCannedModal(false)}
                  style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #cbd5e1', background: '#ffffff', cursor: 'pointer' }}
                >
                  Ləğv et
                </button>
                <button
                  type="submit"
                  disabled={savingCanned}
                  style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 600, cursor: 'pointer' }}
                >
                  {savingCanned ? 'Yadda saxlanılır...' : 'Yadda Saxla'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Special Offer Modal (Stage 4) */}
      {showOfferModal && (
        <div className="vendor-offer-modal-overlay">
          <div className="vendor-offer-modal-card">
            <div className="vendor-offer-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="vendor-offer-modal-icon-badge">
                  <Sparkles size={20} color="#7c3aed" />
                </div>
                <div>
                  <h3 className="vendor-offer-modal-title">Xüsusi Təklif & Fərdi Endirim</h3>
                  <p className="vendor-offer-modal-sub">Müştəri üçün fərdi təklif və promokod formalaşdıraraq çata göndərin</p>
                </div>
              </div>
              <button
                type="button"
                className="vendor-offer-modal-close"
                onClick={() => setShowOfferModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSendSpecialOffer} className="vendor-offer-form">
              <div className="vendor-offer-form-field">
                <label className="vendor-offer-label">Təklif Olunan Tur / Xidmət Adı</label>
                <input
                  type="text"
                  required
                  placeholder="Məsələn: Qəbələ Tufandağ Turu və ya Fərdi Transfer"
                  value={offerTourName}
                  onChange={e => setOfferTourName(e.target.value)}
                  className="vendor-offer-input"
                />
              </div>

              <div className="vendor-offer-form-field">
                <label className="vendor-offer-label">Endirim Faizi</label>
                <div className="vendor-offer-pills">
                  {['5', '10', '15', '20', '25', '30'].map(pct => (
                    <button
                      key={pct}
                      type="button"
                      className={`vendor-offer-pill ${offerDiscountPercent === pct ? 'active' : ''}`}
                      onClick={() => setOfferDiscountPercent(pct)}
                    >
                      {pct}%
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min="1"
                  max="90"
                  value={offerDiscountPercent}
                  onChange={e => setOfferDiscountPercent(e.target.value)}
                  className="vendor-offer-input"
                  style={{ marginTop: 8 }}
                  placeholder="Fərdi faiz daxil edin"
                />
              </div>

              <div className="vendor-offer-form-field">
                <label className="vendor-offer-label">Promokod / Təklif Kodu</label>
                <input
                  type="text"
                  required
                  placeholder="VIP2026"
                  value={offerPromoCode}
                  onChange={e => setOfferPromoCode(e.target.value.toUpperCase())}
                  className="vendor-offer-input code-input"
                />
              </div>

              <div className="vendor-offer-form-field">
                <label className="vendor-offer-label">Xüsusi Qeyd / Şərtlər</label>
                <textarea
                  rows={3}
                  value={offerNote}
                  onChange={e => setOfferNote(e.target.value)}
                  className="vendor-offer-textarea"
                  placeholder="Məsələn: Təklif növbəti 24 saat ərzində keçərlidir..."
                />
              </div>

              {/* Preview Box */}
              <div className="vendor-offer-preview-box">
                <div className="vendor-offer-preview-title">
                  <Sparkles size={13} color="#7c3aed" />
                  <span>Çatda göndəriləcək mesajın görünüşü:</span>
                </div>
                <div className="vendor-offer-preview-text">
                  <div><strong>XÜSUSİ TƏKLİF & ENDİRİM:</strong></div>
                  <div><strong>Xidmət:</strong> {offerTourName || 'Seçilmiş Xidmət'}</div>
                  <div><strong>Endirim:</strong> -{offerDiscountPercent}%</div>
                  <div><strong>Promokod:</strong> <span className="vendor-offer-code-badge">{offerPromoCode || 'VIP'}</span></div>
                  <div><strong>Qeyd:</strong> {offerNote}</div>
                </div>
              </div>

              <div className="vendor-offer-modal-actions">
                <button
                  type="button"
                  className="vendor-offer-btn-cancel"
                  onClick={() => setShowOfferModal(false)}
                >
                  Ləğv et
                </button>
                <button
                  type="submit"
                  disabled={sendingOffer}
                  className="vendor-offer-btn-submit"
                >
                  {sendingOffer ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Göndərilir...</span>
                    </>
                  ) : (
                    <>
                      <Send size={16} />
                      <span>Təklifi Çata Göndər</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Redirect to Support Modal ("Dəstəyə yönləndir") */}
      {showRedirectModal && selectedConv && (
        <div className="vendor-offer-modal-overlay" onClick={() => !sendingRedirect && setShowRedirectModal(false)}>
          <div className="vendor-offer-modal-card" onClick={e => e.stopPropagation()}>
            <div className="vendor-offer-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="vendor-offer-modal-icon-badge" style={{ background: '#fef3c7' }}>
                  <LifeBuoy size={20} color="#b45309" />
                </div>
                <div>
                  <h3 className="vendor-offer-modal-title">Müştərini Dəstəyə Yönləndir</h3>
                  <p className="vendor-offer-modal-sub">
                    Şikayət, ləğv və ya geri ödəniş üçün müştəriyə rəsmi Dəstək bileti keçidi göndərin
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="vendor-offer-modal-close"
                onClick={() => setShowRedirectModal(false)}
                disabled={sendingRedirect}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleConfirmRedirectSupport} className="vendor-offer-form">
              <div className="vendor-offer-form-field">
                <label className="vendor-offer-label">Şöbə</label>
                <select
                  className="vendor-offer-input"
                  value={redirectDept}
                  onChange={e => setRedirectDept(e.target.value)}
                >
                  <option value="CANCELLATION_REFUND">Ləğv və Geri Ödəniş</option>
                  <option value="PAYMENT_CARD">Ödəniş və Kart</option>
                  <option value="ORDER_TOUR">Sifariş və Tur</option>
                  <option value="OTHER">Digər</option>
                </select>
              </div>

              {crmProfile?.recentBookings && crmProfile.recentBookings.length > 0 && (
                <div className="vendor-offer-form-field">
                  <label className="vendor-offer-label">Əlaqəli Sifariş (İxtiyari)</label>
                  <select
                    className="vendor-offer-input"
                    value={redirectBookingId}
                    onChange={e => setRedirectBookingId(e.target.value)}
                  >
                    <option value="">-- Avto / Seçilməyib --</option>
                    {crmProfile.recentBookings.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.bookingNumber || b.id} — {b.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="vendor-offer-form-field">
                <label className="vendor-offer-label">Qeyd / İzah (İxtiyari)</label>
                <textarea
                  rows={3}
                  className="vendor-offer-textarea"
                  placeholder="Məsələn: Geri ödəniş sorğunuzu Support komandamız araşdıracaq..."
                  value={redirectReason}
                  onChange={e => setRedirectReason(e.target.value)}
                />
              </div>

              <div className="vendor-offer-modal-actions">
                <button
                  type="button"
                  className="vendor-offer-btn-cancel"
                  onClick={() => setShowRedirectModal(false)}
                  disabled={sendingRedirect}
                >
                  Ləğv et
                </button>
                <button
                  type="submit"
                  className="vendor-offer-btn-submit"
                  style={{ background: '#b45309' }}
                  disabled={sendingRedirect}
                >
                  {sendingRedirect ? 'Göndərilir...' : 'Bilet Keçidini Göndər'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Conversation Confirmation Modal */}
      {showDeleteModal && selectedConv && (
        <div
          className="vendor-offer-modal-overlay"
          onClick={() => !deletingConv && setShowDeleteModal(false)}
        >
          <div
            className="vendor-offer-modal-card vendor-delete-modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="vendor-offer-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="vendor-delete-modal-icon-badge">
                  <Trash2 size={20} color="#dc2626" />
                </div>
                <div>
                  <h3 className="vendor-offer-modal-title">Söhbəti silmək istəyirsiniz?</h3>
                  <p className="vendor-offer-modal-sub">
                    {selectedConv.user?.name || 'Müştəri'} ilə olan söhbət siyahınızdan silinəcək.
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="vendor-offer-modal-close"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingConv}
              >
                <X size={20} />
              </button>
            </div>

            <div className="vendor-delete-modal-actions">
              <button
                type="button"
                className="vendor-offer-btn-cancel"
                onClick={() => setShowDeleteModal(false)}
                disabled={deletingConv}
              >
                Ləğv et
              </button>
              <button
                type="button"
                className="vendor-delete-modal-confirm-btn"
                onClick={handleDeleteConversation}
                disabled={deletingConv}
              >
                {deletingConv ? (
                  <>
                    <Loader2 size={15} className="animate-spin" />
                    <span>Silinir...</span>
                  </>
                ) : (
                  <>
                    <Trash2 size={15} />
                    <span>Bəli, Sil</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
