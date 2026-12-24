import { ChatMessage, Conversation, PinnedContextMeta } from '@toursales/types';

export interface ChatAttachment {
  url: string;
  name: string;
  size?: number;
  type?: string;
}

export const WEB_CHAT_QUICK_QUESTIONS: readonly string[] = [
  'Otel və qidalanma qiymətə daxildir?',
  'Görüş yeri və saatı haradadır?',
  'Turda boş yerlər və qrup sayı necədir?',
];

export const parseAttachments = (raw: unknown): ChatAttachment[] => {
  if (!raw) return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return Array.isArray(parsed) ? parsed.filter((a) => a && a.url) : [];
  } catch {
    return [];
  }
};

export const isImageAttachment = (att: ChatAttachment): boolean =>
  Boolean(att.type?.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif)$/i.test(att.url || att.name));

export const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const parsePinnedMeta = (raw: unknown): PinnedContextMeta | null => {
  if (!raw) return null;
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : (raw as PinnedContextMeta);
  } catch {
    return null;
  }
};

export const parseMessageMeta = (msg: ChatMessage): Record<string, any> | null => {
  if (!msg.metaJson) return null;
  try {
    return typeof msg.metaJson === 'string' ? JSON.parse(msg.metaJson) : (msg.metaJson as Record<string, any>);
  } catch {
    return null;
  }
};

export const formatInboxDateTime = (dateStr?: string | null): string => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString('az-AZ', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('az-AZ', { day: '2-digit', month: 'short' });
};

export const formatPreviewText = (conv: Conversation): string => {
  const raw = conv.lastMessageText || conv.lastMessage || 'Yeni yazışma';
  if (raw.includes('XÜSUSİ TƏKLİF')) {
    const m = raw.match(/Endirim:\s*([^\n]+)/i);
    return m ? `Promokod Təklifi (${m[1].trim()})` : 'Promokod Təklifi';
  }
  return raw;
};

export const buildSupportTicketUrl = (conv?: Conversation | null, bookingIdOverride?: string | null): string => {
  const params = new URLSearchParams();
  if (conv?.id) params.set('conversationId', conv.id);
  if (conv?.companyId) params.set('companyId', conv.companyId);
  const bookingId = bookingIdOverride || conv?.contextBookingId || '';
  if (bookingId) params.set('bookingId', bookingId);
  if (conv?.contextTourId) params.set('tourId', conv.contextTourId);
  params.set('department', 'ORDER_TOUR');
  return `/account/tickets/new?${params.toString()}`;
};
