'use client';

import React, { useState } from 'react';
import { QrCode, ShieldCheck, Copy, Check } from 'lucide-react';
import { Card, Badge } from '@toursales/ui';
import { useToast } from '@/shared/context/ToastContext';
import './LiveQrCodeCard.css';

interface LiveQrCodeCardProps {
  bookingNumber: string;
  qrToken?: string;
  qrDataUrl?: string;
  isCheckedIn?: boolean;
}

export const LiveQrCodeCard: React.FC<LiveQrCodeCardProps> = ({
  bookingNumber,
  qrToken,
  qrDataUrl,
  isCheckedIn = false,
}) => {
  const { addToast } = useToast();
  const [copied, setCopied] = useState(false);

  const effectiveToken = qrToken || bookingNumber;

  const handleCopyCode = () => {
    navigator.clipboard.writeText(effectiveToken);
    setCopied(true);
    addToast({ type: 'success', message: 'QR yoxlama kodu kopyalandı!' });
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <Card variant="glass" className="web-live-qr-card">
      <div className="web-qr-header">
        <div className="web-qr-badge-row">
          <Badge variant={isCheckedIn ? 'success' : 'primary'} pill>
            {isCheckedIn ? 'Minik Təsdiqlənib' : 'Canlı Bilet Aktivdir'}
          </Badge>
          <span className="web-qr-security">
            <ShieldCheck size={14} strokeWidth={1.75} /> HMAC-SHA256
          </span>
        </div>

        <div className="web-qr-title-row">
          <h3 className="web-qr-booking-number">{bookingNumber}</h3>
          <button
            type="button"
            className="web-qr-copy-btn"
            onClick={handleCopyCode}
            title="Kodu kopyala"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
          </button>
        </div>
      </div>

      <div className="web-qr-frame">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Bilet QR Kodu - ${bookingNumber}`}
            className="web-qr-image"
            loading="eager"
          />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: 24, color: '#0f172a' }}>
            <QrCode size={88} strokeWidth={1.5} color="#1d4ed8" />
            <code style={{ fontSize: 12, fontWeight: 700, color: '#334155', wordBreak: 'break-all', textAlign: 'center' }}>
              {effectiveToken}
            </code>
          </div>
        )}
      </div>

      <div className="web-qr-footer">
        <p className="web-qr-instruction">
          Avtobusa minik zamanı bu QR kodu bələdçiyə və ya nəzarətçiyə təqdim edin.
        </p>
      </div>
    </Card>
  );
};
