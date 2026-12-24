import React, { useEffect, useState } from 'react';
import { Button, Spinner } from '@toursales/ui';
import { vendorFinanceApi, CurrentSubscriptionInfo, VendorSubscriptionPlan } from '../../vendorFinanceApi';
import { SubscriptionUsageCard } from '../../components/SubscriptionUsageCard/SubscriptionUsageCard';
import { PlanUpgradeModal } from '../../components/PlanUpgradeModal/PlanUpgradeModal';
import { WalletTopUpModal } from '../../components/WalletTopUpModal/WalletTopUpModal';
import { PlanComparisonMatrix } from '../../components/PlanComparisonMatrix/PlanComparisonMatrix';
import { BillingInvoicesTable } from '../../components/BillingInvoicesTable/BillingInvoicesTable';
import { InvoicePrintModal } from '../../components/InvoicePrintModal/InvoicePrintModal';
import { SubscriptionFaq } from '../../components/SubscriptionFaq/SubscriptionFaq';
import { CheckCircle2, ArrowLeft, Sparkles, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import './SubscriptionPage.css';

export const SubscriptionPage: React.FC = () => {
  const { activeAgencyRole } = useVendorAuth();
  const canManageSubscription = activeAgencyRole === 'OWNER';
  const canTopUpWallet = activeAgencyRole === 'OWNER' || activeAgencyRole === 'ACCOUNTANT';
  const [plans, setPlans] = useState<VendorSubscriptionPlan[]>([]);
  const [currentSub, setCurrentSub] = useState<CurrentSubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Billing Cycle Toggle
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');

  // Modals state
  const [selectedTargetPlan, setSelectedTargetPlan] = useState<VendorSubscriptionPlan | null>(null);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  const [isTopUpModalOpen, setIsTopUpModalOpen] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [plansData, subData] = await Promise.all([
        vendorFinanceApi.getSubscriptions(),
        vendorFinanceApi.getCurrentSubscription(),
      ]);
      setPlans(plansData);
      setCurrentSub(subData);
    } catch (err) {
      console.error('Abunəlik planları yüklənmədi:', err);
      setError('Abunəlik məlumatları yüklənərkən xəta baş verdi. Zəhmət olmasa yenidən cəhd edin.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleOpenUpgradeModal = (plan: VendorSubscriptionPlan) => {
    setSelectedTargetPlan(plan);
    setIsUpgradeModalOpen(true);
  };

  const currentPlanId = currentSub?.planId;
  const paidPlanDiscounts = plans
    .filter((p) => Number(p.monthlyPrice ?? 0) > 0)
    .map((p) => p.yearlyDiscountPercent ?? p.entitlements?.yearlyDiscountPercent ?? 20);
  const maxYearlyDiscount = paidPlanDiscounts.length > 0 ? Math.max(...paidPlanDiscounts) : 20;
  const minYearlyDiscount = paidPlanDiscounts.length > 0 ? Math.min(...paidPlanDiscounts) : 20;
  const yearlyToggleBadge =
    maxYearlyDiscount > 0
      ? minYearlyDiscount === maxYearlyDiscount
        ? `${maxYearlyDiscount}% Qənaət`
        : `${maxYearlyDiscount}%-dək Qənaət`
      : null;

  return (
    <div className="subscription-page">
      {/* Top Breadcrumb Navigation */}
      <div className="sub-top-nav">
        <Link to="/finance" className="sub-back-link">
          <ArrowLeft size={16} />
          <span>Maliyyə & Hesablaşma Səhifəsinə Qayıt</span>
        </Link>
      </div>

      {/* Main Header */}
      <div className="sub-header">
        <div className="sub-header-badge">
          <Sparkles size={16} />
          <span>Şirkət Tarifləri & Hesablaşma Sistemi</span>
        </div>
        <h1>Abunəlik və Hesablaşma İdarəetməsi</h1>
        <p>
          Agentliyinizin biznes miqyasına uyğun planı seçin, istifadə limitlərinizi izləyin və rəsmi fakturalarınızı idarə edin
        </p>
      </div>

      {/* Success Notification Banner */}
      {successMsg && (
        <div className="sub-success-banner">
          <CheckCircle2 size={20} />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="sub-loading-wrap">
          <Spinner size="lg" />
          <p>Məlumatlar hazırlanır...</p>
        </div>
      ) : error ? (
        <div className="sub-error-banner">
          <div className="sub-error-content">
            <AlertCircle size={20} />
            <span>{error}</span>
          </div>
          <Button variant="outline" size="sm" onClick={loadData}>
            <RefreshCw size={14} />
            <span>Yenidən cəhd et</span>
          </Button>
        </div>
      ) : (
        <>
          {/* 1. Current Subscription & Usage Widget */}
          {currentSub && (
            <SubscriptionUsageCard
              subscription={currentSub}
              canManageSubscription={canManageSubscription}
              canTopUpWallet={canTopUpWallet}
              onOpenTopUp={() => setIsTopUpModalOpen(true)}
              onRefresh={() => {
                loadData();
                setRefreshCounter((c) => c + 1);
              }}
            />
          )}

          {/* 2. Billing Cycle Toggle (Monthly vs Yearly) */}
          <div className="sub-billing-toggle-container">
            <div className="sub-billing-toggle-pill">
              <button
                type="button"
                className={`sub-cycle-btn ${billingCycle === 'MONTHLY' ? 'active' : ''}`}
                onClick={() => setBillingCycle('MONTHLY')}
              >
                Aylıq Hesablaşma
              </button>
              <button
                type="button"
                className={`sub-cycle-btn ${billingCycle === 'YEARLY' ? 'active' : ''}`}
                onClick={() => setBillingCycle('YEARLY')}
              >
                <span>İllik Hesablaşma</span>
                {yearlyToggleBadge && <span className="sub-save-badge">{yearlyToggleBadge}</span>}
              </button>
            </div>
          </div>

          {/* 3. Subscription Plans Grid */}
          <div className="plans-grid">
            {plans.map((plan) => {
              const isCurrent = currentPlanId === plan.id;
              const monthly = plan.monthlyPrice;
              const yearlyDisc = plan.yearlyDiscountPercent ?? plan.entitlements?.yearlyDiscountPercent ?? 20;
              const displayMonthly =
                billingCycle === 'YEARLY' && monthly > 0
                  ? Math.round(monthly * (1 - yearlyDisc / 100))
                  : monthly;
              const annualTotal = Math.round(monthly * 12 * (1 - yearlyDisc / 100));

              return (
                <div
                  key={plan.id}
                  className={`plan-card ${plan.isPopular ? 'featured' : ''} ${isCurrent ? 'active-plan' : ''}`}
                >
                  <div className="plan-card-badges">
                    {plan.isPopular && <span className="popular-badge">Ən Çox Seçilən</span>}
                    {isCurrent && <span className="current-badge">Hazırkı Planınız</span>}
                  </div>

                  <h2 className="plan-name">{plan.name}</h2>
                  <div className="plan-price">
                    <span className="amount">{displayMonthly}</span>
                    <span className="period">{plan.currency || 'AZN'} / ay</span>
                  </div>

                  {billingCycle === 'YEARLY' && monthly > 0 && (
                    <div className="plan-annual-sub">
                      İllik cəmi: <strong>{annualTotal} AZN</strong> ({yearlyDisc}% qənaət)
                    </div>
                  )}

                  <div className="plan-comm-tag">
                    Komissiya: <strong>Daxili: {plan.domesticCommission ?? plan.commissionRate ?? 10}% / Xarici: {plan.foreignCommission ?? plan.commissionRate ?? 10}%</strong>
                  </div>

                  <ul className="plan-features">
                    {(plan.features && plan.features.length > 0
                      ? plan.features
                      : [
                          plan.maxTours === -1 ? 'Limitsiz aktiv tur elanı' : `${plan.maxTours ?? 5} aktiv tur elanı`,
                          plan.maxMembers === -1 ? 'Limitsiz komanda üzvü' : `${plan.maxMembers ?? 1} komanda üzvü`,
                          plan.maxApiKeys === -1
                            ? 'Limitsiz API açarı'
                            : plan.maxApiKeys && plan.maxApiKeys > 0
                            ? `${plan.maxApiKeys} API açarı`
                            : 'Standart platforma dəstəyi',
                        ]
                    ).map((feat, idx) => (
                      <li key={idx}>
                        <Check size={14} className="check" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    variant={isCurrent ? 'secondary' : plan.isPopular ? 'primary' : 'outline'}
                    style={{ width: '100%' }}
                    disabled={isCurrent || !canManageSubscription}
                    onClick={() => handleOpenUpgradeModal(plan)}
                  >
                    {isCurrent ? 'Hazırkı Planınız' : canManageSubscription ? 'Bu Plana Keç' : 'Yalnız Rəhbər Dəyişə Bilər'}
                  </Button>
                </div>
              );
            })}
          </div>

          {/* 4. Full Feature Comparison Matrix */}
          <PlanComparisonMatrix
            plans={plans}
            currentPlanId={currentPlanId}
            billingCycle={billingCycle}
            canManageSubscription={canManageSubscription}
            onSelectPlan={(planId) => {
              const target = plans.find((p) => p.id === planId);
              if (target) {
                handleOpenUpgradeModal(target);
              }
            }}
          />

          {/* 5. Invoices & Billing History Table */}
          <BillingInvoicesTable
            onViewInvoice={(paymentId) => setSelectedPaymentId(paymentId)}
            refreshKey={refreshCounter}
            onActionSuccess={loadData}
          />

          {/* 6. FAQ Accordion */}
          <SubscriptionFaq />
        </>
      )}

      {/* Upgrade / Confirmation Modal */}
      <PlanUpgradeModal
        isOpen={isUpgradeModalOpen}
        targetPlan={selectedTargetPlan}
        currentSubscription={currentSub}
        billingCycle={billingCycle}
        onClose={() => setIsUpgradeModalOpen(false)}
        onOpenTopUp={canTopUpWallet ? () => setIsTopUpModalOpen(true) : undefined}
        onSuccess={(msg) => {
          setSuccessMsg(msg);
          loadData();
          setRefreshCounter((c) => c + 1);
          setTimeout(() => setSuccessMsg(null), 5000);
        }}
      />

      {/* Wallet Top-Up Modal */}
      <WalletTopUpModal
        isOpen={isTopUpModalOpen}
        onClose={() => setIsTopUpModalOpen(false)}
        currentBalance={currentSub?.availableBalance || 0}
        currency="AZN"
        onSuccess={(res) => {
          setSuccessMsg(res.message || 'Balans artırma əməliyyatı tamamlandı.');
          loadData();
          setRefreshCounter((c) => c + 1);
          setTimeout(() => setSuccessMsg(null), 5000);
        }}
      />

      {/* Printable Invoice Modal */}
      <InvoicePrintModal
        isOpen={!!selectedPaymentId}
        paymentId={selectedPaymentId}
        onClose={() => setSelectedPaymentId(null)}
      />
    </div>
  );
};
