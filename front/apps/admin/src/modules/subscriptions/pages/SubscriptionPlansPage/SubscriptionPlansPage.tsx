import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Badge, ConfirmModal, Modal, Spinner, resolveMediaUrl } from '@toursales/ui';
import {
  Plus,
  Edit3,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Archive,
  RotateCcw,
  Users,
  FileText,
  Eye,
  Check,
  XCircle,
  ArrowUpDown,
  Zap,
  ExternalLink,
  Search,
  Building2,
} from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { PlanModal } from '../../components/PlanModal/PlanModal';
import {
  AdminInvoicesCounts,
  AdminPlanItem,
  AdminSubscriberItem,
  AdminSubscriptionInvoice,
  subscriptionsAdminApi,
} from '../../subscriptionsAdminApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDate, formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './SubscriptionPlansPage.css';

type HubTab = 'plans' | 'invoices' | 'subscribers';
type PlanStatusFilter = 'ALL' | 'ACTIVE' | 'ARCHIVED';
type InvoiceStatusFilter = 'ALL' | 'Pending' | 'Paid' | 'Rejected';
type InvoiceTypeFilter = 'ALL' | 'SUBSCRIPTION' | 'WALLET_TOPUP';

function resolveTabParam(raw: string | null): HubTab {
  if (raw === 'invoices') return 'invoices';
  if (raw === 'subscribers') return 'subscribers';
  return 'plans';
}

function isPdfUrl(url: string): boolean {
  return /\.pdf(\?|#|$)/i.test(url);
}

export const SubscriptionPlansPage: React.FC = () => {
  const toast = useAdminToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = resolveTabParam(searchParams.get('tab'));

  // Plans state
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [plansLoading, setPlansLoading] = useState(true);
  const [plansError, setPlansError] = useState<string | null>(null);
  const [planFilter, setPlanFilter] = useState<PlanStatusFilter>('ALL');
  const [selectedPlan, setSelectedPlan] = useState<AdminPlanItem | null>(null);
  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [togglingPlanId, setTogglingPlanId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminPlanItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Invoices state
  const [invoices, setInvoices] = useState<AdminSubscriptionInvoice[]>([]);
  const [invoiceCounts, setInvoiceCounts] = useState<AdminInvoicesCounts>({
    pending: 0,
    paid: 0,
    rejected: 0,
    total: 0,
  });
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [invoicesError, setInvoicesError] = useState<string | null>(null);
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<InvoiceStatusFilter>('ALL');
  const [invoiceTypeFilter, setInvoiceTypeFilter] = useState<InvoiceTypeFilter>('ALL');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceCompanyFilter, setInvoiceCompanyFilter] = useState<string>('');

  // Proof viewer, confirm & reject modals
  const [proofInvoice, setProofInvoice] = useState<AdminSubscriptionInvoice | null>(null);
  const [confirmInvoiceTarget, setConfirmInvoiceTarget] = useState<AdminSubscriptionInvoice | null>(null);
  const [confirmingInvoice, setConfirmingInvoice] = useState(false);
  const [rejectInvoiceTarget, setRejectInvoiceTarget] = useState<AdminSubscriptionInvoice | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingInvoice, setRejectingInvoice] = useState(false);

  // Subscribers state
  const [subscribers, setSubscribers] = useState<AdminSubscriberItem[]>([]);
  const [subscribersLoading, setSubscribersLoading] = useState(false);
  const [subscribersError, setSubscribersError] = useState<string | null>(null);

  // Assign plan modal state
  const [assignTarget, setAssignTarget] = useState<AdminSubscriberItem | null>(null);
  const [assignPlanId, setAssignPlanId] = useState<string>('');
  const [assignBillingCycle, setAssignBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [assignReason, setAssignReason] = useState('');
  const [assigningPlan, setAssigningPlan] = useState(false);

  const handleTabChange = (tab: HubTab) => {
    const next = new URLSearchParams(searchParams);
    if (tab === 'plans') {
      next.delete('tab');
    } else {
      next.set('tab', tab);
    }
    setSearchParams(next, { replace: true });
  };

  const loadPlans = useCallback(async () => {
    try {
      setPlansLoading(true);
      setPlansError(null);
      const data = await subscriptionsAdminApi.getPlans(true);
      setPlans(data);
    } catch (err: unknown) {
      setPlansError(getApiErrorMessage(err, 'Abunəlik planları yüklənmədi.'));
    } finally {
      setPlansLoading(false);
    }
  }, []);

  const loadInvoices = useCallback(async () => {
    try {
      setInvoicesLoading(true);
      setInvoicesError(null);
      const data = await subscriptionsAdminApi.getInvoices({
        status: invoiceStatusFilter,
        type: invoiceTypeFilter,
        search: invoiceSearch,
        companyId: invoiceCompanyFilter || undefined,
      });
      setInvoices(data.invoices);
      setInvoiceCounts(data.counts);
    } catch (err: unknown) {
      setInvoicesError(getApiErrorMessage(err, 'Qaimələr siyahısı yüklənmədi.'));
    } finally {
      setInvoicesLoading(false);
    }
  }, [invoiceStatusFilter, invoiceTypeFilter, invoiceSearch, invoiceCompanyFilter]);

  const loadPendingBadgeCount = useCallback(async () => {
    try {
      const data = await subscriptionsAdminApi.getInvoices({});
      setInvoiceCounts(data.counts);
    } catch {
      // Non-blocking badge count fetch
    }
  }, []);

  const loadSubscribers = useCallback(async () => {
    try {
      setSubscribersLoading(true);
      setSubscribersError(null);
      const data = await subscriptionsAdminApi.getSubscribers();
      setSubscribers(data);
    } catch (err: unknown) {
      setSubscribersError(getApiErrorMessage(err, 'Abunəçi şirkətlər yüklənmədi.'));
    } finally {
      setSubscribersLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
    loadPendingBadgeCount();
  }, [loadPlans, loadPendingBadgeCount]);

  useEffect(() => {
    if (activeTab === 'invoices') {
      const timer = setTimeout(() => {
        loadInvoices();
      }, invoiceSearch ? 250 : 0);
      return () => clearTimeout(timer);
    }
    if (activeTab === 'subscribers') {
      loadSubscribers();
    }
  }, [activeTab, invoiceSearch, loadInvoices, loadSubscribers]);

  const filteredPlans = useMemo(() => {
    return plans.filter((p) => {
      if (planFilter === 'ACTIVE') return p.isActive;
      if (planFilter === 'ARCHIVED') return !p.isActive;
      return true;
    });
  }, [plans, planFilter]);

  const planCounts = useMemo(() => {
    const active = plans.filter((p) => p.isActive).length;
    const archived = plans.length - active;
    return { all: plans.length, active, archived };
  }, [plans]);

  const handleTogglePlanActive = async (plan: AdminPlanItem) => {
    try {
      setTogglingPlanId(plan.id);
      const nextActive = !plan.isActive;
      await subscriptionsAdminApi.togglePlanActive(plan.id, nextActive);
      toast.success(
        nextActive
          ? `"${plan.name}" planı yenidən aktivləşdirildi.`
          : `"${plan.name}" planı arxivləşdirildi.`
      );
      loadPlans();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Plan statusu dəyişdirilmədi.'));
    } finally {
      setTogglingPlanId(null);
    }
  };

  const confirmDeletePlan = async () => {
    if (!deleteTarget) return;
    try {
      setDeleting(true);
      await subscriptionsAdminApi.deletePlan(deleteTarget.id);
      toast.success(`"${deleteTarget.name}" planı silindi.`);
      setDeleteTarget(null);
      loadPlans();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Plan silinərkən xəta baş verdi.'));
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmInvoice = async () => {
    if (!confirmInvoiceTarget) return;
    try {
      setConfirmingInvoice(true);
      await subscriptionsAdminApi.confirmInvoice(confirmInvoiceTarget.id);
      toast.success(
        `Qaimə ${confirmInvoiceTarget.invoiceNumber} təsdiqləndi.`
      );
      setConfirmInvoiceTarget(null);
      await Promise.all([loadInvoices(), loadPlans(), loadSubscribers()]);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Qaimə təsdiqlənərkən xəta baş verdi.'));
    } finally {
      setConfirmingInvoice(false);
    }
  };

  const handleRejectInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectInvoiceTarget) return;
    const reason = rejectReason.trim();
    if (!reason) {
      toast.error('Rədd etmə səbəbini daxil edin.');
      return;
    }
    try {
      setRejectingInvoice(true);
      await subscriptionsAdminApi.rejectInvoice(rejectInvoiceTarget.id, reason);
      toast.success(`Qaimə ${rejectInvoiceTarget.invoiceNumber} rədd edildi.`);
      setRejectInvoiceTarget(null);
      setRejectReason('');
      await Promise.all([loadInvoices(), loadSubscribers()]);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Qaimə rədd edilərkən xəta baş verdi.'));
    } finally {
      setRejectingInvoice(false);
    }
  };

  const openAssignModal = (subscriber: AdminSubscriberItem) => {
    setAssignTarget(subscriber);
    const defaultPlan =
      subscriber.planId ||
      plans.find((p) => p.isActive)?.id ||
      plans[0]?.id ||
      '';
    setAssignPlanId(defaultPlan);
    setAssignBillingCycle(
      String(subscriber.billingCycle || '').toUpperCase() === 'YEARLY' ? 'YEARLY' : 'MONTHLY'
    );
    setAssignReason('');
  };

  const handleAssignPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget) return;
    try {
      setAssigningPlan(true);
      await subscriptionsAdminApi.assignCompanyPlan({
        companyId: assignTarget.companyId,
        planId: assignPlanId || null,
        billingCycle: assignBillingCycle,
        reason: assignReason.trim() || undefined,
      });
      toast.success(`"${assignTarget.companyName}" şirkətinə plan təyin edildi.`);
      setAssignTarget(null);
      await Promise.all([loadSubscribers(), loadPlans()]);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Plan təyin edilərkən xəta baş verdi.'));
    } finally {
      setAssigningPlan(false);
    }
  };

  const resolvedProofUrl = proofInvoice?.proofUrl ? resolveMediaUrl(proofInvoice.proofUrl) : '';

  return (
    <div className="admin-sub-page">
      <div className="admin-sub-header">
        <div>
          <h1>Abunəlik Planları, Qaimələr & Şirkətlər</h1>
          <p>Tarif siyasətini, B2B ödəniş təsdiqlərini və şirkətlərin aktiv abunəliklərini idarə edin</p>
        </div>
        <div className="admin-sub-header-actions">
          <Button
            variant="secondary"
            onClick={() => {
              if (activeTab === 'plans') loadPlans();
              else if (activeTab === 'invoices') loadInvoices();
              else loadSubscribers();
            }}
          >
            <RefreshCw size={15} strokeWidth={1.75} />
            <span>Yenilə</span>
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setSelectedPlan(null);
              setIsPlanModalOpen(true);
            }}
          >
            <Plus size={16} strokeWidth={1.75} />
            <span>Yeni Plan Yarat</span>
          </Button>
        </div>
      </div>

      {/* 3-Tab Hub Navigation */}
      <div className="admin-sub-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'plans'}
          className={`admin-sub-tab-btn ${activeTab === 'plans' ? 'active' : ''}`}
          onClick={() => handleTabChange('plans')}
        >
          <span>Tarif Planları ({plans.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'invoices'}
          className={`admin-sub-tab-btn ${activeTab === 'invoices' ? 'active' : ''}`}
          onClick={() => handleTabChange('invoices')}
        >
          <FileText size={15} />
          <span>Qaimələr & Ödəniş Təsdiqi</span>
          {invoiceCounts.pending > 0 && (
            <span className="admin-sub-pending-badge">{invoiceCounts.pending}</span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'subscribers'}
          className={`admin-sub-tab-btn ${activeTab === 'subscribers' ? 'active' : ''}`}
          onClick={() => handleTabChange('subscribers')}
        >
          <Building2 size={15} />
          <span>Abunəçi Şirkətlər{subscribers.length > 0 ? ` (${subscribers.length})` : ''}</span>
        </button>
      </div>

      {/* TAB 1: TARIF PLANLARI */}
      {activeTab === 'plans' && (
        <>
          <div className="admin-sub-toolbar">
            <div className="admin-sub-filter-pills">
              <button
                type="button"
                className={`admin-sub-pill ${planFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setPlanFilter('ALL')}
              >
                Hamısı ({planCounts.all})
              </button>
              <button
                type="button"
                className={`admin-sub-pill ${planFilter === 'ACTIVE' ? 'active' : ''}`}
                onClick={() => setPlanFilter('ACTIVE')}
              >
                Aktiv ({planCounts.active})
              </button>
              <button
                type="button"
                className={`admin-sub-pill ${planFilter === 'ARCHIVED' ? 'active' : ''}`}
                onClick={() => setPlanFilter('ARCHIVED')}
              >
                Arxiv ({planCounts.archived})
              </button>
            </div>
          </div>

          {plansError && (
            <div className="admin-sub-error-banner">
              <span>
                <AlertCircle size={18} strokeWidth={1.75} />
                {plansError}
              </span>
              <Button variant="secondary" size="sm" onClick={loadPlans}>
                <RefreshCw size={14} strokeWidth={1.75} />
                Yenidən cəhd et
              </Button>
            </div>
          )}

          {plansLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
              <Spinner size="lg" />
            </div>
          ) : filteredPlans.length === 0 ? (
            <div className="admin-sub-empty-card">
              {planFilter === 'ALL'
                ? 'Hələ heç bir abunəlik planı yaradılmayıb.'
                : 'Seçilmiş filtrə uyğun plan tapılmadı.'}
            </div>
          ) : (
            <div className="admin-plans-grid">
              {filteredPlans.map((plan) => (
                <div
                  key={plan.id}
                  className={`admin-plan-card ${!plan.isActive ? 'is-archived' : ''}`}
                >
                  <div className="admin-plan-head">
                    <div>
                      <div className="admin-plan-meta-row">
                        <span className="admin-plan-order-pill">
                          <ArrowUpDown size={11} />
                          Sıra #{plan.sortOrder}
                        </span>
                        <Badge variant={plan.isActive ? 'success' : 'neutral'} size="sm">
                          {plan.isActive ? 'Aktiv' : 'Arxiv'}
                        </Badge>
                        {plan.isPopular && <Badge variant="primary" size="sm">Məşhur</Badge>}
                      </div>
                      <h3 className="admin-plan-name">{plan.name}</h3>
                    </div>

                    <div className="admin-plan-subs-badge" title="Aktiv abunəçi şirkət sayı">
                      <Users size={13} />
                      <span>{plan.activeSubscribersCount}</span>
                    </div>
                  </div>

                  {plan.description && (
                    <p className="admin-plan-description">{plan.description}</p>
                  )}

                  <div className="admin-plan-price">
                    {plan.monthlyPrice} AZN <span>/ ay</span>
                    {plan.monthlyPrice > 0 && plan.yearlyDiscountPercent > 0 && (
                      <span className="admin-plan-yearly-note">
                        (İllik -{plan.yearlyDiscountPercent}%)
                      </span>
                    )}
                  </div>

                  <div className="admin-plan-rates">
                    <div>Daxili Komissiya: <strong>{plan.domesticCommission}%</strong></div>
                    <div>Xarici Komissiya: <strong>{plan.foreignCommission}%</strong></div>
                  </div>

                  <div className="admin-plan-quotas-grid">
                    <div className="admin-plan-quota-chip">
                      <span>Tur</span>
                      <strong>{plan.maxTours === -1 ? 'Limitsiz' : plan.maxTours}</strong>
                    </div>
                    <div className="admin-plan-quota-chip">
                      <span>İşçi</span>
                      <strong>
                        {!plan.canUseTeamRBAC
                          ? '1 (Rəhbər)'
                          : plan.maxMembers === -1
                            ? 'Limitsiz'
                            : plan.maxMembers}
                      </strong>
                    </div>
                    <div className="admin-plan-quota-chip">
                      <span>Promokod</span>
                      <strong>
                        {!plan.canUsePromos || plan.maxPromos === 0
                          ? 'Bağlı'
                          : plan.maxPromos === -1
                            ? 'Limitsiz'
                            : plan.maxPromos}
                      </strong>
                    </div>
                    <div className="admin-plan-quota-chip">
                      <span>API / Reklam</span>
                      <strong>
                        {plan.maxApiKeys === -1 ? '∞' : plan.maxApiKeys} / -{plan.adDiscountPercent}%
                      </strong>
                    </div>
                  </div>

                  <div className="admin-plan-perms-row">
                    <span className={`admin-perm-pill ${plan.canUseTeamRBAC ? 'on' : 'off'}`}>RBAC</span>
                    <span className={`admin-perm-pill ${plan.canUsePromos ? 'on' : 'off'}`}>Promokod</span>
                    <span className={`admin-perm-pill ${plan.canUseTenderBoard ? 'on' : 'off'}`}>Tender</span>
                    <span className={`admin-perm-pill ${plan.canUseYieldAnalytics ? 'on' : 'off'}`}>Yield</span>
                    <span className={`admin-perm-pill ${plan.canExportManifest ? 'on' : 'off'}`}>Manifest</span>
                    <span className={`admin-perm-pill ${plan.canExportEQaime ? 'on' : 'off'}`}>e-Qaimə</span>
                    <span className={`admin-perm-pill ${plan.allowInstantPayout ? 'on instant' : 'off'}`}>
                      {plan.allowInstantPayout && <Zap size={10} />}
                      Instant Payout
                    </span>
                  </div>

                  <ul className="admin-plan-feats">
                    {plan.features.map((f, i) => (
                      <li key={i}>
                        <CheckCircle2 size={14} strokeWidth={1.75} color="var(--success-600)" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="admin-plan-actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setSelectedPlan(plan);
                        setIsPlanModalOpen(true);
                      }}
                      style={{ flex: 1 }}
                    >
                      <Edit3 size={14} strokeWidth={1.75} />
                      <span>Redaktə Et</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      isLoading={togglingPlanId === plan.id}
                      onClick={() => handleTogglePlanActive(plan)}
                      title={plan.isActive ? 'Planı arxivləşdir' : 'Planı aktivləşdir'}
                    >
                      {plan.isActive ? <Archive size={14} strokeWidth={1.75} /> : <RotateCcw size={14} strokeWidth={1.75} />}
                      <span>{plan.isActive ? 'Arxivlə' : 'Aktivləşdir'}</span>
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(plan)}
                      style={{ color: 'var(--error-600)' }}
                      title="Planı sil"
                    >
                      <Trash2 size={14} strokeWidth={1.75} />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 2: QAİMƏLƏR & ÖDƏNİŞ TƏSDİQİ */}
      {activeTab === 'invoices' && (
        <div className="admin-sub-section">
          <div className="admin-sub-invoices-toolbar">
            <div className="admin-sub-filter-pills">
              <button
                type="button"
                className={`admin-sub-pill ${invoiceStatusFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setInvoiceStatusFilter('ALL')}
              >
                Hamısı ({invoiceCounts.total})
              </button>
              <button
                type="button"
                className={`admin-sub-pill warning ${invoiceStatusFilter === 'Pending' ? 'active' : ''}`}
                onClick={() => setInvoiceStatusFilter('Pending')}
              >
                Gözləmədə ({invoiceCounts.pending})
              </button>
              <button
                type="button"
                className={`admin-sub-pill success ${invoiceStatusFilter === 'Paid' ? 'active' : ''}`}
                onClick={() => setInvoiceStatusFilter('Paid')}
              >
                Təsdiqlənib ({invoiceCounts.paid})
              </button>
              <button
                type="button"
                className={`admin-sub-pill danger ${invoiceStatusFilter === 'Rejected' ? 'active' : ''}`}
                onClick={() => setInvoiceStatusFilter('Rejected')}
              >
                Rədd Edilib ({invoiceCounts.rejected})
              </button>
            </div>

            <div className="admin-sub-invoices-controls">
              <select
                className="admin-sub-select"
                value={invoiceTypeFilter}
                onChange={(e) => setInvoiceTypeFilter(e.target.value as InvoiceTypeFilter)}
                aria-label="Qaimə növü"
              >
                <option value="ALL">Bütün Növlər</option>
                <option value="SUBSCRIPTION">Abunəlik</option>
                <option value="WALLET_TOPUP">Balans Artırma</option>
              </select>

              <div className="admin-sub-search-wrap">
                <Search size={15} />
                <input
                  type="text"
                  placeholder="Qaimə №, şirkət, VÖEN, referans..."
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                />
              </div>

              {invoiceCompanyFilter && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setInvoiceCompanyFilter('')}
                >
                  Şirkət filtrini sıfırla
                </Button>
              )}
            </div>
          </div>

          {invoicesError && (
            <div className="admin-sub-error-banner">
              <span>
                <AlertCircle size={18} strokeWidth={1.75} />
                {invoicesError}
              </span>
              <Button variant="secondary" size="sm" onClick={loadInvoices}>
                <RefreshCw size={14} strokeWidth={1.75} />
                Yenidən cəhd et
              </Button>
            </div>
          )}

          <DataTable
            data={invoices}
            isLoading={invoicesLoading}
            emptyMessage="Filtrə uyğun B2B qaimə və ya ödəniş tapılmadı."
            columns={[
              {
                header: 'Qaimə №',
                accessor: (inv: AdminSubscriptionInvoice) => (
                  <div>
                    <div style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--color-text-primary)' }}>
                      {inv.invoiceNumber}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', fontFamily: 'monospace' }}>
                      {inv.id}
                    </div>
                  </div>
                ),
              },
              {
                header: 'Şirkət',
                accessor: (inv: AdminSubscriptionInvoice) => (
                  <div>
                    <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{inv.companyName}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                      {inv.companyVoen ? `VÖEN: ${inv.companyVoen}` : inv.companyId}
                    </div>
                  </div>
                ),
              },
              {
                header: 'Növ',
                accessor: (inv: AdminSubscriptionInvoice) => {
                  const isTopup = String(inv.type).toUpperCase() === 'WALLET_TOPUP';
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', alignItems: 'flex-start' }}>
                      <Badge variant={isTopup ? 'gold' : 'primary'} size="sm">
                        {isTopup ? 'Balans Artırma' : 'Abunəlik'}
                      </Badge>
                      <span style={{ fontSize: '0.74rem', color: 'var(--color-text-secondary)' }}>
                        {inv.paymentMethod}
                      </span>
                    </div>
                  );
                },
              },
              {
                header: 'Plan',
                accessor: (inv: AdminSubscriptionInvoice) => {
                  const isTopup = String(inv.type).toUpperCase() === 'WALLET_TOPUP';
                  if (isTopup) {
                    return <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.8125rem' }}>Cüzdan Balansı</span>;
                  }
                  return (
                    <div>
                      <div style={{ fontWeight: 600 }}>{inv.planName || '—'}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                        {String(inv.billingCycle).toUpperCase() === 'YEARLY' ? 'İllik' : 'Aylıq'}
                      </div>
                    </div>
                  );
                },
              },
              {
                header: 'Məbləğ',
                accessor: (inv: AdminSubscriptionInvoice) => (
                  <span style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>
                    {inv.amount.toFixed(2)} {inv.currency || 'AZN'}
                  </span>
                ),
              },
              {
                header: 'Qəbz',
                accessor: (inv: AdminSubscriptionInvoice) => (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-start' }}>
                    {inv.proofUrl ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setProofInvoice(inv)}
                      >
                        <Eye size={13} />
                        <span>Qəbzi Gör</span>
                      </Button>
                    ) : (
                      <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                        Qəbz yoxdur
                      </span>
                    )}
                    {inv.paymentReference && (
                      <span style={{ fontSize: '0.72rem', fontFamily: 'monospace', color: 'var(--color-text-secondary)' }}>
                        Ref: {inv.paymentReference}
                      </span>
                    )}
                  </div>
                ),
              },
              {
                header: 'Tarix',
                accessor: (inv: AdminSubscriptionInvoice) => formatAzDateTime(inv.paymentDate),
              },
              {
                header: 'Status',
                accessor: (inv: AdminSubscriptionInvoice) => {
                  const st = String(inv.status || '').toLowerCase();
                  if (st === 'paid') return <Badge variant="success">Təsdiqlənib</Badge>;
                  if (st === 'pending') return <Badge variant="warning">Gözləmədə</Badge>;
                  if (st === 'rejected') {
                    return (
                      <div>
                        <Badge variant="error">Rədd Edilib</Badge>
                        {inv.rejectedReason && (
                          <div style={{ fontSize: '0.72rem', color: '#b91c1c', marginTop: '0.2rem', maxWidth: '170px' }}>
                            {inv.rejectedReason}
                          </div>
                        )}
                      </div>
                    );
                  }
                  if (st === 'overdue') return <Badge variant="error">Gecikib</Badge>;
                  return <Badge variant="neutral">{inv.status}</Badge>;
                },
              },
              {
                header: 'Əməliyyat',
                accessor: (inv: AdminSubscriptionInvoice) => {
                  const st = String(inv.status || '').toLowerCase();
                  if (st === 'pending' || st === 'overdue') {
                    return (
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setConfirmInvoiceTarget(inv)}
                        >
                          <Check size={13} />
                          <span>Təsdiqlə</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setRejectInvoiceTarget(inv);
                            setRejectReason('');
                          }}
                        >
                          <XCircle size={13} />
                          <span>Rədd Et</span>
                        </Button>
                      </div>
                    );
                  }
                  return (
                    <span style={{ fontSize: '0.78rem', color: 'var(--color-text-secondary)' }}>
                      {inv.approvedBy ? `Təsdiq: ${inv.approvedBy}` : 'Tamamlanıb'}
                    </span>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {/* TAB 3: ABUNƏÇİ ŞİRKƏTLƏR */}
      {activeTab === 'subscribers' && (
        <div className="admin-sub-section">
          {subscribersError && (
            <div className="admin-sub-error-banner">
              <span>
                <AlertCircle size={18} strokeWidth={1.75} />
                {subscribersError}
              </span>
              <Button variant="secondary" size="sm" onClick={loadSubscribers}>
                <RefreshCw size={14} strokeWidth={1.75} />
                Yenidən cəhd et
              </Button>
            </div>
          )}

          <DataTable
            data={subscribers}
            isLoading={subscribersLoading}
            searchPlaceholder="Şirkət adı, VÖEN və ya plan ilə axtarın..."
            searchField={(s: AdminSubscriberItem) =>
              `${s.companyName} ${s.companyId} ${s.voen || ''} ${s.planName} ${s.email || ''}`
            }
            emptyMessage="Aktiv şirkət tapılmadı."
            columns={[
              {
                header: 'Şirkət',
                accessor: (s: AdminSubscriberItem) => (
                  <div>
                    <div style={{ fontWeight: 700, color: 'var(--color-text-primary)' }}>{s.companyName}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                      {s.voen ? `VÖEN: ${s.voen}` : s.companyId}
                    </div>
                  </div>
                ),
              },
              {
                header: 'Aktiv Plan',
                accessor: (s: AdminSubscriberItem) => (
                  <Badge variant={s.planId ? 'primary' : 'neutral'}>
                    {s.planName || 'Starter'}
                  </Badge>
                ),
              },
              {
                header: 'Dövr & Növbəti Ödəniş',
                accessor: (s: AdminSubscriberItem) => (
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                      {String(s.billingCycle).toUpperCase() === 'YEARLY' ? 'İllik' : 'Aylıq'}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>
                      {s.nextBillingDate ? formatAzDate(s.nextBillingDate) : 'Təyin edilməyib'}
                    </div>
                  </div>
                ),
              },
              {
                header: 'Balans',
                accessor: (s: AdminSubscriberItem) => (
                  <div>
                    <div style={{ fontWeight: 700, color: '#047857' }}>
                      {s.availableBalance.toFixed(2)} AZN
                    </div>
                    {s.frozenBalance > 0 && (
                      <div style={{ fontSize: '0.74rem', color: '#b45309' }}>
                        Dondurulmuş: {s.frozenBalance.toFixed(2)} AZN
                      </div>
                    )}
                  </div>
                ),
              },
              {
                header: 'Gözləyən Qaimə',
                accessor: (s: AdminSubscriberItem) =>
                  s.pendingInvoicesCount > 0 ? (
                    <button
                      type="button"
                      className="admin-sub-pending-link"
                      onClick={() => {
                        setInvoiceCompanyFilter(s.companyId);
                        setInvoiceStatusFilter('Pending');
                        handleTabChange('invoices');
                      }}
                    >
                      <Badge variant="warning">{s.pendingInvoicesCount} gözləyir</Badge>
                    </button>
                  ) : (
                    <span style={{ color: 'var(--color-text-secondary)', fontSize: '0.8125rem' }}>0</span>
                  ),
              },
              {
                header: 'Əməliyyat',
                accessor: (s: AdminSubscriberItem) => (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openAssignModal(s)}
                  >
                    Plan Təyin Et
                  </Button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* Plan Create / Edit Modal */}
      <PlanModal
        plan={selectedPlan}
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        onSuccess={loadPlans}
      />

      {/* Delete Plan Confirm Modal */}
      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Abunəlik Planını Sil"
        message={`"${deleteTarget?.name || ''}" abunəlik planını silmək istədiyinizə əminsiniz?`}
        confirmText="Sil"
        cancelText="Ləğv et"
        variant="danger"
        isLoading={deleting}
        onConfirm={confirmDeletePlan}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Confirm Invoice Payment Modal */}
      <ConfirmModal
        isOpen={!!confirmInvoiceTarget}
        title="Ödənişi Təsdiqlə"
        message={
          confirmInvoiceTarget
            ? `${confirmInvoiceTarget.companyName} şirkətinin ${confirmInvoiceTarget.invoiceNumber} nömrəli (${confirmInvoiceTarget.amount.toFixed(2)} ${confirmInvoiceTarget.currency || 'AZN'}) ${
                String(confirmInvoiceTarget.type).toUpperCase() === 'WALLET_TOPUP'
                  ? 'balans artırma'
                  : 'abunəlik'
              } ödənişini təsdiqləmək istədiyinizə əminsiniz?`
            : ''
        }
        confirmText="Təsdiqlə"
        cancelText="Ləğv et"
        variant="primary"
        isLoading={confirmingInvoice}
        onConfirm={handleConfirmInvoice}
        onCancel={() => setConfirmInvoiceTarget(null)}
      />

      {/* Proof Preview Modal */}
      <Modal
        isOpen={!!proofInvoice}
        onClose={() => setProofInvoice(null)}
        title={`Ödəniş Qəbzi — ${proofInvoice?.invoiceNumber || ''}`}
        size="lg"
        footer={
          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
            {resolvedProofUrl ? (
              <a
                href={resolvedProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="admin-sub-external-link"
              >
                <ExternalLink size={14} />
                <span>Yeni pəncərədə aç</span>
              </a>
            ) : <span />}
            <Button variant="secondary" onClick={() => setProofInvoice(null)}>
              Bağla
            </Button>
          </div>
        }
      >
        {proofInvoice && (
          <div className="admin-proof-modal-body">
            <div className="admin-proof-meta">
              <div><strong>Şirkət:</strong> {proofInvoice.companyName}</div>
              <div><strong>Məbləğ:</strong> {proofInvoice.amount.toFixed(2)} {proofInvoice.currency || 'AZN'}</div>
              {proofInvoice.paymentReference && (
                <div><strong>Referans №:</strong> <code>{proofInvoice.paymentReference}</code></div>
              )}
            </div>
            {resolvedProofUrl ? (
              isPdfUrl(resolvedProofUrl) ? (
                <iframe
                  src={resolvedProofUrl}
                  title="Ödəniş Qəbzi PDF"
                  className="admin-proof-pdf-frame"
                />
              ) : (
                <img
                  src={resolvedProofUrl}
                  alt={`Qəbz ${proofInvoice.invoiceNumber}`}
                  className="admin-proof-image"
                />
              )
            ) : (
              <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
                Qəbz faylı tapılmadı.
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Reject Invoice Reason Modal */}
      <Modal
        isOpen={!!rejectInvoiceTarget}
        onClose={() => !rejectingInvoice && setRejectInvoiceTarget(null)}
        title={`Ödənişi Rədd Et — ${rejectInvoiceTarget?.invoiceNumber || ''}`}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              type="button"
              onClick={() => setRejectInvoiceTarget(null)}
              disabled={rejectingInvoice}
            >
              Ləğv et
            </Button>
            <Button
              variant="danger"
              type="submit"
              form="reject-invoice-form"
              isLoading={rejectingInvoice}
            >
              Rədd Et
            </Button>
          </>
        }
      >
        <form id="reject-invoice-form" onSubmit={handleRejectInvoice} className="admin-sub-modal-form">
          <p className="admin-sub-modal-desc">
            <strong>{rejectInvoiceTarget?.companyName}</strong> şirkətinin{' '}
            <strong>{rejectInvoiceTarget?.amount.toFixed(2)} AZN</strong> məbləğindəki ödənişini nə üçün rədd etdiyinizi qeyd edin.
          </p>
          <div className="admin-sub-form-group">
            <label>Rədd Edilmə Səbəbi</label>
            <textarea
              rows={3}
              required
              placeholder="Məs: Bank çıxarışında ödəniş məbləği uyğun gəlmir / qəbz oxunmur..."
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
        </form>
      </Modal>

      {/* Assign Plan Modal */}
      <Modal
        isOpen={!!assignTarget}
        onClose={() => !assigningPlan && setAssignTarget(null)}
        title={`Plan Təyin Et — ${assignTarget?.companyName || ''}`}
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              type="button"
              onClick={() => setAssignTarget(null)}
              disabled={assigningPlan}
            >
              Ləğv et
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="assign-plan-form"
              isLoading={assigningPlan}
            >
              Planı Təyin Et
            </Button>
          </>
        }
      >
        <form id="assign-plan-form" onSubmit={handleAssignPlanSubmit} className="admin-sub-modal-form">
          <div className="admin-assign-current-box">
            <span>Cari Plan:</span>
            <strong>{assignTarget?.planName || 'Starter'}</strong>
          </div>

          <div className="admin-sub-form-group">
            <label>Yeni Abunəlik Planı</label>
            <select
              value={assignPlanId}
              onChange={(e) => setAssignPlanId(e.target.value)}
            >
              <option value="">Starter (Plansız / Pulsuz)</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {p.monthlyPrice} AZN/ay{!p.isActive ? ' (Arxiv)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="admin-sub-form-group">
            <label>Ödəniş Dövrü</label>
            <select
              value={assignBillingCycle}
              onChange={(e) => setAssignBillingCycle(e.target.value as 'MONTHLY' | 'YEARLY')}
            >
              <option value="MONTHLY">Aylıq (MONTHLY)</option>
              <option value="YEARLY">İllik (YEARLY)</option>
            </select>
          </div>

          <div className="admin-sub-form-group" style={{ marginBottom: 0 }}>
            <label>Admin Qeydi / Səbəb (opsional)</label>
            <textarea
              rows={2}
              placeholder="Məs: VIP tərəfdaşlıq razılaşması əsasında manual aktivasiya..."
              value={assignReason}
              onChange={(e) => setAssignReason(e.target.value)}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
