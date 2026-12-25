import { io, Socket } from 'socket.io-client';
import { storage } from '../utils/storage';

export interface SeatLockedEvent {
  tourId: string;
  seatNumbers: number[];
  lockedBy?: string;
  expiresAt?: string;
  isVendorHold?: boolean;
  holdReason?: string;
}

export interface SeatReleasedEvent {
  tourId: string;
  seatNumbers: number[];
}

export interface ChatMessageEvent {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: string;
  content: string;
  attachments?: any;
  createdAt: string;
}

export interface TicketReplyEvent {
  ticketId: string;
  reply: any;
  ticket: any;
}

export interface TenderNewBidEvent {
  requestId: string;
  bid: any;
}

type RawListener = (...args: any[]) => void;

const resolveSocketUrl = (): string => {
  if (process.env.NEXT_PUBLIC_SOCKET_URL) {
    return process.env.NEXT_PUBLIC_SOCKET_URL;
  }
  if (process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL;
  }
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/api\/v1\/?$/, '');
  }
  if (process.env.NODE_ENV !== 'production') {
    return 'http://localhost:5000';
  }
  return typeof window !== 'undefined' ? window.location.origin : '';
};

class WebSocketService {
  private socket: Socket | null = null;
  private joinedChatRooms: Set<string> = new Set();
  private joinedTourRooms: Set<string> = new Set();
  private joinedTenderRooms: Set<string> = new Set();
  private joinedTicketRooms: Set<string> = new Set();
  private pendingListeners: Map<string, Set<RawListener>> = new Map();
  private currentUserId: string | null = null;
  private lastToken: string | null = null;

  public getCurrentUserId(): string {
    return this.currentUserId || storage.getUser()?.id || storage.getGuestId();
  }

  private bindAllListeners(targetSocket: Socket) {
    this.pendingListeners.forEach((callbacks, event) => {
      callbacks.forEach((cb) => {
        targetSocket.off(event, cb);
        targetSocket.on(event, cb);
      });
    });
  }

  private rejoinAllRooms(targetSocket: Socket) {
    if (this.currentUserId) {
      targetSocket.emit('register', this.currentUserId);
    }
    this.joinedChatRooms.forEach((conversationId) => {
      targetSocket.emit('chat:join', conversationId);
    });
    this.joinedTourRooms.forEach((tourId) => {
      targetSocket.emit('join-tour', tourId);
    });
    this.joinedTenderRooms.forEach((requestId) => {
      targetSocket.emit('tender:join', requestId);
    });
    this.joinedTicketRooms.forEach((ticketId) => {
      targetSocket.emit('ticket:join', ticketId);
    });
  }

  public connect(userId?: string) {
    const effectiveUserId = userId || storage.getUser()?.id || storage.getGuestId();
    this.currentUserId = effectiveUserId || null;
    const currentToken = storage.getToken() || null;

    if (this.socket) {
      if (currentToken !== this.lastToken) {
        this.lastToken = currentToken;
        this.socket.disconnect().connect();
        return;
      }
      if (this.socket.connected) {
        if (this.currentUserId) {
          this.socket.emit('register', this.currentUserId);
        }
      } else {
        this.socket.connect();
      }
      return;
    }

    this.lastToken = currentToken;
    const socketUrl = resolveSocketUrl();
    const socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1000,
      auth: (cb) => cb({ token: storage.getToken() || '' }),
    });

    this.socket = socket;

    socket.on('connect', () => {
      this.rejoinAllRooms(socket);
    });

    this.bindAllListeners(socket);
  }

  public disconnect() {
    this.currentUserId = null;
    this.lastToken = null;

    if (this.socket) {
      this.joinedChatRooms.forEach((conversationId) => {
        this.socket?.emit('chat:leave', conversationId);
      });
      this.joinedTourRooms.forEach((tourId) => {
        this.socket?.emit('leave-tour', tourId);
      });
      this.joinedTenderRooms.forEach((requestId) => {
        this.socket?.emit('tender:leave', requestId);
      });
      this.joinedTicketRooms.forEach((ticketId) => {
        this.socket?.emit('ticket:leave', ticketId);
      });

      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }

    this.joinedChatRooms.clear();
    this.joinedTourRooms.clear();
    this.joinedTenderRooms.clear();
    this.joinedTicketRooms.clear();
  }

  public isConnected(): boolean {
    return Boolean(this.socket?.connected);
  }

  // --- Generic Event Registration (Safe Before Connect) ---
  public on(event: string, callback: RawListener): () => void {
    if (!this.pendingListeners.has(event)) {
      this.pendingListeners.set(event, new Set());
    }
    this.pendingListeners.get(event)!.add(callback);

    if (this.socket) {
      this.socket.on(event, callback);
    }

    return () => {
      const set = this.pendingListeners.get(event);
      if (set) {
        set.delete(callback);
        if (set.size === 0) {
          this.pendingListeners.delete(event);
        }
      }
      this.socket?.off(event, callback);
    };
  }

  public emit(event: string, ...args: any[]) {
    if (this.socket?.connected) {
      this.socket.emit(event, ...args);
    }
  }

  // --- Tour Seats Real-Time ---
  public joinTour(tourId: string) {
    if (!tourId) return;
    this.joinedTourRooms.add(tourId);
    if (this.socket?.connected) {
      this.socket.emit('join-tour', tourId);
    }
  }

  public leaveTour(tourId: string) {
    if (!tourId) return;
    this.joinedTourRooms.delete(tourId);
    if (this.socket?.connected) {
      this.socket.emit('leave-tour', tourId);
    }
  }

  public onSeatsLocked(callback: (data: SeatLockedEvent) => void) {
    return this.on('seats:locked', callback);
  }

  public onSeatsReleased(callback: (data: SeatReleasedEvent) => void) {
    return this.on('seats:released', callback);
  }

  // --- Live Chat Real-Time ---
  public joinChat(conversationId: string) {
    if (!conversationId) return;
    this.joinedChatRooms.add(conversationId);
    if (this.socket?.connected) {
      this.socket.emit('chat:join', conversationId);
    }
  }

  public leaveChat(conversationId: string) {
    if (!conversationId) return;
    this.joinedChatRooms.delete(conversationId);
    if (this.socket?.connected) {
      this.socket.emit('chat:leave', conversationId);
    }
  }

  public sendTyping(conversationId: string, senderName: string, isTyping: boolean) {
    if (this.socket?.connected) {
      this.socket.emit('chat:typing', {
        conversationId,
        senderName,
        senderRole: 'USER',
        isTyping,
      });
    }
  }

  public onNewMessage(callback: (msg: ChatMessageEvent) => void) {
    return this.on('chat:new_message', callback);
  }

  public onTyping(
    callback: (data: {
      conversationId: string;
      senderName: string;
      senderRole: string;
      isTyping: boolean;
    }) => void
  ) {
    return this.on('chat:typing', callback);
  }

  public onChatRead(callback: (data: { conversationId: string; readerRole: string }) => void) {
    return this.on('chat:read', callback);
  }

  public onConversationUpdated(
    callback: (data: {
      conversationId: string;
      lastMessageText?: string;
      lastMessageAt?: string;
      unreadCountUser?: number;
      unreadCountVendor?: number;
    }) => void
  ) {
    return this.on('chat:conversation_updated', callback);
  }

  // --- Support Tickets Real-Time ---
  public joinTicket(ticketId: string) {
    if (!ticketId) return;
    this.joinedTicketRooms.add(ticketId);
    if (this.socket?.connected) {
      this.socket.emit('ticket:join', ticketId);
    }
  }

  public leaveTicket(ticketId: string) {
    if (!ticketId) return;
    this.joinedTicketRooms.delete(ticketId);
    if (this.socket?.connected) {
      this.socket.emit('ticket:leave', ticketId);
    }
  }

  public onTicketReply(callback: (data: TicketReplyEvent) => void) {
    return this.on('ticket:reply', callback);
  }

  public onTicketStatusChange(callback: (data: { ticketId: string; ticket: any }) => void) {
    return this.on('ticket:status_change', callback);
  }

  public onTicketUpdated(callback: (data: any) => void) {
    return this.on('ticket:updated', callback);
  }

  // --- B2B Custom Tour Tender Real-Time ---
  public joinTender(requestId: string) {
    if (!requestId) return;
    this.joinedTenderRooms.add(requestId);
    if (this.socket?.connected) {
      this.socket.emit('tender:join', requestId);
    }
  }

  public leaveTender(requestId: string) {
    if (!requestId) return;
    this.joinedTenderRooms.delete(requestId);
    if (this.socket?.connected) {
      this.socket.emit('tender:leave', requestId);
    }
  }

  public onTenderNewBid(callback: (data: TenderNewBidEvent) => void) {
    return this.on('tender:new_bid', callback);
  }

  public onTenderBidAccepted(callback: (data: any) => void) {
    return this.on('tender:bid_accepted', callback);
  }
}

/**
 * Web Audio API notification chime (D5 -> A5) with clean AudioContext disposal
 */
export const playNotificationSound = () => {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Audio playback blocked by browser policy
  }
};

export const webSocketService = new WebSocketService();
export default webSocketService;
