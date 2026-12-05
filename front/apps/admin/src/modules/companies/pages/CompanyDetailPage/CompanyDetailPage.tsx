import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Button, Badge, Spinner } from '@toursales/ui';
import { ArrowLeft, ShieldAlert, AlertCircle, RefreshCw } from 'lucide-react';
import { companiesApi } from '../../companiesApi';
import { CompanyVerificationModal } from '../../components/CompanyVerificationModal/CompanyVerificationModal';
import { Company } from '@toursales/types';
import { formatAzDate, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './CompanyDetailPage.css';

export const CompanyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVerifyOpen, setIsVerifyOpen] = useState(false);

  const loadCompany = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await companiesApi.getCompanyById(id);
      setCompany(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Agentlik məlumatları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCompany();
  }, [loadCompany]);

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !company) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', alignItems: 'flex-start' }}>
        <Link to="/companies" className="back-btn">
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Agentliklərə qayıt</span>
        </Link>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '1rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--error-50)', border: '1px solid var(--error-200)', color: 'var(--error-600)' }}>
          <AlertCircle size={18} strokeWidth={1.75} />
          <span>{error || 'Agentlik tapılmadı.'}</span>
          <Button variant="secondary" size="sm" onClick={loadCompany}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      </div>
    );
  }

  const normalizedStatus = String(company.status || '').toLowerCase();
  const statusVariant =
    normalizedStatus === 'active'
      ? 'success'
      : normalizedStatus === 'pending'
      ? 'warning'
      : 'error';

  const statusLabel =
    normalizedStatus === 'active'
      ? 'Aktiv'
      : normalizedStatus === 'pending'
      ? 'Gözləmədə'
      : normalizedStatus === 'suspended'
      ? 'Dayandırılmış'
      : 'İmtina Edilmiş';

  return (
    <div className="company-detail-page">
      <div className="detail-header">
        <div className="detail-title-wrap">
          <Link to="/companies" className="back-btn">
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Geri</span>
          </Link>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>{company.name}</h1>
          <Badge variant={statusVariant}>{statusLabel}</Badge>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <Button variant="primary" onClick={() => setIsVerifyOpen(true)}>
            <ShieldAlert size={15} strokeWidth={1.75} />
            <span>Statusu Dəyiş</span>
          </Button>
        </div>
      </div>

      <div className="detail-card">
        <h3>Hüquqi & Əlaqə Məlumatları</h3>
        <div className="info-grid">
          <div className="info-group">
            <label>VÖEN</label>
            <div className="value">{company.voen || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Rəsmi E-poçt</label>
            <div className="value">{company.email}</div>
          </div>
          <div className="info-group">
            <label>Əlaqə Telefonu</label>
            <div className="value">{company.phone || company.phoneNumber || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Faktiki Hüquqi Ünvan</label>
            <div className="value">{company.address || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Qeydiyyat Tarixi</label>
            <div className="value">{formatAzDate(company.createdAt)}</div>
          </div>
        </div>
      </div>

      <div className="detail-card">
        <h3>Bank & Abunəlik Rekvizitləri</h3>
        <div className="info-grid">
          <div className="info-group">
            <label>Xidmət Göstərən Bank</label>
            <div className="value">{company.bankName || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Bank Hesabı (IBAN)</label>
            <div className="value" style={{ fontFamily: 'monospace' }}>
              {company.iban || company.bankIban || 'Qeyd edilməyib'}
            </div>
          </div>
          <div className="info-group">
            <label>Abunəlik Planı</label>
            <div className="value">
              {company.subscriptionPlan?.name || company.plan?.name || 'Standart'}
            </div>
          </div>
          <div className="info-group">
            <label>Komissiya Dərəcəsi</label>
            <div className="value">
              {company.commissionRate != null ? `${company.commissionRate}%` : 'Plan üzrə'}
            </div>
          </div>
        </div>
      </div>

      {company.rejectionReason && (
        <div className="detail-card" style={{ borderLeft: '4px solid var(--error-500)' }}>
          <h3>Son Bildiriş / İmtina Səbəbi</h3>
          <p style={{ color: 'var(--error-600)', margin: 0 }}>
            {company.rejectionReason}
          </p>
        </div>
      )}

      <CompanyVerificationModal
        company={company}
        isOpen={isVerifyOpen}
        onClose={() => setIsVerifyOpen(false)}
        onSuccess={loadCompany}
      />
    </div>
  );
};
