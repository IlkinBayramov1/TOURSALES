import React from 'react';
import { Check, Minus } from 'lucide-react';
import { SubscriptionPlan } from '@toursales/types';
import './PlanComparisonMatrix.css';

interface PlanComparisonMatrixProps {
  plans?: SubscriptionPlan[];
  currentPlanId?: string | null;
  onSelectPlan?: (planId: string) => void;
  canManageSubscription?: boolean;
}

export const PlanComparisonMatrix: React.FC<PlanComparisonMatrixProps> = ({
  plans = [],
  currentPlanId,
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
                return (
                  <th key={plan.id} className={`col-plan ${isCurrent ? 'active-col' : ''}`}>
                    <div className="matrix-th-name">{plan.name}</div>
                    <div className="matrix-th-price">
                      {Number(plan.monthlyPrice) > 0 ? `${plan.monthlyPrice} AZN / ay` : 'Ödənişsiz (0 AZN)'}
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
                    {(plan as any).domesticCommission ?? plan.commissionRate}% / {(plan as any).foreignCommission ?? plan.commissionRate}%
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Maksimum Aktiv Tur Limiti</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  <span className="matrix-text-val">
                    {plan.maxTours === -1 ? 'Limitsiz' : `${plan.maxTours} Tur`}
                  </span>
                </td>
              ))}
            </tr>
            <tr>
              <td className="col-feature font-medium">Əsas İmkanlar</td>
              {plans.map((plan) => (
                <td key={plan.id} className={`col-plan ${currentPlanId === plan.id ? 'active-col' : ''}`}>
                  {plan.features && plan.features.length > 0 ? (
                    <span className="matrix-check"><Check size={16} /> {plan.features.length} funksiya</span>
                  ) : (
                    <span className="matrix-dash"><Minus size={16} /></span>
                  )}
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
