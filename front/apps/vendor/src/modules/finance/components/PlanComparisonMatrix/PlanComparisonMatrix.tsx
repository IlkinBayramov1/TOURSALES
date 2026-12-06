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
  if (plan.entitlements) return plan.entitlements;
  const name = (plan.name || '').toLowerCase();
  if (name.includes('korporativ') || name.includes('enterprise')) {
    return {
      tier: 'ENTERPRISE',
      adDiscountPercent: 20,
      canUseTenderBoard: true,
      canUseYieldAnalytics: true,
      canExportManifest: true,
      canExportEQaime: true,
      canUseTeamRBAC: true,
    };
  }
  if (name.includes('biznes') || name.includes('business')) {
    return {
      tier: 'BUSINESS',
      adDiscountPercent: 15,
      canUseTenderBoard: true,
      canUseYieldAnalytics: true,
      canExportManifest: true,
      canExportEQaime: true,
      canUseTeamRBAC: true,
    };
  }
  if (name.includes('pro') || name.includes('peşəkar')) {
    return {
      tier: 'PRO',
      adDiscountPercent: 10,
      canUseTenderBoard: true,
      canUseYieldAnalytics: false,
      canExportManifest: true,
      canExportEQaime: true,
      canUseTeamRBAC: true,
    };
  }
  return {
    tier: 'STARTER',
    adDiscountPercent: 0,
    canUseTenderBoard: false,
    canUseYieldAnalytics: false,
    canExportManifest: false,
    canExportEQaime: false,
    canUseTeamRBAC: false,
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
                const monthly = Number(plan.monthlyPrice || 0);
                const displayMonthly =
                  billingCycle === 'YEARLY' && monthly > 0
                    ? Math.round(monthly * 0.8)
                    : monthly;
                return (
                  <th key={plan.id} className={`col-plan ${isCurrent ? 'active-col' : ''}`}>
                    <div className="matrix-th-name">{plan.name}</div>
                    <div className="matrix-th-price">
                      {monthly > 0
                        ? `${displayMonthly} AZN / ay${billingCycle === 'YEARLY' ? ' (İllik)' : ''}`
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
              <td className="col-feature font-medium">Komanda Kvotası</td>
              {plans.map((plan) => {
                const maxMembers = plan.maxMembers ?? (plan.name?.includes('Starter') ? 1 : plan.name?.includes('Pro') ? 5 : -1);
                return (
                  <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                    <span className="matrix-text-val">
                      {maxMembers === -1 ? 'Limitsiz' : `${maxMembers} Əməkdaş`}
                    </span>
                  </td>
                );
              })}
            </tr>
            <tr>
              <td className="col-feature font-medium">API Açar Kvotası</td>
              {plans.map((plan) => {
                const maxApiKeys = plan.maxApiKeys ?? (plan.name?.includes('Starter') ? 0 : plan.name?.includes('Pro') ? 2 : -1);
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
              <td className="col-feature font-medium">Tender Masası (B2B Təklif)</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {renderBooleanCell(getFallbackEntitlements(plan).canUseTenderBoard)}
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Dərin Analitika & Yield</td>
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
