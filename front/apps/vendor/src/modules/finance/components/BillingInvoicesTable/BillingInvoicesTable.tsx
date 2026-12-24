import React, { useEffect, useState } from 'react';
import { Badge, Button, Spinner } from '@toursales/ui';
import { DataTable } from '@/shared/components';
import { SubscriptionPaymentItem, vendorFinanceApi } from '../../vendorFinanceApi';
import {
  Printer,
  AlertCircle,
  RefreshCw,
  Upload,
  XCircle,
  ExternalLink,
  FileCheck2,
  CheckCircle2,
  Wallet,
  Sparkles,
} from 'lucide-react';
import './BillingInvoicesTable.css';

interface BillingInvoicesTableProps {
  onViewInvoice: (paymentId: string) => void;
  refreshKey?: number;
  onActionSuccess?: () => void;
}

export const BillingInvoicesTable: React.FC<BillingInvoicesTableProps> = ({
  onViewInvoice,
  refreshKey,
  onActionSuccess,
}) => {
  const [invoices, setInvoices] = useState<SubscriptionPaymentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Proof upload modal state
  const [proofTarget, setProofTarget] = useState<SubscriptionPaymentItem | null>(null);
  const [proofUrlInput, setProofUrlInput] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [referenceInput, setReferenceInput] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [savingProof, setSavingProof] = useState(false);
  const [proofError, setProofError] = useState<string | null>(null);

  // Cancel confirm modal state
  const [cancelTarget, setCancelTarget] = useState<SubscriptionPaymentItem | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadInvoices = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await vendorFinanceApi.getBillingHistory();
      setInvoices(data);
    } catch (err) {
      console.error('Fakturalar yüklənmədi:', err);
      setError('Fakturalar yüklənərkən xəta baş verdi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoices();
  }, [refreshKey]);

  const showNotice = (type: 'success' | 'error', message: string) => {
    setActionToast({ type, message });
    setTimeout(() => setActionToast(null), 5000);
  };

  const formatAzeriDate = (dateStr: string | null | undefined): string => {
    if (!dateStr) return '—';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr',
    ];
    return `${d.getDate().toString().padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  };

  const mapPaymentMethod = (method: string | null | undefined): string => {
    if (!method) return '—';
    const trimmed = method.trim();
    const upper = trimmed.toUpperCase();
    if (upper === 'BALANCE' || upper.includes('BALANS')) return 'Platforma Balansı';
    if (upper === 'CARD' || upper.includes('KART')) return 'Bank Kartı';
    if (
      upper === 'BANK_TRANSFER' ||
      upper.includes('KÖÇÜRMƏ') ||
      upper.includes('KOCURME') ||
      upper.includes('TRANSFER')
    ) {
      return 'B2B Bank Köçürməsi';
    }
    return trimmed;
  };

  const getTypeBadge = (inv: SubscriptionPaymentItem) => {
    if (inv.type === 'WALLET_TOPUP') {
      return (
        <span className="inv-type-pill topup">
          <Wallet size={12} />
          <span>Balans Artırma</span>
        </span>
      );
    }
    return (
      <span className="inv-type-pill subscription">
        <Sparkles size={12} />
        <span>Abunəlik Planı</span>
      </span>
    );
  };

  const getStatusBadge = (inv: SubscriptionPaymentItem) => {
    const upper = inv.status?.toUpperCase();
    if (upper === 'PAID') {
      return <Badge variant="success" pill>Ödənilib</Badge>;
    }
    if (upper === 'REJECTED') {
      return (
        <div className="inv-status-cell">
          <span title={inv.rejectedReason || 'Ödəniş rədd edilib'}>
            <Badge variant="error" pill>Rədd Edilib</Badge>
          </span>
          {inv.rejectedReason && (
            <span className="inv-rejection-note" title={inv.rejectedReason}>
              Səbəb: {inv.rejectedReason}
            </span>
          )}
        </div>
      );
    }
    if (upper === 'CANCELLED') {
      return <Badge variant="neutral" pill>Ləğv Edilib</Badge>;
    }
    if (upper === 'OVERDUE') {
      return <Badge variant="error" pill>Vaxtı keçib</Badge>;
    }
    return <Badge variant="warning" pill>Gözləyir</Badge>;
  };

  const openProofModal = (inv: SubscriptionPaymentItem) => {
    setProofTarget(inv);
    setProofUrlInput(inv.proofUrl || '');
    setProofFileName('');
    setReferenceInput(inv.paymentReference || '');
    setProofError(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setProofError('Fayl ölçüsü maksimum 10 MB ola bilər.');
      return;
    }
    try {
      setUploadingFile(true);
      setProofError(null);
      const uploaded = await vendorFinanceApi.uploadProofFile(file);
      if (uploaded.url) {
        setProofUrlInput(uploaded.url);
        setProofFileName(uploaded.originalName || file.name);
      }
    } catch (err: any) {
      setProofError(
        err?.response?.data?.msg || err?.response?.data?.message || 'Qəbz yüklənərkən xəta baş verdi.'
      );
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proofTarget) return;
    if (!proofUrlInput.trim()) {
      setProofError('Zəhmət olmasa ödəniş qəbzi faylını yükləyin.');
      return;
    }
    try {
      setSavingProof(true);
      setProofError(null);
      await vendorFinanceApi.uploadPaymentProof(proofTarget.id, {
        proofUrl: proofUrlInput.trim(),
        paymentReference: referenceInput.trim() || undefined,
      });
      setProofTarget(null);
      showNotice('success', `#${proofTarget.invoiceNumber} nömrəli faktura üçün qəbz uğurla yükləndi.`);
      await loadInvoices();
      onActionSuccess?.();
    } catch (err: any) {
      setProofError(
        err?.response?.data?.msg || err?.response?.data?.message || 'Qəbz yadda saxlanılarkən xəta baş verdi.'
      );
    } finally {
      setSavingProof(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      setCancelling(true);
      await vendorFinanceApi.cancelSubscriptionPayment(cancelTarget.id);
      const invNum = cancelTarget.invoiceNumber;
      setCancelTarget(null);
      showNotice('success', `#${invNum} nömrəli gözləyən faktura ləğv edildi.`);
      await loadInvoices();
      onActionSuccess?.();
    } catch (err: any) {
      showNotice(
        'error',
        err?.response?.data?.msg || err?.response?.data?.message || 'Faktura ləğv edilərkən xəta baş verdi.'
      );
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="invoices-section-card">
      <div className="invoices-header-row">
        <div>
          <h3>Fakturalar və Ödəniş Tarixçəsi</h3>
          <p>Şirkətinizin bütün abunəlik və balans artırma invoysları, qəbzləri və statusları</p>
        </div>
        <span className="invoices-count-badge">{invoices.length} Faktura</span>
      </div>

      {actionToast && (
        <div className={`invoices-action-toast ${actionToast.type}`}>
          {actionToast.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{actionToast.message}</span>
        </div>
      )}

      {error ? (
        <div className="invoices-error-banner">
          <div className="invoices-error-content">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadInvoices}>
            <RefreshCw size={14} />
            <span>Yenidən cəhd et</span>
          </Button>
        </div>
      ) : (
        <DataTable<SubscriptionPaymentItem>
          data={invoices}
          isLoading={loading}
          columns={[
            {
              header: 'Faktura №',
              render: (inv: SubscriptionPaymentItem) => (
                <div className="inv-number-col">
                  <span className="font-mono font-bold text-primary">
                    {inv.invoiceNumber}
                  </span>
                  {getTypeBadge(inv)}
                </div>
              ),
            },
            {
              header: 'Tarix',
              render: (inv: SubscriptionPaymentItem) => (
                <span className="text-sm font-medium text-slate-700">
                  {formatAzeriDate(inv.paymentDate)}
                </span>
              ),
            },
            {
              header: 'Təyinat / Plan',
              render: (inv: SubscriptionPaymentItem) => (
                <div className="inv-desc-col">
                  <span className="font-semibold text-slate-800">
                    {inv.type === 'WALLET_TOPUP'
                      ? 'Cüzdan Balans Artırma'
                      : inv.planName || 'Abunəlik Planı'}
                  </span>
                  {inv.paymentReference && (
                    <span className="inv-ref-note">Qeyd: {inv.paymentReference}</span>
                  )}
                  {inv.proofUrl && (
                    <a
                      href={inv.proofUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inv-proof-link"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <ExternalLink size={12} />
                      <span>Yüklənmiş Qəbzə Bax</span>
                    </a>
                  )}
                </div>
              ),
            },
            {
              header: 'Məbləğ',
              render: (inv: SubscriptionPaymentItem) => (
                <strong>
                  {inv.amount.toFixed(2)} {inv.currency}
                </strong>
              ),
            },
            {
              header: 'Ödəniş Üsulu',
              render: (inv: SubscriptionPaymentItem) => (
                <span className="text-secondary text-sm font-medium">
                  {mapPaymentMethod(inv.paymentMethod)}
                </span>
              ),
            },
            {
              header: 'Status',
              render: (inv: SubscriptionPaymentItem) => getStatusBadge(inv),
            },
            {
              header: 'Əməliyyat',
              render: (inv: SubscriptionPaymentItem) => {
                const upperStatus = inv.status?.toUpperCase();
                const isActionable = upperStatus === 'PENDING' || upperStatus === 'OVERDUE';
                return (
                  <div className="inv-actions-group">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onViewInvoice(inv.id)}
                    >
                      <Printer size={14} />
                      <span>Bax / Çap</span>
                    </Button>
                    {isActionable && (
                      <>
                        <button
                          type="button"
                          className="inv-inline-btn upload"
                          onClick={() => openProofModal(inv)}
                          title="Ödəniş qəbzi yüklə"
                        >
                          <Upload size={13} />
                          <span>Qəbz Yüklə</span>
                        </button>
                        <button
                          type="button"
                          className="inv-inline-btn cancel"
                          onClick={() => setCancelTarget(inv)}
                          title="Gözləyən fakturanı ləğv et"
                        >
                          <XCircle size={13} />
                          <span>Ləğv et</span>
                        </button>
                      </>
                    )}
                  </div>
                );
              },
            },
          ]}
          emptyMessage="Hələ heç bir faktura qeydə alınmayıb."
        />
      )}

      {/* Proof Upload Modal */}
      {proofTarget && (
        <div className="inv-modal-overlay" onClick={() => setProofTarget(null)}>
          <div className="inv-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="inv-modal-header">
              <div>
                <h4>Ödəniş Qəbzi Yüklə</h4>
                <p>
                  Faktura: <strong>{proofTarget.invoiceNumber}</strong> •{' '}
                  {proofTarget.amount.toFixed(2)} {proofTarget.currency}
                </p>
              </div>
              <button
                type="button"
                className="inv-modal-close"
                onClick={() => setProofTarget(null)}
              >
                ×
              </button>
            </div>

            {proofError && (
              <div className="inv-modal-error">
                <AlertCircle size={15} />
                <span>{proofError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitProof} className="inv-modal-form">
              <label className="inv-upload-drop">
                {uploadingFile ? (
                  <>
                    <Spinner size="sm" />
                    <span>Qəbz serverə yüklənir...</span>
                  </>
                ) : proofUrlInput ? (
                  <>
                    <FileCheck2 size={16} className="text-success" />
                    <span>{proofFileName || 'Qəbz faylı hazırdır'}</span>
                  </>
                ) : (
                  <>
                    <Upload size={16} />
                    <span>Qəbz faylı seçin (JPG, PNG, WEBP, PDF)</span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileChange}
                  disabled={uploadingFile}
                  hidden
                />
              </label>

              <div className="inv-modal-field">
                <label>Ödəniş Tapşırığı № / Qeyd (İstəyə bağlı)</label>
                <input
                  type="text"
                  placeholder="Məs: Bank köçürməsi #78421"
                  value={referenceInput}
                  onChange={(e) => setReferenceInput(e.target.value)}
                  maxLength={120}
                />
              </div>

              <div className="inv-modal-actions">
                <Button
                  variant="secondary"
                  type="button"
                  onClick={() => setProofTarget(null)}
                  disabled={savingProof}
                >
                  Bağla
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  isLoading={savingProof}
                  disabled={uploadingFile || !proofUrlInput}
                >
                  Qəbzi Təsdiq Et
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Confirm Modal */}
      {cancelTarget && (
        <div className="inv-modal-overlay" onClick={() => setCancelTarget(null)}>
          <div className="inv-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="inv-modal-header">
              <div>
                <h4>Fakturanı Ləğv Et?</h4>
                <p>
                  <strong>{cancelTarget.invoiceNumber}</strong> nömrəli ödəniş sorğusu ləğv ediləcək.
                </p>
              </div>
              <button
                type="button"
                className="inv-modal-close"
                onClick={() => setCancelTarget(null)}
              >
                ×
              </button>
            </div>
            <div className="inv-cancel-summary">
              <span>Məbləğ:</span>
              <strong>
                {cancelTarget.amount.toFixed(2)} {cancelTarget.currency}
              </strong>
            </div>
            <div className="inv-modal-actions">
              <Button
                variant="secondary"
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
              >
                Xeyr, Qalsın
              </Button>
              <Button
                variant="danger"
                type="button"
                onClick={handleConfirmCancel}
                isLoading={cancelling}
              >
                Bəli, Ləğv Et
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
