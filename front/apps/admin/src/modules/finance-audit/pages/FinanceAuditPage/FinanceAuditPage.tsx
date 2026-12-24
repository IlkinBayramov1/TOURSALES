import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Badge } from '@toursales/ui';
import { DollarSign, TrendingUp, Scale, CheckCircle2, AlertTriangle, ArrowUpRight, AlertCircle, RefreshCw, ExternalLink } from 'lucide-react';
import { StatCard } from '../../../../shared/components/StatCard/StatCard';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { ProcessPayoutModal } from '../../components/ProcessPayoutModal/ProcessPayoutModal';
import { AdminPayoutItem, AdminTransactionItem, financeAuditApi } from '../../financeAuditApi';
import { PlatformFinancialSummary, LedgerEntry } from '@toursales/types';
import { formatAzDate, formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './FinanceAuditPage.css';

export const FinanceAuditPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'payouts' | 'transactions' | 'ledger'>('payouts');
  const [summary, setSummary] = useState<PlatformFinancialSummary | null>(null);
  const [payouts, setPayouts] = useState<AdminPayoutItem[]>([]);
  const [transactions, setTransactions] = useState<AdminTransactionItem[]>([]);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPayout, setSelectedPayout] = useState<AdminPayoutItem | null>(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [sumData, payData, txData, ledData] = await Promise.all([
        financeAuditApi.getSummary(),
        financeAuditApi.getPayouts(),
        financeAuditApi.getTransactions(),
        financeAuditApi.getLedger(),
      ]);
      setSummary(sumData);
      setPayouts(payData);
      setTransactions(txData);
      setLedger(ledData);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Maliyyə audit məlumatları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="finance-audit-page">
      <div className="audit-header">
        <div>
          <h1>Maliyyə Auditi & Çıxarış Nəzarəti</h1>
          <p>Bütün platforma əməliyyatlarının ikiqat mühasibat uçotu (double-entry ledger) və bank köçürmələri</p>
        </div>

        <div className={`balance-status-badge ${summary?.isLedgerBalanced !== false ? 'balanced' : 'unbalanced'}`}>
          {summary?.isLedgerBalanced !== false ? (
            <>
              <CheckCircle2 size={16} strokeWidth={1.75} />
              <span>Ledger Balansı Dəqiqdir (Balanced)</span>
            </>
          ) : (
            <>
              <AlertTriangle size={16} strokeWidth={1.75} />
              <span>Diqqət: Ledger Balansı Pozulub</span>
            </>
          )}
        </div>
      </div>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--error-50)', border: '1px solid var(--error-200)', color: 'var(--error-600)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadData}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <div className="audit-metrics-grid">
        <StatCard
          title="Ümumi Bilet Dövriyyəsi (Turnover)"
          value={`${(summary?.totalTurnover ?? 0).toLocaleString('az-AZ')} ${summary?.currency || 'AZN'}`}
          icon={<DollarSign size={15} strokeWidth={1.75} />}
          subtext="Müştərilərdən daxil olan ümumi məbləğ"
        />
        <StatCard
          title="Platforma Xalis Komissiyası"
          value={`${(summary?.totalCommissions ?? 0).toLocaleString('az-AZ')} ${summary?.currency || 'AZN'}`}
          icon={<TrendingUp size={15} strokeWidth={1.75} />}
          subtext="Platformanın xalis qazancı"
        />
        <StatCard
          title="Agentliklərə Köçürülən (Payouts)"
          value={`${(summary?.totalPayouts ?? 0).toLocaleString('az-AZ')} ${summary?.currency || 'AZN'}`}
          icon={<ArrowUpRight size={15} strokeWidth={1.75} />}
          subtext="Təsdiqlənmiş bank köçürmələri"
        />
        <StatCard
          title="Gözləyən Çıxarış Sayı"
          value={summary?.pendingPayoutsCount ?? 0}
          icon={<Scale size={15} strokeWidth={1.75} />}
          subtext="Admin təsdiqi gözləyən sorğular"
        />
      </div>

      <div className="audit-tabs">
        <button
          type="button"
          className={`audit-tab-btn ${activeTab === 'payouts' ? 'active' : ''}`}
          onClick={() => setActiveTab('payouts')}
        >
          Pul Çıxarışı Sorğuları ({payouts.length})
        </button>
        <button
          type="button"
          className={`audit-tab-btn ${activeTab === 'transactions' ? 'active' : ''}`}
          onClick={() => setActiveTab('transactions')}
        >
          Ödəniş Əməliyyatları (Transactions) ({transactions.length})
        </button>
        <button
          type="button"
          className={`audit-tab-btn ${activeTab === 'ledger' ? 'active' : ''}`}
          onClick={() => setActiveTab('ledger')}
        >
          Baş Mühasibat (Ledger) ({ledger.length})
        </button>
      </div>

      {activeTab === 'payouts' && (
      <div className="audit-section-card">
        <h3>Agentliklərin Pul Çıxarışı Sorğuları</h3>
        <DataTable
          data={payouts}
          isLoading={loading}
          emptyMessage="Pul çıxarışı sorğusu tapılmadı."
          columns={[
            { header: 'Sorğu ID', accessor: (p: AdminPayoutItem) => `#${String(p.id).slice(0, 8)}` },
            { header: 'Agentlik', accessor: (p: AdminPayoutItem) => p.companyName || p.companyId },
            {
              header: 'Məbləğ',
              accessor: (p: AdminPayoutItem) => (
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  {Number(p.amount ?? 0).toFixed(2)} {p.currency || 'AZN'}
                </span>
              ),
            },
            {
              header: 'Bank Hesabı (IBAN)',
              accessor: (p: AdminPayoutItem) => (
                <span style={{ fontFamily: 'monospace' }}>{p.bankAccount || '-'}</span>
              ),
            },
            {
              header: 'Tarix',
              accessor: (p: AdminPayoutItem) =>
                formatAzDate(p.requestedAt || p.payoutDate || p.createdAt),
            },
            {
              header: 'Status',
              accessor: (p: AdminPayoutItem) => {
                const st = String(p.status || '').toLowerCase();
                const variant =
                  st === 'completed' ? 'success' : st === 'pending' ? 'warning' : 'error';
                const label =
                  st === 'completed'
                    ? 'Ödənilib'
                    : st === 'pending'
                    ? 'Gözləmədə'
                    : 'İmtina';
                return <Badge variant={variant}>{label}</Badge>;
              },
            },
            {
              header: 'Əməliyyat',
              accessor: (p: AdminPayoutItem) => {
                const isPending = String(p.status || '').toLowerCase() === 'pending';
                return isPending ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setSelectedPayout(p)}
                  >
                    Emal Et
                  </Button>
                ) : (
                  <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                    Tamamlanıb
                  </span>
                );
              },
            },
          ]}
        />
      </div>
      )}

      {activeTab === 'transactions' && (
      <div className="audit-section-card">
        <h3>Ödəniş Əməliyyatları (Transactions)</h3>
        <DataTable
          data={transactions}
          isLoading={loading}
          searchPlaceholder="Tranzaksiya ID, rezervasiya ID, şirkət və ya təsvir ilə axtarın..."
          searchField={(t: AdminTransactionItem) =>
            `${t.id} ${t.bookingId || ''} ${t.company?.name || ''} ${t.booking?.passengerName || ''} ${t.booking?.passengerSurname || ''} ${t.type} ${t.provider || ''} ${t.paymentMethod || ''} ${t.description || ''}`
          }
          emptyMessage="Ödəniş əməliyyatı tapılmadı."
          columns={[
            {
              header: 'ID',
              accessor: (t: AdminTransactionItem) => (
                <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{t.id}</span>
              ),
            },
            {
              header: 'Rezervasiya ID',
              accessor: (t: AdminTransactionItem) =>
                t.bookingId ? (
                  <div>
                    <div style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--brand-primary)' }}>
                      #{t.bookingId}
                    </div>
                    {t.booking && (t.booking.passengerName || t.booking.passengerSurname) && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {[t.booking.passengerName, t.booking.passengerSurname].filter(Boolean).join(' ')}
                      </div>
                    )}
                  </div>
                ) : (
                  <span style={{ color: 'var(--text-secondary)' }}>—</span>
                ),
            },
            {
              header: 'Şirkət',
              accessor: (t: AdminTransactionItem) => t.company?.name || t.companyId || '—',
            },
            {
              header: 'Məbləğ',
              accessor: (t: AdminTransactionItem) => (
                <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  {Number(t.amount ?? 0).toFixed(2)} {t.currency || 'AZN'}
                </span>
              ),
            },
            {
              header: 'Komissiya',
              accessor: (t: AdminTransactionItem) => (
                <span style={{ color: 'var(--text-secondary)' }}>
                  {Number(t.commission ?? 0).toFixed(2)} {t.currency || 'AZN'}
                </span>
              ),
            },
            {
              header: 'Xalis Məbləğ',
              accessor: (t: AdminTransactionItem) => (
                <span style={{ fontWeight: 600, color: 'var(--success-600)' }}>
                  {Number(t.netAmount ?? 0).toFixed(2)} {t.currency || 'AZN'}
                </span>
              ),
            },
            {
              header: 'Növ / Metod',
              accessor: (t: AdminTransactionItem) => {
                const txType = String(t.type || '').toUpperCase();
                const typeLabel =
                  txType === 'WALLET_TOPUP'
                    ? 'Balans Artırma'
                    : txType === 'SUBSCRIPTION'
                      ? 'Abunəlik'
                      : t.type;
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', alignItems: 'flex-start' }}>
                    {(txType === 'WALLET_TOPUP' || txType === 'SUBSCRIPTION') ? (
                      <Badge variant={txType === 'WALLET_TOPUP' ? 'info' : 'primary'} size="sm">
                        {typeLabel}
                      </Badge>
                    ) : (
                      <div style={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                        {t.provider || t.paymentMethod || t.type}
                      </div>
                    )}
                    {(t.provider || t.paymentMethod) && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        {txType === 'WALLET_TOPUP' || txType === 'SUBSCRIPTION'
                          ? t.provider || t.paymentMethod
                          : t.type}
                      </div>
                    )}
                  </div>
                );
              },
            },
            {
              header: 'Status',
              accessor: (t: AdminTransactionItem) => {
                const st = String(t.status || '').toLowerCase();
                const variant =
                  st === 'completed' || st === 'paid'
                    ? 'success'
                    : st === 'pending'
                    ? 'warning'
                    : 'error';
                const label =
                  st === 'completed' || st === 'paid'
                    ? 'Tamamlanıb'
                    : st === 'pending'
                    ? 'Gözləmədə'
                    : st === 'cancelled'
                    ? 'Ləğv Edilib'
                    : t.status;
                return <Badge variant={variant}>{label}</Badge>;
              },
            },
            {
              header: 'Tarix',
              accessor: (t: AdminTransactionItem) => formatAzDateTime(t.createdAt),
            },
            {
              header: 'Əməliyyat',
              accessor: (t: AdminTransactionItem) => {
                const st = String(t.status || '').toLowerCase();
                const txType = String(t.type || '').toUpperCase();
                if (st === 'pending' && (txType === 'SUBSCRIPTION' || txType === 'WALLET_TOPUP')) {
                  return (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate('/subscriptions?tab=invoices')}
                    >
                      <span>Qaimələrə Keç</span>
                      <ExternalLink size={13} strokeWidth={1.75} />
                    </Button>
                  );
                }
                return <span style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem' }}>—</span>;
              },
            },
          ]}
        />
      </div>
      )}

      {activeTab === 'ledger' && (
      <div className="audit-section-card">
        <h3>Baş Mühasibat Ledger Qeydləri (Double-Entry Audit)</h3>
        <DataTable
          data={ledger}
          isLoading={loading}
          emptyMessage="Ledger qeydi tapılmadı."
          columns={[
            {
              header: 'Tarix',
              accessor: (l: LedgerEntry) => formatAzDateTime(l.createdAt),
            },
            { header: 'Uçot Hesabı', accessor: 'account' },
            { header: 'Əməliyyat Təsviri', accessor: 'description' },
            {
              header: 'Debet',
              accessor: (l: LedgerEntry) =>
                Number(l.debit ?? 0) > 0 ? (
                  <span style={{ color: 'var(--error-600)', fontWeight: 600 }}>
                    -{Number(l.debit).toFixed(2)} {l.currency || 'AZN'}
                  </span>
                ) : (
                  '-'
                ),
            },
            {
              header: 'Kredit',
              accessor: (l: LedgerEntry) =>
                Number(l.credit ?? 0) > 0 ? (
                  <span style={{ color: 'var(--success-600)', fontWeight: 600 }}>
                    +{Number(l.credit).toFixed(2)} {l.currency || 'AZN'}
                  </span>
                ) : (
                  '-'
                ),
            },
          ]}
        />
      </div>
      )}

      <ProcessPayoutModal
        payout={selectedPayout}
        isOpen={!!selectedPayout}
        onClose={() => setSelectedPayout(null)}
        onSuccess={loadData}
      />
    </div>
  );
};
