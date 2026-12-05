import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Badge } from '@toursales/ui';
import { ShieldAlert, Eye, Download, RefreshCw, AlertCircle } from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { CompanyVerificationModal } from '../../components/CompanyVerificationModal/CompanyVerificationModal';
import { companiesApi } from '../../companiesApi';
import { Company, CompanyStatus } from '@toursales/types';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './CompaniesListPage.css';

export const CompaniesListPage: React.FC = () => {
  const toast = useAdminToast();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [selectedVerifyComp, setSelectedVerifyComp] = useState<Company | null>(null);

  const loadCompanies = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await companiesApi.getCompanies();
      setCompanies(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Agentlik siyahısı yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const handleExport = async () => {
    try {
      setExporting(true);
      const blob = await companiesApi.exportCompanies();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `companies_${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      window.URL.revokeObjectURL(url);
      toast.success('Agentlik reyestri ixrac edildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'İxrac zamanı xəta baş verdi.'));
    } finally {
      setExporting(false);
    }
  };

  const filteredCompanies =
    filterStatus === 'ALL'
      ? companies
      : companies.filter((c) => String(c.status || '').toLowerCase() === filterStatus.toLowerCase());

  const getStatusBadgeVariant = (status: CompanyStatus | string) => {
    const s = String(status || '').toLowerCase();
    switch (s) {
      case 'active': return 'success';
      case 'pending': return 'warning';
      case 'suspended': return 'error';
      case 'rejected': return 'neutral';
      default: return 'neutral';
    }
  };

  const getStatusLabel = (status: CompanyStatus | string) => {
    const s = String(status || '').toLowerCase();
    switch (s) {
      case 'active': return 'Aktiv (Təsdiqlənmiş)';
      case 'pending': return 'Gözləmədə (Yeni)';
      case 'suspended': return 'Dayandırılmış';
      case 'rejected': return 'İmtina Edilmiş';
      default: return String(status || '');
    }
  };

  return (
    <div className="companies-list-page">
      <div className="companies-header">
        <div>
          <h1>Turizm Agentliklərinin Reyestri</h1>
          <p>Bütün tərəfdaş şirkətlərin lisenziyaları, abunəlik tarifləri və hüquqi statusları</p>
        </div>

        <div className="companies-filter-tabs">
          {['ALL', 'Pending', 'Active', 'Suspended'].map((st) => (
            <button
              key={st}
              type="button"
              className={`filter-tab-btn ${filterStatus === st ? 'active' : ''}`}
              onClick={() => setFilterStatus(st)}
            >
              {st === 'ALL' ? 'Hamısı' : st === 'Pending' ? 'Gözləyənlər' : st === 'Active' ? 'Aktiv' : 'Dayandırılmış'}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="admin-inline-error" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--error-50)', border: '1px solid var(--error-200)', color: 'var(--error-600)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadCompanies}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <DataTable
        data={filteredCompanies}
        isLoading={loading}
        searchPlaceholder="Agentlik adı, VÖEN və ya e-poçt ilə axtarın..."
        searchField={(c: Company) => `${c.name} ${c.voen || ''} ${c.email || ''}`}
        emptyMessage="Seçilmiş filtr üzrə turizm agentliyi tapılmadı."
        headerActions={
          <Button variant="secondary" size="sm" onClick={handleExport} isLoading={exporting}>
            <Download size={14} strokeWidth={1.75} />
            <span>Excel İxrac</span>
          </Button>
        }
        columns={[
          {
            header: 'Şirkət & VÖEN',
            accessor: (c: Company) => (
              <div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{c.name}</div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>VÖEN: {c.voen || '-'}</div>
              </div>
            ),
          },
          {
            header: 'Əlaqə Məlumatları',
            accessor: (c: Company) => (
              <div>
                <div>{c.email}</div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>{c.phone || c.phoneNumber || '-'}</div>
              </div>
            ),
          },
          {
            header: 'Status',
            accessor: (c: Company) => (
              <Badge variant={getStatusBadgeVariant(c.status)} pill>
                {getStatusLabel(c.status)}
              </Badge>
            ),
          },
          {
            header: 'Plan / Komissiya',
            accessor: (c: Company) => (
              <div>
                <div style={{ fontWeight: 700, color: 'var(--brand-primary)' }}>
                  {c.commissionRate != null ? `${c.commissionRate}%` : 'Standart'}
                </div>
                {c.subscriptionPlan?.name && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {c.subscriptionPlan.name}
                  </div>
                )}
              </div>
            ),
          },
          {
            header: 'Əməliyyatlar',
            accessor: (c: Company) => (
              <div className="actions-cell">
                <Link to={`/companies/${c.id}`}>
                  <Button variant="ghost" size="sm" title="Detallı Baxış">
                    <Eye size={15} strokeWidth={1.75} />
                  </Button>
                </Link>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedVerifyComp(c)}
                  title="Status / Təsdiq"
                >
                  <ShieldAlert size={15} strokeWidth={1.75} />
                  <span>Status</span>
                </Button>
              </div>
            ),
          },
        ]}
      />

      <CompanyVerificationModal
        company={selectedVerifyComp}
        isOpen={!!selectedVerifyComp}
        onClose={() => setSelectedVerifyComp(null)}
        onSuccess={loadCompanies}
      />
    </div>
  );
};
