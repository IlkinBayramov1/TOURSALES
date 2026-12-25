'use client';

import React, { useState } from 'react';
import { Printer, Download, Share2, Check, MessageSquare } from 'lucide-react';
import { Button } from '@toursales/ui';
import { bookingApi } from '@/modules/booking/api/bookingApi';
import { useToast } from '@/shared/context/ToastContext';
import './PrintVoucherButton.css';

interface PrintVoucherButtonProps {
  bookingId?: string;
  bookingNumber: string;
  pdfUrl?: string;
  tourTitle?: string;
}

export const PrintVoucherButton: React.FC<PrintVoucherButtonProps> = ({
  bookingId,
  bookingNumber,
  pdfUrl,
  tourTitle,
}) => {
  const { addToast } = useToast();
  const [copied, setCopied] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = () => {
    const id = bookingId || bookingNumber;
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/api\/v1\/?$/, '');
    const relativePath = pdfUrl || bookingApi.getPdfVoucherUrl(id);
    const directUrl = relativePath.startsWith('http')
      ? relativePath
      : `${apiBase}${relativePath}`;
    window.open(directUrl, '_blank', 'noopener,noreferrer');
    addToast({ type: 'success', message: 'Rəsmi PDF vauçer endirilir...' });
  };

  const handleShareWhatsApp = () => {
    const titleText = tourTitle ? `*Tur:* ${tourTitle}\n` : '';
    const message = `Salam! TOURSALES portalından rəsmi elektron tur biletiniz hazırdır.\n\n${titleText}*Bilet Nömrəsi:* ${bookingNumber}\n*Vauçer Keçidi:* ${window.location.href}\n\nAvtobusa minik zamanı QR kodu bələdçiyə təqdim etməyiniz xahiş olunur.`;
    const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Tur Bileti - ${bookingNumber}`,
          text: `TOURSALES vasitəsilə təsdiqlənmiş bilet: ${bookingNumber}`,
          url: window.location.href,
        });
      } catch (err) {
        // Ignored if cancelled
      }
    } else {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      addToast({ type: 'success', message: 'Bilet linki kopyalandı!' });
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="web-voucher-actions">
      <Button
        variant="primary"
        onClick={handleDownloadPdf}
        className="web-pdf-btn"
        leftIcon={<Download size={18} />}
      >
        PDF Endir
      </Button>

      <button
        type="button"
        className="web-whatsapp-share-btn"
        onClick={handleShareWhatsApp}
        title="Bileti WhatsApp ilə göndər"
      >
        <MessageSquare size={16} />
        <span>WhatsApp</span>
      </button>

      <Button
        variant="secondary"
        onClick={handlePrint}
        className="web-print-btn"
        leftIcon={<Printer size={18} />}
      >
        Çap Et
      </Button>

      <Button
        variant="ghost"
        onClick={handleShare}
        className="web-share-btn"
        leftIcon={copied ? <Check size={18} /> : <Share2 size={18} />}
      >
        {copied ? 'Kopyalandı' : 'Paylaş'}
      </Button>
    </div>
  );
};
