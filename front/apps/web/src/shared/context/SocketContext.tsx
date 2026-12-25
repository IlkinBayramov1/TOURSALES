'use client';

import React, { createContext, useContext, useEffect, useState, useRef, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import {
  webSocketService,
  playNotificationSound,
  SeatLockedEvent,
} from '../services/webSocketService';

type SocketCallback = (payload: any) => void;

interface SocketContextType {
  isConnected: boolean;
  socketService: typeof webSocketService;
  emitEvent: (event: string, payload?: any) => void;
  subscribe: (event: string, callback: SocketCallback) => () => void;
  joinTour: (tourId: string) => void;
  leaveTour: (tourId: string) => void;
  joinChat: (conversationId: string) => void;
  leaveChat: (conversationId: string) => void;
  joinTicket: (ticketId: string) => void;
  leaveTicket: (ticketId: string) => void;
  joinTender: (requestId: string) => void;
  leaveTender: (requestId: string) => void;
  playChime: () => void;
}

const SocketContext = createContext<SocketContextType>({
  isConnected: false,
  socketService: webSocketService,
  emitEvent: () => {},
  subscribe: () => () => {},
  joinTour: () => {},
  leaveTour: () => {},
  joinChat: () => {},
  leaveChat: () => {},
  joinTicket: () => {},
  leaveTicket: () => {},
  joinTender: () => {},
  leaveTender: () => {},
  playChime: () => {},
});

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, token } = useAuth();
  const { info } = useToast();
  const [isConnected, setIsConnected] = useState<boolean>(() => webSocketService.isConnected());
  const localListenersRef = useRef<Map<string, Set<SocketCallback>>>(new Map());

  // Real WebSocket connection lifecycle & logout reset
  useEffect(() => {
    webSocketService.connect(user?.id);

    const checkConn = () => {
      setIsConnected(webSocketService.isConnected());
    };

    const unsubConnect = webSocketService.on('connect', () => {
      setIsConnected(true);
    });

    const unsubDisconnect = webSocketService.on('disconnect', () => {
      setIsConnected(false);
    });

    const handleAuthLogout = () => {
      webSocketService.disconnect();
      setIsConnected(false);
    };

    window.addEventListener('auth:logout', handleAuthLogout);

    checkConn();
    const interval = setInterval(checkConn, 3000);

    return () => {
      clearInterval(interval);
      unsubConnect();
      unsubDisconnect();
      window.removeEventListener('auth:logout', handleAuthLogout);
    };
  }, [user?.id, token]);

  // Global listener for seat lock toast notifications (no duplicate listener dispatch)
  useEffect(() => {
    const unsubSeatLocked = webSocketService.onSeatsLocked((data: SeatLockedEvent) => {
      const seatNums = (data.seatNumbers || []).map((s) => `#${s}`).join(', ');

      // Forward only to legacy alias subscribers (never re-invoke 'seats:locked' directly)
      const legacyHandlers = localListenersRef.current.get('SEAT_LOCK_BROADCAST');
      if (legacyHandlers) {
        legacyHandlers.forEach((fn) => {
          try {
            fn(data);
          } catch {
            // isolate subscriber error
          }
        });
      }

      if (user?.id && data.lockedBy && data.lockedBy !== user.id) {
        info(`Oturacaq ${seatNums} başqa istifadəçi tərəfindən seçildi.`, 'Canlı Yenilənmə');
      }
    });

    return () => {
      unsubSeatLocked();
    };
  }, [user?.id, info]);

  // Subscribe cleanly: socket events come once from webSocketService.on; local events via emitEvent
  const subscribe = useCallback((event: string, callback: SocketCallback) => {
    const safeCallback: SocketCallback = (payload: any) => {
      try {
        callback(payload);
      } catch {
        // isolate subscriber error
      }
    };

    if (!localListenersRef.current.has(event)) {
      localListenersRef.current.set(event, new Set());
    }
    localListenersRef.current.get(event)!.add(safeCallback);

    const unsubSocket = webSocketService.on(event, safeCallback);

    return () => {
      unsubSocket();
      const handlers = localListenersRef.current.get(event);
      if (handlers) {
        handlers.delete(safeCallback);
        if (handlers.size === 0) {
          localListenersRef.current.delete(event);
        }
      }
    };
  }, []);

  const emitEvent = useCallback(
    (event: string, payload?: any) => {
      webSocketService.emit(event, payload);

      const handlers = localListenersRef.current.get(event);
      if (handlers) {
        handlers.forEach((fn) => {
          fn(payload);
        });
      }

      if (event === 'SEAT_LOCK_BROADCAST') {
        info(
          `Oturacaq #${payload?.seatNumber || ''} başqa istifadəçi tərəfindən seçildi.`,
          'Canlı Yenilənmə'
        );
      }
    },
    [info]
  );

  const joinTour = useCallback((tourId: string) => {
    webSocketService.joinTour(tourId);
  }, []);

  const leaveTour = useCallback((tourId: string) => {
    webSocketService.leaveTour(tourId);
  }, []);

  const joinChat = useCallback((conversationId: string) => {
    webSocketService.joinChat(conversationId);
  }, []);

  const leaveChat = useCallback((conversationId: string) => {
    webSocketService.leaveChat(conversationId);
  }, []);

  const joinTicket = useCallback((ticketId: string) => {
    webSocketService.joinTicket(ticketId);
  }, []);

  const leaveTicket = useCallback((ticketId: string) => {
    webSocketService.leaveTicket(ticketId);
  }, []);

  const joinTender = useCallback((requestId: string) => {
    webSocketService.joinTender(requestId);
  }, []);

  const leaveTender = useCallback((requestId: string) => {
    webSocketService.leaveTender(requestId);
  }, []);

  const playChime = useCallback(() => {
    playNotificationSound();
  }, []);

  return (
    <SocketContext.Provider
      value={{
        isConnected,
        socketService: webSocketService,
        emitEvent,
        subscribe,
        joinTour,
        leaveTour,
        joinChat,
        leaveChat,
        joinTicket,
        leaveTicket,
        joinTender,
        leaveTender,
        playChime,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => useContext(SocketContext);
export default SocketContext;
