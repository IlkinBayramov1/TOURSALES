import { io, Socket } from 'socket.io-client';
import { ChatMessage } from '@toursales/types';
import { vendorStorage } from '../api/vendorAxiosClient';

type EventHandler = (...args: any[]) => void;

const resolveSocketUrl = (): string => {
  if (import.meta.env.VITE_WS_URL) {
    return import.meta.env.VITE_WS_URL;
  }
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL.replace(/\/api\/v1\/?$/, '');
  }
  if (typeof window !== 'undefined') {
    return window.location.origin;
  }
  return '';
};

class VendorSocketService {
  private socket: Socket | null = null;
  private registeredUserId: string | null = null;
  private lastToken: string | null = null;
  private currentChatRoom: string | null = null;
  private joinedTicketRooms: Set<string> = new Set();
  private joinedTourRooms: Set<string> = new Set();
  private listeners: Map<string, Set<EventHandler>> = new Map();

  public connect(userId?: string) {
    if (userId) {
      this.registeredUserId = userId;
    }

    const token = vendorStorage.getToken();

    if (this.socket) {
      if (token && token !== this.lastToken) {
        this.socket.auth = { token };
        this.lastToken = token;
        this.socket.disconnect().connect();
        return;
      }
      if (!this.socket.connected) {
        this.socket.connect();
      } else if (this.registeredUserId) {
        this.socket.emit('register', this.registeredUserId);
      }
      return;
    }

    this.lastToken = token;
    const socketUrl = resolveSocketUrl();

    this.socket = io(socketUrl, {
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      auth: token ? { token } : undefined,
    });

    // Attach all queued listeners
    this.listeners.forEach((handlers, event) => {
      handlers.forEach((handler) => {
        this.socket?.on(event, handler);
      });
    });

    this.socket.on('connect', () => {
      if (this.registeredUserId) {
        this.socket?.emit('register', this.registeredUserId);
      }
      if (this.currentChatRoom) {
        this.socket?.emit('chat:join', this.currentChatRoom);
      }
      this.joinedTicketRooms.forEach((ticketId) => {
        this.socket?.emit('ticket:join', ticketId);
      });
      this.joinedTourRooms.forEach((tourId) => {
        this.socket?.emit('join-tour', tourId);
      });
    });
  }

  public disconnect() {
    if (this.socket) {
      if (this.currentChatRoom) {
        this.socket.emit('chat:leave', this.currentChatRoom);
      }
      this.joinedTicketRooms.forEach((ticketId) => {
        this.socket?.emit('ticket:leave', ticketId);
      });
      this.joinedTourRooms.forEach((tourId) => {
        this.socket?.emit('leave-tour', tourId);
      });
      this.socket.disconnect();
      this.socket = null;
    }
    this.registeredUserId = null;
    this.lastToken = null;
    this.currentChatRoom = null;
    this.joinedTicketRooms.clear();
    this.joinedTourRooms.clear();
  }

  private addListener(event: string, callback: EventHandler): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);

    if (this.socket) {
      this.socket.on(event, callback);
    }

    return () => {
      this.listeners.get(event)?.delete(callback);
      this.socket?.off(event, callback);
    };
  }

  public joinChat(conversationId: string) {
    this.currentChatRoom = conversationId;
    if (this.socket?.connected) {
      this.socket.emit('chat:join', conversationId);
    }
  }

  public leaveChat(conversationId: string) {
    if (this.socket?.connected) {
      this.socket.emit('chat:leave', conversationId);
    }
    if (this.currentChatRoom === conversationId) {
      this.currentChatRoom = null;
    }
  }

  public sendTyping(conversationId: string, senderName: string, isTyping: boolean) {
    if (this.socket?.connected) {
      this.socket.emit('chat:typing', {
        conversationId,
        senderName,
        senderRole: 'VENDOR',
        isTyping,
      });
    }
  }

  public onNewMessage(callback: (msg: ChatMessage) => void) {
    return this.addListener('chat:new_message', callback);
  }

  public onTyping(callback: (data: { conversationId: string; senderName: string; senderRole: string; isTyping: boolean }) => void) {
    return this.addListener('chat:typing', callback);
  }

  public onChatRead(callback: (data: { conversationId: string; readerRole: string }) => void) {
    return this.addListener('chat:read', callback);
  }

  public onConversationUpdated(callback: (data: { conversationId: string; lastMessageText: string; lastMessageAt: string }) => void) {
    return this.addListener('chat:conversation_updated', callback);
  }

  // Ticket Socket Events
  public joinTicket(ticketId: string) {
    this.joinedTicketRooms.add(ticketId);
    if (this.socket?.connected) {
      this.socket.emit('ticket:join', ticketId);
    }
  }

  public leaveTicket(ticketId: string) {
    this.joinedTicketRooms.delete(ticketId);
    if (this.socket?.connected) {
      this.socket.emit('ticket:leave', ticketId);
    }
  }

  public onTicketReply(callback: (data: { ticketId: string; reply: any; ticket: any }) => void) {
    return this.addListener('ticket:reply', callback);
  }

  public onTicketStatusChange(callback: (data: { ticketId: string; ticket: any }) => void) {
    return this.addListener('ticket:status_change', callback);
  }

  public onTicketUpdated(callback: (data: any) => void) {
    return this.addListener('ticket:updated', callback);
  }

  public onTicketCreated(callback: (data: any) => void) {
    return this.addListener('ticket:created', callback);
  }

  // Tour Seat Real-Time Events
  public joinTour(tourId: string) {
    this.joinedTourRooms.add(tourId);
    if (this.socket?.connected) {
      this.socket.emit('join-tour', tourId);
    }
  }

  public leaveTour(tourId: string) {
    this.joinedTourRooms.delete(tourId);
    if (this.socket?.connected) {
      this.socket.emit('leave-tour', tourId);
    }
  }

  public onSeatsLocked(callback: (data: { tourId: string; seatNumbers: number[]; lockedBy?: string; expiresAt?: string }) => void) {
    return this.addListener('seats:locked', callback);
  }

  public onSeatsReleased(callback: (data: { tourId: string; seatNumbers: number[] }) => void) {
    return this.addListener('seats:released', callback);
  }

  // B2B Tender Real-Time Events
  public onTenderNewRequest(callback: (tender: any) => void) {
    return this.addListener('tender:new_request', callback);
  }

  public onTenderBidAccepted(callback: (data: any) => void) {
    return this.addListener('tender:bid_accepted', callback);
  }
}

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
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {
    // Ignore audio permission or context warnings
  }
};

export const vendorSocketService = new VendorSocketService();
export default vendorSocketService;
