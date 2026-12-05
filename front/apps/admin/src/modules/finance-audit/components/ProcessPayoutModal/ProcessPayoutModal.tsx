import React, { useEffect, useState } from 'react';
import { Button } from '@toursales/ui';
import { AdminPayoutItem, financeAuditApi } from '../../financeAuditApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './ProcessPayoutModal.css';

interface ProcessPayoutModalProps {
  payout: AdminPayoutItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const ProcessPayoutModal: React.FC<ProcessPayoutModalProps> = ({
  payout,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const toast = useAdminToast();
  const [rejectReason, setRejectReason] = useState('');
  const [mode, setMode] = useState<'decision' | 'reject'>('decision');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode('decision');
      setRejectReason('');
      setError(null);
    }
  }, [payout, isOpen]);

  if (!isOpen || !payout) return null;

  const handleApprove = async () => {
    try {
      setLoading(true);
      setError(null);
      await financeAuditApi.approvePayout(payout.id);
      toast.success('Çıxarış sorğusu təsdiq edildi.');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Çıxarış təsdiq edilərkən xəta baş verdi');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) return;

    try {
      setLoading(true);
      setError(null);
      await financeAuditApi.rejectPayout(payout.id, rejectReason.trim());
      toast.success('Çıxarış sorğusundan imtina edildi.');
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Çıxarışdan imtina edilərkən xəta baş verdi');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="payout-proc-overlay" onClick={onClose}>
      <div className="payout-proc-card" onClick={(e) => e.stopPropagation()}>
        <div className="payout-proc-header">
          <h3>Pul Çıxarışı Əməliyyatı</h3>
          <button
            type="button"
            style={{ background: 'none', border: 'none', fontSize: '1.25rem', cursor: 'pointer' }}
            onClick={onClose}
            aria-label="Bağla"
          >
            ×
          </button>
        </div>

        <div className="payout-proc-box">
          <div className="payout-proc-row">
            <span className="label">Şirkət / Agentlik:</span>
            <span className="val">{payout.companyName || payout.companyId}</span>
          </div>
          <div className="payout-proc-row">
            <span className="label">Məbləğ:</span>
            <span className="val" style={{ color: 'var(--success-600)', fontSize: '1.125rem' }}>
              {Number(payout.amount ?? 0).toFixed(2)} {payout.currency || 'AZN'}
            </span>
          </div>
          <div className="payout-proc-row">
            <span className="label">Bank Hesabı (IBAN):</span>
            <span className="val" style={{ fontFamily: 'monospace' }}>{payout.bankAccount || '-'}</span>
          </div>
          <div className="payout-proc-row">
            <span className="label">Tələb Tarixi:</span>
            <span className="val">
              {formatAzDateTime(payout.requestedAt || payout.payoutDate || payout.createdAt)}
            </span>
          </div>
        </div>

        {error && (
          <div style={{ color: 'var(--error-600)', fontSize: '0.875rem', marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        {mode === 'decision' ? (
          <div className="payout-proc-actions">
            <Button
              variant="secondary"
              type="button"
              onClick={() => setMode('reject')}
              disabled={loading}
              style={{ color: 'var(--error-600)' }}
            >
              İmtina Et
            </Button>
            <Button
              variant="primary"
              type="button"
              onClick={handleApprove}
              isLoading={loading}
            >
              Ödənişi Təsdiqlə (Bank Transfer)
            </Button>
          </div>
        ) : (
          <form onSubmit={handleReject}>
            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 600, marginBottom: '0.375rem' }}>
                İmtina Səbəbi
              </label>
              <textarea
                rows={3}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-default)',
                  backgroundColor: 'var(--bg-app)',
                  color: 'var(--text-primary)',
                  boxSizing: 'border-box',
                }}
                placeholder="Agentliyə izah edici səbəb..."
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                required
              />
            </div>

            <div className="payout-proc-actions">
              <Button variant="secondary" type="button" onClick={() => setMode('decision')} disabled={loading}>
                Geri
              </Button>
              <Button variant="danger" type="submit" isLoading={loading}>
                İmtinanı Təsdiqlə
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
