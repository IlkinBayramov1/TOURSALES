import React from 'react';
import { Check, Minus } from 'lucide-react';
import { PlanEntitlements, VendorSubscriptionPlan } from '../../vendorFinanceApi';
import './PlanComparisonMatrix.css';

interface PlanComparisonMatrixProps {
  plans?: VendorSubscriptionPlan[];
  currentPlanId?: string | null;
  billingCycle?: 'MONTHLY' | 'YEARLY';
  onSelectPlan?: (planId: string) => void;
  canManageSubscription?: boolean;
}

const getFallbackEntitlements = (plan: VendorSubscriptionPlan): PlanEntitlements => {
  if (plan.entitlements) {
    return {
      ...plan.entitlements,
      yearlyDiscountPercent:
        plan.yearlyDiscountPercent ?? plan.entitlements.yearlyDiscountPercent ?? 20,
      allowInstantPayout:
        plan.allowInstantPayout ?? plan.entitlements.allowInstantPayout ?? false,
    };
  }
  const name = (plan.name || '').toLowerCase();
  const baseTier: PlanEntitlements['tier'] =
    name.includes('korporativ') || name.includes('enterprise')
      ? 'ENTERPRISE'
      : name.includes('biznes') || name.includes('business')
        ? 'BUSINESS'
        : name.includes('pro') || name.includes('peşəkar')
          ? 'PRO'
          : 'STARTER';

  return {
    tier: baseTier,
    adDiscountPercent:
      plan.adDiscountPercent ??
      (baseTier === 'ENTERPRISE' ? 20 : baseTier === 'BUSINESS' ? 15 : baseTier === 'PRO' ? 10 : 0),
    yearlyDiscountPercent: plan.yearlyDiscountPercent ?? 20,
    canUseTenderBoard: plan.canUseTenderBoard ?? baseTier !== 'STARTER',
    canUseYieldAnalytics: plan.canUseYieldAnalytics ?? (baseTier === 'BUSINESS' || baseTier === 'ENTERPRISE' || baseTier === 'PRO'),
    canExportManifest: plan.canExportManifest ?? baseTier !== 'STARTER',
    canExportEQaime: plan.canExportEQaime ?? (baseTier === 'BUSINESS' || baseTier === 'ENTERPRISE'),
    canUseTeamRBAC: plan.canUseTeamRBAC ?? baseTier !== 'STARTER',
    canUsePromos: plan.canUsePromos ?? true,
    allowInstantPayout: plan.allowInstantPayout ?? false,
  };
};

const renderBooleanCell = (allowed: boolean) =>
  allowed ? (
    <span className="matrix-check" title="Mövcuddur">
      <Check size={16} />
    </span>
  ) : (
    <span className="matrix-dash" title="Bu planda dəstəklənmir">
      <Minus size={16} />
    </span>
  );

export const PlanComparisonMatrix: React.FC<PlanComparisonMatrixProps> = ({
  plans = [],
  currentPlanId,
  billingCycle = 'MONTHLY',
  onSelectPlan,
  canManageSubscription = true,
}) => {
  if (!plans || plans.length === 0) {
    return null;
  }

  return (
    <div className="plan-matrix-card">
      <div className="plan-matrix-header">
        <h3>Planların Müqayisə Cədvəli</h3>
        <p>Bütün texniki və kommersiya imkanlarını müqayisə edin və ən uyğun paketi seçin</p>
      </div>

      <div className="plan-matrix-table-wrap">
        <table className="plan-matrix-table">
          <thead>
            <tr>
              <th className="col-feature">Parametr / İmkan</th>
              {plans.map((plan) => {
                const isCurrent = currentPlanId === plan.id;
                const monthly = Number(plan.monthlyPrice ?? 0);
                const yearlyDisc = getFallbackEntitlements(plan).yearlyDiscountPercent ?? 20;
                const displayMonthly =
                  billingCycle === 'YEARLY' && monthly > 0
                    ? Math.round(monthly * (1 - yearlyDisc / 100))
                    : monthly;
                return (
                  <th key={plan.id} className={`col-plan ${isCurrent ? 'active-col' : ''}`}>
                    <div className="matrix-th-name">{plan.name}</div>
                    <div className="matrix-th-price">
                      {monthly > 0
                        ? `${displayMonthly} AZN / ay${billingCycle === 'YEARLY' ? ` (İllik -${yearlyDisc}%)` : ''}`
                        : 'Ödənişsiz (0 AZN)'}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="col-feature font-medium">Daxili / Xarici Komissiya</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  <span className="matrix-text-val">
                    {plan.domesticCommission ?? plan.commissionRate}% / {plan.foreignCommission ?? plan.commissionRate}%
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Aktiv Tur Kvotası</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  <span className="matrix-text-val">
                    {plan.maxTours === -1 ? 'Limitsiz' : `${plan.maxTours} Tur`}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Komanda Kvotası & RBAC</td>
              {plans.map((plan) => {
                const maxMembers = plan.maxMembers ?? (plan.name?.includes('Starter') ? 1 : plan.name?.includes('Pro') ? 5 : -1);
                const canRbac = getFallbackEntitlements(plan).canUseTeamRBAC;
                let label = '';
                if (maxMembers === -1) {
                  label = canRbac ? 'Limitsiz' : 'Limitsiz (RBAC bağlı)';
                } else if (maxMembers <= 1) {
                  label = canRbac ? `${maxMembers} Hesab` : `${maxMembers} Hesab (Tək rəhbər)`;
                } else {
                  label = canRbac ? `${maxMembers} Hesab` : `${maxMembers} Hesab (RBAC bağlı)`;
                }
                return (
                  <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                    <span className="matrix-text-val">{label}</span>
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="col-feature font-medium">Aktiv Promokod Kvotası</td>
              {plans.map((plan) => {
                const canPromos = getFallbackEntitlements(plan).canUsePromos ?? true;
                const maxPromos = canPromos ? (plan.maxPromos ?? 2) : 0;
                return (
                  <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                    {maxPromos === 0 ? (
                      <span className="matrix-dash" title="Bu planda dəstəklənmir">
                        <Minus size={16} />
                      </span>
                    ) : (
                      <span className="matrix-text-val">
                        {maxPromos === -1 ? 'Limitsiz' : `${maxPromos} Promokod`}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="col-feature font-medium">API Açar Kvotası</td>
              {plans.map((plan) => {
                const maxApiKeys = plan.maxApiKeys ?? 0;
                return (
                  <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                    {maxApiKeys === 0 ? (
                      <span className="matrix-dash" title="Bu planda dəstəklənmir">
                        <Minus size={16} />
                      </span>
                    ) : (
                      <span className="matrix-text-val">
                        {maxApiKeys === -1 ? 'Limitsiz' : `${maxApiKeys} Açar`}
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="col-feature font-medium">Reklam Kampaniyası Endirimi</td>
              {plans.map((plan) => {
                const ent = getFallbackEntitlements(plan);
                return (
                  <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                    {ent.adDiscountPercent > 0 ? (
                      <span className="matrix-text-val" style={{ color: '#059669' }}>
                        -{ent.adDiscountPercent}%
                      </span>
                    ) : (
                      <span className="matrix-text-val" style={{ color: '#64748b' }}>
                        0%
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="col-feature font-medium">Tender Masası</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {renderBooleanCell(getFallbackEntitlements(plan).canUseTenderBoard)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">İdarə Paneli Analitikası & Smart Yield</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {renderBooleanCell(getFallbackEntitlements(plan).canUseYieldAnalytics)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Manifest Excel İxracı</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {renderBooleanCell(getFallbackEntitlements(plan).canExportManifest)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Avtomatlaşdırılmış e-Qaimə XML</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {renderBooleanCell(getFallbackEntitlements(plan).canExportEQaime)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Ani Çıxarış</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {renderBooleanCell(Boolean(plan.allowInstantPayout ?? getFallbackEntitlements(plan).allowInstantPayout))}
                </td>
              ))}
            </tr>
          </tbody>
          {canManageSubscription && (
            <tfoot>
              <tr className="matrix-actions-row">
                <td className="col-feature">
                  <span className="matrix-tfoot-label">Paketi Dəyişdir:</span>
                </td>
                {plans.map((plan) => {
                  const isCurrent = currentPlanId === plan.id;
                  return (
                    <td key={plan.id} className={`col-plan ${isCurrent ? 'active-col' : ''}`}>
                      <button
                        type="button"
                        className={`matrix-select-btn ${isCurrent ? 'current' : plan.isPopular ? 'primary' : 'outline'}`}
                        disabled={isCurrent}
                        onClick={() => onSelectPlan?.(plan.id)}
                      >
                        {isCurrent ? 'Hazırkı Plan' : 'Bu Plana Keç'}
                      </button>
                    </td>
                  );
                })}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
