import React, { useEffect, useState } from 'react';
import { Button } from '@toursales/ui';
import { Company } from '@toursales/types';
import { companiesApi } from '../../companiesApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './CompanyVerificationModal.css';

type CanonicalCompanyStatus = 'Active' | 'Pending' | 'Suspended' | 'Rejected';

function normalizeStatusToTitleCase(raw?: string): CanonicalCompanyStatus {
  const s = String(raw || '').toLowerCase();
  if (s === 'pending') return 'Pending';
  if (s === 'suspended') return 'Suspended';
  if (s === 'rejected') return 'Rejected';
  return 'Active';
}

interface CompanyVerificationModalProps {
  company: Company | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CompanyVerificationModal: React.FC<CompanyVerificationModalProps> = ({
  company,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const toast = useAdminToast();
  const [status, setStatus] = useState<CanonicalCompanyStatus>('Active');
  const [reason, setReason] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && company) {
      setStatus(normalizeStatusToTitleCase(company.status));
      setReason(company.rejectionReason || '');
      setError(null);
    }
  }, [company, isOpen]);

  if (!isOpen || !company) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError(null);
      await companiesApi.updateStatus(company.id, status, reason.trim() || undefined);
      toast.success(`${company.name} statusu yeniləndi.`);
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Status dəyişdirilərkən xəta baş verdi');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="verify-modal-overlay" onClick={onClose}>
      <div className="verify-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="verify-modal-header">
          <h3>Agentlik Verifikasiyası & Statusu</h3>
          <button type="button" className="verify-close-btn" onClick={onClose} aria-label="Bağla">×</button>
        </div>

        <div className="verify-company-box">
          <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
            {company.name}
          </div>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            VÖEN: {company.voen} | Əlaqə: {company.email}
          </div>
        </div>

        {error && (
          <div style={{ color: 'var(--error-600)', fontSize: '0.875rem', marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="verify-form-group">
            <label>Yeni Hüquqi Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as CanonicalCompanyStatus)}
            >
              <option value="Active">Təsdiq Et & Aktivləşdir (Active)</option>
              <option value="Pending">Gözləmədə Saxla (Pending)</option>
              <option value="Suspended">Fəaliyyətini Dayandır (Suspended)</option>
              <option value="Rejected">İmtina Et (Rejected)</option>
            </select>
          </div>

          {(status === 'Suspended' || status === 'Rejected') && (
            <div className="verify-form-group">
              <label>Səbəb və ya Tələb Edilən Sənəd</label>
              <textarea
                rows={3}
                placeholder="Agentliyə göndəriləcək bildiriş və səbəb..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>
          )}

          <div className="verify-modal-actions">
            <Button variant="secondary" type="button" onClick={onClose} disabled={loading}>
              Ləğv et
            </Button>
            <Button variant="primary" type="submit" isLoading={loading}>
              Statusu Təsdiqlə
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
