import React, { useEffect, useState } from 'react';
import { CurrentSubscriptionInfo, vendorFinanceApi } from '../../vendorFinanceApi';
import {
  Calendar,
  Sparkles,
  AlertCircle,
  Wallet,
  Clock,
  Users,
  Compass,
  Ticket,
  KeyRound,
  Lock,
  PlusCircle,
  Infinity as InfinityIcon,
} from 'lucide-react';
import './SubscriptionUsageCard.css';

interface SubscriptionUsageCardProps {
  subscription: CurrentSubscriptionInfo;
  canManageSubscription?: boolean;
  canTopUpWallet?: boolean;
  onOpenTopUp?: () => void;
  onRefresh?: () => void;
}

export const SubscriptionUsageCard: React.FC<SubscriptionUsageCardProps> = ({
  subscription,
  canManageSubscription = true,
  canTopUpWallet = false,
  onOpenTopUp,
  onRefresh,
}) => {
  const [autoRenew, setAutoRenew] = useState<boolean>(subscription.autoRenewSubscription ?? true);
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  useEffect(() => {
    setAutoRenew(subscription.autoRenewSubscription ?? true);
  }, [subscription.autoRenewSubscription]);

  // Quotas (Starter fallbacks: 5 tours, 1 member, 0 API keys)
  const maxTours = subscription.maxTours ?? 5;
  const activeTours = subscription.activeToursCount ?? 0;
  const isUnlimitedTours = maxTours === -1;
  const toursPercentage = isUnlimitedTours
    ? 15
    : maxTours > 0
      ? Math.min(100, Math.round((activeTours / maxTours) * 100))
      : 0;

  const maxMembers = subscription.maxMembers ?? 1;
  const activeMembers = subscription.activeMembersCount ?? 1;
  const isUnlimitedMembers = maxMembers === -1;
  const membersPercentage = isUnlimitedMembers
    ? 20
    : maxMembers > 0
      ? Math.min(100, Math.round((activeMembers / maxMembers) * 100))
      : 0;

  const canUsePromos = subscription.entitlements?.canUsePromos ?? true;
  const maxPromos = canUsePromos ? (subscription.maxPromos ?? 2) : 0;
  const activePromos = subscription.activePromosCount ?? 0;
  const isUnlimitedPromos = maxPromos === -1;
  const promosPercentage = isUnlimitedPromos
    ? 15
    : maxPromos > 0
      ? Math.min(100, Math.round((activePromos / maxPromos) * 100))
      : 0;

  const maxApiKeys = subscription.maxApiKeys ?? 0;
  const activeApiKeys = subscription.activeApiKeysCount ?? 0;
  const isUnlimitedApiKeys = maxApiKeys === -1;
  const apiKeysPercentage = isUnlimitedApiKeys
    ? 15
    : maxApiKeys > 0
      ? Math.min(100, Math.round((activeApiKeys / maxApiKeys) * 100))
      : 0;

  const handleToggleAutoRenew = async () => {
    if (!canManageSubscription || subscription.monthlyPrice === 0 || toggling) return;
    const prevVal = autoRenew;
    const nextVal = !prevVal;
    try {
      setToggling(true);
      setToggleError(null);
      setAutoRenew(nextVal);
      await vendorFinanceApi.toggleAutoRenewal(nextVal);
      if (onRefresh) onRefresh();
    } catch (err: any) {
      console.error('Auto renewal toggle error:', err);
      setAutoRenew(prevVal);
      setToggleError(
        err?.response?.data?.message ||
        err?.response?.data?.msg ||
        'Avtomatik yenilənmə parametri dəyişdirilərkən xəta baş verdi.'
      );
      setTimeout(() => setToggleError(null), 5000);
    } finally {
      setToggling(false);
    }
  };

  const formatAzeriDate = (dateStr: string | null | undefined): string => {
    if (!dateStr) return 'Təyin edilməyib';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'Təyin edilməyib';
    const months = [
      'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
      'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'
    ];
    const day = d.getDate().toString().padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    return `${day} ${month} ${year}`;
  };

  const isFreeOrUnbilled = subscription.monthlyPrice === 0 || !subscription.nextBillingDate;
  const formattedDate = formatAzeriDate(subscription.nextBillingDate);
  const daysLeft = subscription.daysLeft ?? (subscription.nextBillingDate
    ? Math.max(0, Math.ceil((new Date(subscription.nextBillingDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
    : 0);

  const isRenewalNear = !isFreeOrUnbilled && daysLeft <= 3;

  return (
    <div className="sub-usage-card">
      <div className="sub-usage-header">
        <div className="sub-usage-badge-wrap">
          <div className="sub-badge-row">
            <span className="sub-usage-badge">
              <Sparkles size={13} />
              Aktiv Abunəlik
            </span>
            {isFreeOrUnbilled ? (
              <span className="sub-days-pill neutral">
                <InfinityIcon size={12} />
                <span>Müddətsiz / Pulsuz Plan</span>
              </span>
            ) : (
              <span className={`sub-days-pill ${isRenewalNear ? 'warning' : 'ok'}`}>
                <Clock size={12} />
                <span>{daysLeft} gün qalıb</span>
              </span>
            )}
          </div>
          <h2 className="sub-usage-plan-name">{subscription.planName}</h2>
        </div>

        <div className="sub-usage-meta-actions">
          {!isFreeOrUnbilled && (
            <div className="sub-meta-pill">
              <Calendar size={15} />
              <span>Növbəti hesablaşma: <strong>{formattedDate}</strong></span>
            </div>
          )}

          {subscription.monthlyPrice > 0 && (
            <div className="sub-auto-renew-wrap">
              <label
                className={`sub-auto-renew-toggle ${!canManageSubscription ? 'disabled' : ''}`}
                title={
                  canManageSubscription
                    ? 'Balansdan avtomatik yenilənmə'
                    : 'Yalnız şirkət rəhbəri (OWNER) dəyişə bilər'
                }
              >
                <input
                  type="checkbox"
                  checked={autoRenew}
                  onChange={handleToggleAutoRenew}
                  disabled={toggling || !canManageSubscription}
                />
                <span className="sub-toggle-slider" />
                <span className="sub-toggle-label">
                  {autoRenew ? 'Avtomatik Yenilənmə Aktivdir' : 'Avtomatik Yenilənmə Qapalıdır'}
                </span>
              </label>
              {!canManageSubscription && (
                <span className="sub-owner-only-note">Yalnız rəhbər idarə edə bilər</span>
              )}
            </div>
          )}
        </div>
      </div>

      {toggleError && (
        <div className="sub-toggle-error-banner">
          <AlertCircle size={15} />
          <span>{toggleError}</span>
        </div>
      )}

      <div className="sub-usage-body">
        {/* Multi-Quota Progress Bars Grid */}
        <div className="sub-quotas-grid">
          {/* Quota 1: Active Tours */}
          <div className="sub-quota-box">
            <div className="sub-quota-title-row">
              <span className="sub-quota-title">
                <Compass size={14} className="text-primary-600" />
                <span>Aktiv Tur Kvotası</span>
              </span>
              <span className="sub-quota-numbers">
                <strong>{activeTours}</strong> / {isUnlimitedTours ? 'Limitsiz' : maxTours}
              </span>
            </div>
            <div className="sub-progress-track">
              <div
                className={`sub-progress-bar ${toursPercentage >= 90 ? 'warning' : ''}`}
                style={{ width: `${toursPercentage}%` }}
              />
            </div>
            <div className="sub-quota-footer">
              <small>{isUnlimitedTours ? 'Limitsiz elan' : `${toursPercentage}% istifadə olunub`}</small>
            </div>
          </div>

          {/* Quota 2: Team Members */}
          <div className="sub-quota-box">
            <div className="sub-quota-title-row">
              <span className="sub-quota-title">
                <Users size={14} className="text-info-600" />
                <span>Komanda Kvotası</span>
              </span>
              <span className="sub-quota-numbers">
                <strong>{activeMembers}</strong> / {isUnlimitedMembers ? 'Limitsiz' : maxMembers}
              </span>
            </div>
            <div className="sub-progress-track">
              <div
                className="sub-progress-bar info"
                style={{ width: `${membersPercentage}%` }}
              />
            </div>
            <div className="sub-quota-footer">
              <small>{isUnlimitedMembers ? 'Limitsiz əməkdaş' : `${membersPercentage}% dolub`}</small>
            </div>
          </div>

          {/* Quota 3: Promo Codes */}
          <div className={`sub-quota-box ${maxPromos === 0 ? 'locked' : ''}`}>
            <div className="sub-quota-title-row">
              <span className="sub-quota-title">
                <Ticket size={14} className="text-primary-600" />
                <span>Promokod Kvotası</span>
              </span>
              {maxPromos === 0 ? (
                <span className="sub-quota-locked-badge">
                  <Lock size={12} />
                  <span>Kilidli</span>
                </span>
              ) : (
                <span className="sub-quota-numbers">
                  <strong>{activePromos}</strong> / {isUnlimitedPromos ? 'Limitsiz' : maxPromos}
                </span>
              )}
            </div>
            {maxPromos === 0 ? (
              <div className="sub-quota-locked-state">
                <Lock size={15} />
                <span>Bu planda promokod bağlıdır</span>
              </div>
            ) : (
              <>
                <div className="sub-progress-track">
                  <div
                    className={`sub-progress-bar ${promosPercentage >= 90 ? 'warning' : ''}`}
                    style={{ width: `${promosPercentage}%` }}
                  />
                </div>
                <div className="sub-quota-footer">
                  <small>{isUnlimitedPromos ? 'Limitsiz promokod' : `${promosPercentage}% istifadə olunub`}</small>
                </div>
              </>
            )}
          </div>

          {/* Quota 4: API Keys */}
          <div className={`sub-quota-box ${maxApiKeys === 0 ? 'locked' : ''}`}>
            <div className="sub-quota-title-row">
              <span className="sub-quota-title">
                <KeyRound size={14} className="text-primary-600" />
                <span>API Açarlar</span>
              </span>
              {maxApiKeys === 0 ? (
                <span className="sub-quota-locked-badge">
                  <Lock size={12} />
                  <span>Kilidli</span>
                </span>
              ) : (
                <span className="sub-quota-numbers">
                  <strong>{activeApiKeys}</strong> / {isUnlimitedApiKeys ? 'Limitsiz' : maxApiKeys}
                </span>
              )}
            </div>
            {maxApiKeys === 0 ? (
              <div className="sub-quota-locked-state">
                <Lock size={15} />
                <span>Bu planda API açar bağlıdır</span>
              </div>
            ) : (
              <>
                <div className="sub-progress-track">
                  <div
                    className={`sub-progress-bar ${apiKeysPercentage >= 90 ? 'warning' : ''}`}
                    style={{ width: `${apiKeysPercentage}%` }}
                  />
                </div>
                <div className="sub-quota-footer">
                  <small>{isUnlimitedApiKeys ? 'Limitsiz API açar' : `${apiKeysPercentage}% istifadə olunub`}</small>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Warning hint if tours almost full */}
        {toursPercentage >= 80 && !isUnlimitedTours && (
          <div className="sub-progress-hint">
            <AlertCircle size={15} />
            <span>Aktiv tur limitiniz dolmaq üzrədir ({activeTours}/{maxTours}). Daha çox tur dərc etmək üçün planınızı yüksəldin.</span>
          </div>
        )}

        {/* Financial Badges / Commercial Rates Grid */}
        <div className="sub-perks-grid">
          <div className="sub-perk-item">
            <span className="sub-perk-label">Daxili Tur Komissiyası</span>
            <span className="sub-perk-val">{subscription.domesticCommission}%</span>
          </div>
          <div className="sub-perk-item">
            <span className="sub-perk-label">Xarici Tur Komissiyası</span>
            <span className="sub-perk-val">{subscription.foreignCommission}%</span>
          </div>
          <div className="sub-perk-item">
            <span className="sub-perk-label">Aylıq Plan Haqqı</span>
            <span className="sub-perk-val">{subscription.monthlyPrice} AZN</span>
          </div>
          <div className="sub-perk-item balance">
            <div className="sub-balance-top">
              <span className="sub-perk-label">Mövcud Çıxarış Balansı</span>
              {canTopUpWallet && onOpenTopUp && (
                <button
                  type="button"
                  className="sub-topup-inline-btn"
                  onClick={onOpenTopUp}
                >
                  <PlusCircle size={13} />
                  <span>Balansı Artır</span>
                </button>
              )}
            </div>
            <span className="sub-perk-val text-primary">
              <Wallet size={15} />
              {(subscription.availableBalance || 0).toFixed(2)} AZN
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
