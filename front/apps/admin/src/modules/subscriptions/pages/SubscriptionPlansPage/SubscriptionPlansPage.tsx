import React, { useCallback, useEffect, useState } from 'react';
import { Button, Badge, ConfirmModal, Spinner } from '@toursales/ui';
import { Plus, Edit3, Trash2, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { PlanModal } from '../../components/PlanModal/PlanModal';
import { AdminPlanItem, subscriptionsAdminApi } from '../../subscriptionsAdminApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './SubscriptionPlansPage.css';

export const SubscriptionPlansPage: React.FC = () => {
  const toast = useAdminToast();
  const [plans, setPlans] = useState<AdminPlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<AdminPlanItem | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AdminPlanItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadPlans = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await subscriptionsAdminApi.getPlans();
      setPlans(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Abunəlik planları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  const confirmDelete = async () => {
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

  return (
    <div className="admin-sub-page">
      <div className="admin-sub-header">
        <div>
          <h1>Abunəlik Planları & Tarif Siyasəti</h1>
          <p>Tərəfdaş agentliklərin aylıq paketləri, daxili/xarici komissiya dərəcələri</p>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            setSelectedPlan(null);
            setIsModalOpen(true);
          }}
        >
          <Plus size={16} strokeWidth={1.75} />
          <span>Yeni Plan Yarat</span>
        </Button>
      </div>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--error-50)', border: '1px solid var(--error-200)', color: 'var(--error-600)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadPlans}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '4rem' }}>
          <Spinner size="lg" />
        </div>
      ) : plans.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-secondary)', backgroundColor: 'var(--bg-surface)', borderRadius: 'var(--radius-xl)', border: '1px solid var(--border-default)' }}>
          Hələ heç bir abunəlik planı yaradılmayıb.
        </div>
      ) : (
        <div className="admin-plans-grid">
          {plans.map((plan) => (
            <div key={plan.id} className="admin-plan-card">
              <div className="admin-plan-head">
                <h3 className="admin-plan-name">{plan.name}</h3>
                {plan.isPopular && <Badge variant="primary">Məşhur</Badge>}
              </div>

              <div className="admin-plan-price">
                {plan.monthlyPrice} AZN <span>/ ay</span>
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
                  <strong>{plan.maxMembers === -1 ? 'Limitsiz' : plan.maxMembers}</strong>
                </div>
                <div className="admin-plan-quota-chip">
                  <span>Promokod</span>
                  <strong>{!plan.canUsePromos || plan.maxPromos === 0 ? 'Bağlı' : plan.maxPromos === -1 ? 'Limitsiz' : plan.maxPromos}</strong>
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
                    setIsModalOpen(true);
                  }}
                  style={{ flex: 1 }}
                >
                  <Edit3 size={14} strokeWidth={1.75} />
                  <span>Redaktə Et</span>
                </Button>

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteTarget(plan)}
                  style={{ color: 'var(--error-600)' }}
                >
                  <Trash2 size={14} strokeWidth={1.75} />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <PlanModal
        plan={selectedPlan}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={loadPlans}
      />

      <ConfirmModal
        isOpen={!!deleteTarget}
        title="Abunəlik Planını Sil"
        message={`"${deleteTarget?.name || ''}" abunəlik planını silmək istədiyinizə əminsiniz?`}
        confirmText="Sil"
        cancelText="Ləğv et"
        variant="danger"
        isLoading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
