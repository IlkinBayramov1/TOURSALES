'use client';

import React, { useState } from 'react';
import { Link } from '@/shared/navigation';
import {
  Check,
  CheckCheck,
  Compass,
  Download,
  ExternalLink,
  FileText,
  LifeBuoy,
  Sparkles,
  Copy,
  Check as CheckIcon,
  AlertCircle,
} from 'lucide-react';
import { ChatMessage } from '@toursales/types';
import { resolveMediaUrl } from '@toursales/ui';
import {
  formatFileSize,
  isImageAttachment,
  parseAttachments,
  parseMessageMeta,
} from '../../utils/chatMessageHelpers';
import '../FloatingChatWidget/FloatingChatWidget.css';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  onNavigate?: () => void;
}

export const ChatMessageBubble: React.FC<ChatMessageBubbleProps> = ({ message, onNavigate }) => {
  const [copiedPromo, setCopiedPromo] = useState<string | null>(null);
  const msgType = String(message.messageType || 'TEXT').toUpperCase();
  const meta = parseMessageMeta(message);
  const msgAttachments = parseAttachments(message.attachments);
  const isMe = message.senderRole === 'USER';

  // 1. Eyni söhbət daxilində kiçik tur / otel / sifariş kartı (CONTEXT_CARD)
  if (msgType === 'CONTEXT_CARD' && meta) {
    const imgSrc = meta.image || meta.imageUrl;
    const targetLink = meta.link || (meta.id && meta.type === 'TOUR' ? `/tours/${meta.id}` : null);
    return (
      <div className="web-chat-inline-context-wrap">
        <div className="web-chat-inline-context-card">
          {imgSrc ? (
            <img
              src={resolveMediaUrl(imgSrc)}
              alt={meta.title || 'Tur'}
              className="web-chat-inline-context-img"
            />
          ) : (
            <div className="web-chat-inline-context-fallback">
              <Compass size={16} />
            </div>
          )}
          <div className="web-chat-inline-context-info">
            <span className="web-chat-inline-context-tag">
              {meta.type === 'BOOKING'
                ? `Sifariş #${meta.bookingNumber || meta.id}`
                : meta.type === 'HOTEL'
                ? 'Otel Sorğusu'
                : 'Tur Sorğusu'}
            </span>
            <strong className="web-chat-inline-context-title">{meta.title || message.content}</strong>
            {meta.price ? <span className="web-chat-inline-context-price">{meta.price} ₼</span> : null}
          </div>
          {targetLink && (
            <Link
              to={targetLink}
              onClick={onNavigate}
              className="web-chat-inline-context-link"
              title="Bax"
            >
              <ExternalLink size={14} />
            </Link>
          )}
        </div>
      </div>
    );
  }

  // 2. Vendor "Dəstəyə yönləndir" və ya 24 saat cavabsız sistem yönləndirməsi
  if (msgType === 'SUPPORT_REDIRECT' || msgType === 'SUPPORT_NUDGE') {
    const ticketUrl = meta?.ticketUrl || '/account/tickets/new';
    const isNudge = msgType === 'SUPPORT_NUDGE';
    return (
      <div className={`web-chat-support-card ${isNudge ? 'nudge' : 'redirect'}`}>
        <div className="web-chat-support-card-head">
          <LifeBuoy size={16} />
          <span>{isNudge ? '24 Saat Cavab Verilmədi' : 'Dəstək Mərkəzinə Yönləndirmə'}</span>
        </div>
        <p className="web-chat-support-card-text">{message.content}</p>
        <Link to={ticketUrl} onClick={onNavigate} className="web-chat-support-card-btn">
          <span>Dəstək Bileti Aç</span>
          <ExternalLink size={13} />
        </Link>
      </div>
    );
  }

  // 3. Sistem xəbərdarlığı (məs. Bloklama statusu)
  if (msgType === 'SYSTEM' || (message.isSystemEvent && message.senderRole === 'SYSTEM')) {
    return (
      <div className="web-chat-system-notice">
        <AlertCircle size={13} />
        <span>{message.content}</span>
      </div>
    );
  }

  // 4. Promokod / Xüsusi Təklif kartı
  const isPromoOffer = msgType === 'PROMO_OFFER' || message.content?.includes('XÜSUSİ TƏKLİF');
  if (isPromoOffer) {
    const serviceMatch = message.content?.match(/(?:Xidmət|Tur):\s*([^\n]+)/i);
    const discountMatch = message.content?.match(/Endirim:\s*([^\n]+)/i);
    const promoMatch = message.content?.match(/Promokod:\s*([^\n]+)/i);
    const noteMatch = message.content?.match(/Qeyd:\s*([^\n─━]+)/i);

    const service = meta?.tourName || (serviceMatch ? serviceMatch[1].trim() : 'Xüsusi Tur Təklifi');
    const discount = meta?.discountPercent ? `-${meta.discountPercent}%` : discountMatch ? discountMatch[1].trim() : '';
    const promo = meta?.promoCode || (promoMatch ? promoMatch[1].replace(/[`]/g, '').trim() : '');
    const note = meta?.note || (noteMatch ? noteMatch[1].trim() : '');

    return (
      <div className={`web-chat-bubble ${isMe ? 'user' : 'vendor'} web-chat-promo-bubble`}>
        <div className="web-chat-promo-head">
          <span className="web-chat-promo-badge">
            <Sparkles size={12} /> FƏRDİ PROMOKOD
          </span>
          {discount && <span className="web-chat-promo-pill">{discount}</span>}
        </div>
        <div className="web-chat-promo-title">{service}</div>
        {promo && (
          <div className="web-chat-promo-code-row">
            <code>{promo}</code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(promo);
                setCopiedPromo(promo);
                setTimeout(() => setCopiedPromo(null), 1800);
              }}
              className="web-chat-promo-copy"
            >
              {copiedPromo === promo ? <CheckIcon size={12} /> : <Copy size={12} />}
              <span>{copiedPromo === promo ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
        )}
        {note && <div className="web-chat-promo-note">{note}</div>}
        <div className="web-chat-time">
          <span>
            {new Date(message.createdAt).toLocaleTimeString('az-AZ', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </span>
        </div>
      </div>
    );
  }

  // 5. Standart mətn / şəkil / fayl mesajı + oxundu işarəsi
  return (
    <div className={`web-chat-bubble ${isMe ? 'user' : 'vendor'}`}>
      {message.content && <div className="web-chat-bubble-content">{message.content}</div>}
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
                {att.size ? <span className="web-chat-doc-size">{formatFileSize(att.size)}</span> : null}
                <Download size={13} className="web-chat-doc-dl" />
              </a>
            );
          })}
        </div>
      )}
      <div className="web-chat-time">
        <span>
          {new Date(message.createdAt).toLocaleTimeString('az-AZ', {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
        {isMe && (
          <span className="web-chat-check-icon" title={message.isRead ? 'Oxundu' : 'Çatdırıldı'}>
            {message.isRead ? (
              <CheckCheck size={13} color="#93c5fd" />
            ) : (
              <Check size={13} color="rgba(255,255,255,0.75)" />
            )}
          </span>
        )}
      </div>
    </div>
  );
};
