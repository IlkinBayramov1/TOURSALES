import React, { useCallback, useEffect, useState } from 'react';
import { Button, Spinner } from '@toursales/ui';
import { SubscriptionInvoice, vendorFinanceApi } from '../../vendorFinanceApi';
import { Printer, CheckCircle2, Clock, AlertCircle, RefreshCw, XCircle } from 'lucide-react';
import './InvoicePrintModal.css';

interface InvoicePrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  paymentId: string | null;
}

export const InvoicePrintModal: React.FC<InvoicePrintModalProps> = ({
  isOpen,
  onClose,
  paymentId,
}) => {
  const [invoice, setInvoice] = useState<SubscriptionInvoice | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDetails = useCallback(async () => {
    if (!paymentId) return;
    try {
      setLoading(true);
      setError(null);
      const data = await vendorFinanceApi.getInvoiceDetails(paymentId);
      setInvoice(data);
    } catch (err) {
      console.error('Faktura detalları yüklənmədi:', err);
      setError('Faktura sənədi yüklənərkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.');
    } finally {
      setLoading(false);
    }
  }, [paymentId]);

  useEffect(() => {
    if (isOpen && paymentId) {
      fetchDetails();
    }
  }, [isOpen, paymentId, fetchDetails]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const formatAzeriDate = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
    ];
    return `${d.getDate().toString().padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const mapPaymentMethod = (method: string | null | undefined): string => {
    if (!method) return '—';
    const trimmed = method.trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'BALANCE' || upper.includes('BALANS')) return 'Platforma Balansı';
    if (upper === 'CARD' || upper.includes('KART')) return 'Bank Kartı (Onlayn)';
    if (upper === 'BANK_TRANSFER' || upper.includes('KÖÇÜRMƏ') || upper.includes('KOCURME') || upper.includes('TRANSFER')) {
      return 'B2B Bank Köçürməsi';
    }
    return trimmed;
  };

  const upperStatus = invoice?.status?.toUpperCase() || '';
  const isPaid = upperStatus === 'PAID';
  const isOverdue = upperStatus === 'OVERDUE';
  const isRejected = upperStatus === 'REJECTED';
  const isCancelled = upperStatus === 'CANCELLED';
  const statusClass = isPaid
    ? 'paid'
    : isOverdue || isRejected
      ? 'overdue'
      : isCancelled
        ? 'cancelled'
        : 'pending';
  const statusLabel = isPaid
    ? 'ÖDƏNİLİB'
    : isOverdue
      ? 'VAXTI KEÇİB'
      : isRejected
        ? 'RƏDD EDİLİB'
        : isCancelled
          ? 'LƏĞV EDİLİB'
          : 'GÖZLƏMƏDƏ';

  const isWalletTopUp = invoice?.type === 'WALLET_TOPUP' || (!invoice?.planName && invoice?.items?.some((i) => i.description?.toLowerCase().includes('balans')));

  const invoiceItems =
    invoice?.items && invoice.items.length > 0
      ? invoice.items
      : invoice
        ? [
            {
              description: isWalletTopUp
                ? 'Şirkət cüzdanı balans artırma'
                : `${invoice.planName || 'Abunəlik Planı'} xidməti üzrə lisenziya haqqı`,
              period: isWalletTopUp ? 'Birdəfəlik' : '1 Ay',
              quantity: 1,
              unitPrice: invoice.total,
              total: invoice.total,
            },
          ]
        : [];

  return (
    <div className="invoice-modal-overlay" onClick={onClose}>
      <div className="invoice-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="invoice-modal-top-bar no-print">
          <div className="invoice-top-title">
            {isWalletTopUp ? 'Elektron Balans Artırma Fakturası' : 'Elektron Faktura / Qəbz'}
          </div>
          <div className="invoice-top-actions">
            <Button variant="outline" size="sm" onClick={onClose}>
              Bağla
            </Button>
            <Button variant="primary" size="sm" onClick={handlePrint} disabled={loading || !!error || !invoice}>
              <Printer size={15} />
              <span>Çap Et / PDF Saxla</span>
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="invoice-loading-box">
            <Spinner size="lg" />
            <p>Faktura sənədi hazırlanır...</p>
          </div>
        ) : error ? (
          <div className="invoice-error-box">
            <AlertCircle size={32} className="invoice-error-icon" />
            <p>{error}</p>
            <Button variant="outline" size="sm" onClick={fetchDetails}>
              <RefreshCw size={14} />
              <span>Yenidən cəhd et</span>
            </Button>
          </div>
        ) : invoice ? (
          <div className="printable-invoice-paper" id="printable-invoice">
            {/* Header */}
            <div className="invoice-paper-header">
              <div>
                <div className="invoice-brand-title">TOURSALES</div>
                <div className="invoice-brand-sub">Turizm və Bilet Satışı Sistemi</div>
                <div className="invoice-doc-type">
                  {isWalletTopUp ? 'BALANS ARTIRMA FAKTURASI' : 'RƏSMİ ELEKTRON FAKTURA'}
                </div>
              </div>
              <div className="invoice-number-box">
                <div className="invoice-number-label">Faktura Nömrəsi:</div>
                <div className="invoice-number-val">{invoice.invoiceNumber}</div>
                <div className={`invoice-status-tag ${statusClass}`}>
                  {isPaid ? (
                    <CheckCircle2 size={13} />
                  ) : isCancelled ? (
                    <XCircle size={13} />
                  ) : isOverdue || isRejected ? (
                    <AlertCircle size={13} />
                  ) : (
                    <Clock size={13} />
                  )}
                  <span>{statusLabel}</span>
                </div>
              </div>
            </div>

            {invoice.rejectedReason && (
              <div className="invoice-rejection-banner">
                <AlertCircle size={15} />
                <span>
                  <strong>Rədd səbəbi:</strong> {invoice.rejectedReason}
                </span>
              </div>
            )}

            {/* Parties Info */}
            <div className="invoice-parties-grid">
              <div className="invoice-party-col">
                <span className="party-title">XİDMƏT GÖSTƏRƏN:</span>
                <h4>{invoice.seller.name}</h4>
                <p><strong>VÖEN:</strong> {invoice.seller.voen}</p>
                <p><strong>Ünvan:</strong> {invoice.seller.address}</p>
                <p><strong>E-poçt:</strong> {invoice.seller.email}</p>
                <p><strong>Bank IBAN:</strong> {invoice.seller.iban}</p>
              </div>

              <div className="invoice-party-col">
                <span className="party-title">MÜŞTƏRİ (TƏRƏFDAŞ ŞİRKƏT):</span>
                <h4>{invoice.customer.name}</h4>
                <p><strong>Şirkət ID:</strong> {invoice.customer.id}</p>
                <p><strong>VÖEN:</strong> {invoice.customer.voen}</p>
                <p><strong>Ünvan:</strong> {invoice.customer.address}</p>
                <p><strong>Əlaqə:</strong> {invoice.customer.phone}</p>
              </div>
            </div>

            {/* Dates & Method */}
            <div className="invoice-meta-banner">
              <div>
                <span className="meta-lbl">Tərtib Tarixi:</span>
                <strong>{formatAzeriDate(invoice.issueDate)}</strong>
              </div>
              {!isWalletTopUp && (
                <div>
                  <span className="meta-lbl">Növbəti Yenilənmə:</span>
                  <strong>{formatAzeriDate(invoice.dueDate)}</strong>
                </div>
              )}
              <div>
                <span className="meta-lbl">Ödəniş Üsulu:</span>
                <strong>{mapPaymentMethod(invoice.paymentMethod)}</strong>
              </div>
              {invoice.paymentReference && (
                <div>
                  <span className="meta-lbl">İstinad:</span>
                  <strong>{invoice.paymentReference}</strong>
                </div>
              )}
            </div>

            {/* Line Items Table */}
            <table className="invoice-items-table">
              <thead>
                <tr>
                  <th>Xidmətin Təsviri</th>
                  <th>Dövr</th>
                  <th style={{ textAlign: 'center' }}>Say</th>
                  <th style={{ textAlign: 'right' }}>Vahid Qiymət</th>
                  <th style={{ textAlign: 'right' }}>Cəmi Məbləğ</th>
                </tr>
              </thead>
              <tbody>
                {invoiceItems.map((item, idx) => (
                  <tr key={idx}>
                    <td><strong>{item.description}</strong></td>
                    <td>{item.period || (isWalletTopUp ? 'Birdəfəlik' : '1 Ay')}</td>
                    <td style={{ textAlign: 'center' }}>{item.quantity}</td>
                    <td style={{ textAlign: 'right' }}>{item.unitPrice.toFixed(2)} {invoice.currency}</td>
                    <td style={{ textAlign: 'right' }}><strong>{item.total.toFixed(2)} {invoice.currency}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="invoice-totals-row">
              {isPaid ? (
                <div className="invoice-stamp-box">
                  <div className="invoice-stamp-inner">
                    <span>TOURSALES BILLING</span>
                    <span>TƏSDİQ EDİLDİ</span>
                    <span className="stamp-date">{new Date().toISOString().slice(0, 10)}</span>
                  </div>
                </div>
              ) : (
                <div />
              )}

              <div className="invoice-amounts-box">
                <div className="amount-line">
                  <span>Aralıq Cəm:</span>
                  <strong>{invoice.subtotal.toFixed(2)} {invoice.currency}</strong>
                </div>
                <div className="amount-line">
                  <span>ƏDV (0%):</span>
                  <strong>0.00 {invoice.currency}</strong>
                </div>
                <div className="amount-line grand-total">
                  <span>{isPaid ? 'Yekun Ödənilən Məbləğ:' : 'Yekun Faktura Məbləği:'}</span>
                  <span className="grand-val">{invoice.total.toFixed(2)} {invoice.currency}</span>
                </div>
              </div>
            </div>

            {/* Footer Note */}
            <div className="invoice-paper-footer">
              <p>Bu elektron faktura TOURSALES Partner portalı vasitəsilə avtomatik generasiya edilmişdir və hüquqi qüvvəyə malikdir.</p>
              <p>Hər hansı sualınız olduqda billing@toursales.az ünvanına müraciət edə bilərsiniz.</p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
