import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Conversation, SupportTicket } from '@toursales/types';
import { vendorSupportApi } from '../../modules/support-chat/api/vendorSupportApi';
import { isAccountantFinanceDepartment } from '../../modules/support-chat/utils/vendorTicketLabels';
import { vendorSocketService } from '../services/vendorSocketService';
import { useVendorAuth } from './VendorAuthContext';

interface VendorNotificationContextType {
  unreadChatCount: number;
  unreadTicketsCount: number;
  openTicketsCount: number;
  totalNotificationsCount: number;
  recentUnreadConversations: Conversation[];
  openTickets: SupportTicket[];
  isLoading: boolean;
  refreshNotifications: () => Promise<void>;
  markConversationRead: (conversationId: string) => void;
}

const VendorNotificationContext = createContext<VendorNotificationContextType | undefined>(undefined);

const isTicketOpen = (status?: string | null): boolean => {
  const normalized = String(status || '').toUpperCase();
  return normalized !== 'RESOLVED' && normalized !== 'CLOSED';
};

export const VendorNotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token, activeAgencyRole } = useVendorAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  const conversationsRef = useRef<Conversation[]>([]);
  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const canAccessChat = activeAgencyRole === 'OWNER' || activeAgencyRole === 'MANAGER';
  const canAccessTickets =
    activeAgencyRole === 'OWNER' ||
    activeAgencyRole === 'MANAGER' ||
    activeAgencyRole === 'ACCOUNTANT';
  const isAccountant = activeAgencyRole === 'ACCOUNTANT';

  const isTicketVisibleToRole = useCallback(
    (t?: SupportTicket | null): boolean => {
      if (!t || !canAccessTickets) return false;
      if (t.requesterType && t.requesterType !== 'AGENCY') return false;
      if (isAccountant && !isAccountantFinanceDepartment(t.department || t.category)) return false;
      return true;
    },
    [canAccessTickets, isAccountant]
  );

  const refreshNotifications = useCallback(async () => {
    if (!token || !user?.id || (!canAccessChat && !canAccessTickets)) {
      setConversations([]);
      setTickets([]);
      return;
    }

    setIsLoading(true);
    try {
      const [convsRes, ticketsRes] = await Promise.allSettled([
        canAccessChat ? vendorSupportApi.getConversations() : Promise.resolve([]),
        canAccessTickets ? vendorSupportApi.getTickets() : Promise.resolve({ tickets: [] }),
      ]);

      if (convsRes.status === 'fulfilled') {
        setConversations(Array.isArray(convsRes.value) ? convsRes.value : []);
      }
      if (ticketsRes.status === 'fulfilled') {
        const list = Array.isArray(ticketsRes.value?.tickets) ? ticketsRes.value.tickets : [];
        setTickets(list.filter((t) => isTicketVisibleToRole(t)));
      }
    } catch {
      // silent
    } finally {
      setIsLoading(false);
    }
  }, [token, user?.id, canAccessChat, canAccessTickets, isTicketVisibleToRole]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!token || !user?.id || (!canAccessChat && !canAccessTickets)) return;

    const unsubNewMessage = canAccessChat
      ? vendorSocketService.onNewMessage((newMsg) => {
          const exists = conversationsRef.current.some((c) => c.id === newMsg.conversationId);
          if (!exists) {
            refreshNotifications();
            return;
          }

          const lastText = newMsg.content || '[Fayl]';
          setConversations((prev) =>
            prev
              .map((c) =>
                c.id === newMsg.conversationId
                  ? {
                      ...c,
                      unreadCountVendor:
                        newMsg.senderRole === 'USER'
                          ? (c.unreadCountVendor || 0) + 1
                          : c.unreadCountVendor || 0,
                      lastMessageText: lastText,
                      lastMessage: lastText,
                      lastMessageAt: newMsg.createdAt || new Date().toISOString(),
                    }
                  : c
              )
              .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
          );
        })
      : () => {};

    const unsubConvUpdated = canAccessChat
      ? vendorSocketService.onConversationUpdated(
          ({ conversationId, lastMessageText, lastMessageAt }) => {
            const exists = conversationsRef.current.some((c) => c.id === conversationId);
            if (!exists) {
              refreshNotifications();
              return;
            }

            setConversations((prev) =>
              prev
                .map((c) =>
                  c.id === conversationId
                    ? {
                        ...c,
                        lastMessageText,
                        lastMessage: lastMessageText,
                        lastMessageAt,
                      }
                    : c
                )
                .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
            );
          }
        )
      : () => {};

    const unsubChatRead = canAccessChat
      ? vendorSocketService.onChatRead(({ conversationId, readerRole }) => {
          if (readerRole === 'VENDOR') {
            setConversations((prev) =>
              prev.map((c) => (c.id === conversationId ? { ...c, unreadCountVendor: 0 } : c))
            );
          }
        })
      : () => {};

    const unsubTicketReply = canAccessTickets
      ? vendorSocketService.onTicketReply(({ ticketId, ticket }) => {
          if (ticket && !isTicketVisibleToRole(ticket)) return;
          if (ticket) {
            setTickets((prev) => {
              const exists = prev.some((t) => t.id === ticketId);
              if (exists) {
                return prev.map((t) => (t.id === ticketId ? { ...t, ...ticket } : t));
              }
              return [ticket, ...prev];
            });
          } else {
            refreshNotifications();
          }
        })
      : () => {};

    const unsubTicketCreated = canAccessTickets
      ? vendorSocketService.onTicketCreated((ticket) => {
          if (!isTicketVisibleToRole(ticket)) return;
          setTickets((prev) => {
            if (prev.some((t) => t.id === ticket.id)) return prev;
            return [ticket, ...prev];
          });
        })
      : () => {};

    const unsubTicketStatus = canAccessTickets
      ? vendorSocketService.onTicketStatusChange(({ ticketId, ticket }) => {
          if (ticket && !isTicketVisibleToRole(ticket)) return;
          if (ticket) {
            setTickets((prev) =>
              prev.map((t) => (t.id === ticketId ? { ...t, ...ticket } : t))
            );
          } else {
            refreshNotifications();
          }
        })
      : () => {};

    return () => {
      unsubNewMessage();
      unsubConvUpdated();
      unsubChatRead();
      unsubTicketReply();
      unsubTicketCreated();
      unsubTicketStatus();
    };
  }, [token, user?.id, canAccessChat, canAccessTickets, refreshNotifications, isTicketVisibleToRole]);

  const unreadChatCount = useMemo(
    () => (canAccessChat ? conversations.reduce((sum, c) => sum + (c.unreadCountVendor || 0), 0) : 0),
    [conversations, canAccessChat]
  );

  const recentUnreadConversations = useMemo(
    () =>
      canAccessChat
        ? conversations
            .filter((c) => (c.unreadCountVendor || 0) > 0)
            .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime())
            .slice(0, 6)
        : [],
    [conversations, canAccessChat]
  );

  const openTickets = useMemo(
    () =>
      canAccessTickets
        ? tickets
            .filter((t) => isTicketVisibleToRole(t) && isTicketOpen(t.status))
            .sort((a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime())
        : [],
    [tickets, canAccessTickets, isTicketVisibleToRole]
  );

  const unreadTicketsCount = useMemo(
    () =>
      canAccessTickets
        ? tickets.filter((t) => isTicketVisibleToRole(t) && Boolean(t.unreadByRequester || t.hasUnreadReply)).length
        : 0,
    [tickets, canAccessTickets, isTicketVisibleToRole]
  );

  const openTicketsCount = openTickets.length;
  const totalNotificationsCount = unreadChatCount + openTicketsCount;

  const markConversationRead = useCallback((conversationId: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === conversationId ? { ...c, unreadCountVendor: 0 } : c))
    );
  }, []);

  return (
    <VendorNotificationContext.Provider
      value={{
        unreadChatCount,
        unreadTicketsCount,
        openTicketsCount,
        totalNotificationsCount,
        recentUnreadConversations,
        openTickets,
        isLoading,
        refreshNotifications,
        markConversationRead,
      }}
    >
      {children}
    </VendorNotificationContext.Provider>
  );
};

export const useVendorNotifications = (): VendorNotificationContextType => {
  const context = useContext(VendorNotificationContext);
  if (!context) {
    throw new Error('useVendorNotifications must be used within a VendorNotificationProvider');
  }
  return context;
};
