import React, { useEffect, useState } from 'react';
import { Button, Spinner } from '@toursales/ui';
import {
  CurrentSubscriptionInfo,
  PlatformBankDetails,
  VendorSubscriptionPlan,
  vendorFinanceApi,
} from '../../vendorFinanceApi';
import {
  Sparkles,
  Check,
  ArrowRight,
  Wallet,
  CreditCard,
  AlertCircle,
  Building2,
  AlertTriangle,
  Info,
  ShieldCheck,
  Upload,
  FileCheck2,
  Copy,
  PlusCircle,
} from 'lucide-react';
import './PlanUpgradeModal.css';

interface PlanUpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetPlan: VendorSubscriptionPlan | null;
  currentSubscription: CurrentSubscriptionInfo | null;
  billingCycle: 'MONTHLY' | 'YEARLY';
  onSuccess: (message: string) => void;
  onOpenTopUp?: () => void;
}

const formatCardNumber = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
};

const formatExpiry = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
};

export const PlanUpgradeModal: React.FC<PlanUpgradeModalProps> = ({
  isOpen,
  onClose,
  targetPlan,
  currentSubscription,
  billingCycle,
  onSuccess,
  onOpenTopUp,
}) => {
  const monthlyPrice = targetPlan?.monthlyPrice ?? 0;
  const yearlyDisc = targetPlan?.yearlyDiscountPercent ?? targetPlan?.entitlements?.yearlyDiscountPercent ?? 20;
  const chargeAmount = monthlyPrice > 0
    ? billingCycle === 'YEARLY'
      ? Math.round(monthlyPrice * 12 * (1 - yearlyDisc / 100))
      : monthlyPrice
    : 0;

  const availableBalance = currentSubscription?.availableBalance || 0;
  const canAffordWithBalance = availableBalance >= chargeAmount;

  const [paymentMethod, setPaymentMethod] = useState<'CARD' | 'BALANCE' | 'BANK_TRANSFER'>(
    canAffordWithBalance ? 'BALANCE' : 'CARD'
  );
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [bankDetails, setBankDetails] = useState<PlatformBankDetails | null>(null);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [copiedIban, setCopiedIban] = useState(false);
  const [proofUrl, setProofUrl] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !targetPlan) return;
    setPaymentMethod(canAffordWithBalance ? 'BALANCE' : 'CARD');
    setError(null);
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');
    setProofUrl('');
    setProofFileName('');
    setPaymentReference('');
    setCopiedIban(false);
  }, [isOpen, targetPlan?.id, billingCycle, canAffordWithBalance]);

  useEffect(() => {
    if (!isOpen || paymentMethod !== 'BANK_TRANSFER' || bankDetails) return;
    let active = true;
    const fetchBank = async () => {
      try {
        setBankLoading(true);
        setBankError(null);
        const data = await vendorFinanceApi.getPlatformBankDetails();
        if (active) setBankDetails(data);
      } catch {
        if (active) setBankError('Platforma bank rekvizitləri yüklənə bilmədi.');
      } finally {
        if (active) setBankLoading(false);
      }
    };
    fetchBank();
    return () => {
      active = false;
    };
  }, [isOpen, paymentMethod, bankDetails]);

  if (!isOpen || !targetPlan) return null;

  // Downgrade Guard Check (tours, members, promos, apiKeys)
  const activeTours = currentSubscription?.activeToursCount ?? 0;
  const targetMaxTours = targetPlan.maxTours ?? 5;
  const toursExceeded = targetMaxTours !== -1 && activeTours > targetMaxTours;
  const excessToursCount = toursExceeded ? activeTours - targetMaxTours : 0;

  const activeMembers = currentSubscription?.activeMembersCount ?? 0;
  const targetMaxMembers = targetPlan.maxMembers ?? 1;
  const membersExceeded = targetMaxMembers !== -1 && activeMembers > targetMaxMembers;
  const excessMembersCount = membersExceeded ? activeMembers - targetMaxMembers : 0;

  const activePromos = currentSubscription?.activePromosCount ?? 0;
  const targetCanPromos = targetPlan.canUsePromos ?? targetPlan.entitlements?.canUsePromos ?? true;
  const targetMaxPromos = targetCanPromos ? (targetPlan.maxPromos ?? 2) : 0;
  const promosExceeded = targetMaxPromos !== -1 && activePromos > targetMaxPromos;
  const excessPromosCount = promosExceeded ? activePromos - targetMaxPromos : 0;

  const activeApiKeys = currentSubscription?.activeApiKeysCount ?? 0;
  const targetMaxApiKeys = targetPlan.maxApiKeys ?? 0;
  const apiKeysExceeded = targetMaxApiKeys !== -1 && activeApiKeys > targetMaxApiKeys;
  const excessApiKeysCount = apiKeysExceeded ? activeApiKeys - targetMaxApiKeys : 0;

  const isDowngradeBlocked = toursExceeded || membersExceeded || promosExceeded || apiKeysExceeded;

  const handleCopyIban = () => {
    if (!bankDetails?.iban) return;
    navigator.clipboard?.writeText(bankDetails.iban).then(() => {
      setCopiedIban(true);
      setTimeout(() => setCopiedIban(false), 2000);
    }).catch(() => {});
  };

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Qəbz faylının ölçüsü maksimum 10 MB ola bilər.');
      return;
    }
    try {
      setUploadingProof(true);
      setError(null);
      const uploaded = await vendorFinanceApi.uploadProofFile(file);
      if (uploaded.url) {
        setProofUrl(uploaded.url);
        setProofFileName(uploaded.originalName || file.name);
      }
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Qəbz faylı yüklənərkən xəta baş verdi.');
    } finally {
      setUploadingProof(false);
      e.target.value = '';
    }
  };

  const validateCardFields = (): string | null => {
    const digits = cardNumber.replace(/\D/g, '');
    if (digits.length !== 16) {
      return 'Kart nömrəsi 16 rəqəmdən ibarət olmalıdır.';
    }
    const expMatch = /^(\d{2})\/(\d{2})$/.exec(cardExpiry.trim());
    if (!expMatch) {
      return 'Kartın bitmə tarixi AA/İİ formatında olmalıdır.';
    }
    const month = parseInt(expMatch[1], 10);
    const year = 2000 + parseInt(expMatch[2], 10);
    if (month < 1 || month > 12) {
      return 'Kartın bitmə ayı 01 ilə 12 arasında olmalıdır.';
    }
    const now = new Date();
    if (year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth() + 1)) {
      return 'Kartın istifadə müddəti bitib.';
    }
    const cvvDigits = cardCvv.replace(/\D/g, '');
    if (cvvDigits.length < 3 || cvvDigits.length > 4) {
      return 'CVV kodu 3 və ya 4 rəqəm olmalıdır.';
    }
    return null;
  };

  const handleConfirm = async () => {
    try {
      setError(null);

      if (chargeAmount > 0 && paymentMethod === 'BALANCE' && !canAffordWithBalance) {
        setError('Platforma balansınızda kifayət qədər vəsait yoxdur. Bank Kartı ilə ödəyin və ya balansınızı artırın.');
        return;
      }

      if (chargeAmount > 0 && paymentMethod === 'CARD') {
        const cardErr = validateCardFields();
        if (cardErr) {
          setError(cardErr);
          return;
        }
      }

      setLoading(true);
      const cardDigits = cardNumber.replace(/\D/g, '');
      const res = await vendorFinanceApi.changeSubscriptionPlan({
        planId: targetPlan.id,
        billingCycle,
        paymentMethod: chargeAmount > 0 ? paymentMethod : 'BALANCE',
        payFromBalance: chargeAmount === 0 || paymentMethod === 'BALANCE',
        cardLast4: chargeAmount > 0 && paymentMethod === 'CARD' ? cardDigits.slice(-4) : undefined,
        proofUrl: chargeAmount > 0 && paymentMethod === 'BANK_TRANSFER' && proofUrl ? proofUrl : undefined,
        paymentReference:
          chargeAmount > 0 && paymentMethod === 'BANK_TRANSFER' && paymentReference.trim()
            ? paymentReference.trim()
            : undefined,
      });

      onSuccess(res?.message || `'${targetPlan.name}' planına uğurla keçid edildi!`);
      onClose();
    } catch (err: any) {
      console.error('Plan upgrade error:', err);
      setError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Plan dəyişdirilərkən xəta baş verdi.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="upgrade-modal-overlay" onClick={onClose}>
      <div className="upgrade-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="upgrade-modal-header">
          <div className="upgrade-header-badge">
            <Sparkles size={14} />
            <span>Abunəlik Planının Yenilənməsi</span>
          </div>
          <h3>Plan Keçidini Təsdiqləyin</h3>
          <button type="button" className="upgrade-close-btn" onClick={onClose}>×</button>
        </div>

        {error && (
          <div className="upgrade-error-banner">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Downgrade Limit Warning */}
        {isDowngradeBlocked && (
          <div className="upgrade-downgrade-warning">
            <AlertTriangle size={18} className="text-warning-600" />
            <div>
              <strong>Plan Limiti Xəbərdarlığı!</strong>
              {toursExceeded && (
                <p>
                  Hal-hazırda <strong>{activeTours} aktiv turunuz</strong> var, lakin '{targetPlan.name}' planı ən çox <strong>{targetMaxTours} aktiv tura</strong> icazə verir. Ən azı <strong>{excessToursCount} turu</strong> deaktiv etməlisiniz.
                </p>
              )}
              {membersExceeded && (
                <p>
                  Hal-hazırda <strong>{activeMembers} komanda üzvünüz</strong> var, lakin '{targetPlan.name}' planı ən çox <strong>{targetMaxMembers} üzvə</strong> icazə verir. Ən azı <strong>{excessMembersCount} üzvü</strong> çıxarmalısınız.
                </p>
              )}
              {promosExceeded && (
                <p>
                  Hal-hazırda <strong>{activePromos} aktiv promokodunuz</strong> var, lakin '{targetPlan.name}' planı ən çox <strong>{targetMaxPromos} aktiv promokoda</strong> icazə verir. Ən azı <strong>{excessPromosCount} promokodu</strong> dayandırmalısınız.
                </p>
              )}
              {apiKeysExceeded && (
                <p>
                  Hal-hazırda <strong>{activeApiKeys} aktiv API açarınız</strong> var, lakin '{targetPlan.name}' planı ən çox <strong>{targetMaxApiKeys} API açara</strong> icazə verir. Ən azı <strong>{excessApiKeysCount} API açarı</strong> silməlisiniz.
                </p>
              )}
            </div>
          </div>
        )}

        {/* Transition Overview */}
        <div className="upgrade-transition-row">
          <div className="upgrade-plan-box current">
            <span className="upgrade-box-label">Hazırkı Plan</span>
            <div className="upgrade-box-title">{currentSubscription?.planName || 'Başlanğıc'}</div>
            <div className="upgrade-box-comm">
              Daxili: {currentSubscription?.domesticCommission ?? currentSubscription?.commissionRate ?? 8}% / Xarici: {currentSubscription?.foreignCommission ?? currentSubscription?.commissionRate ?? 8}%
            </div>
          </div>

          <div className="upgrade-arrow-divider">
            <ArrowRight size={20} />
          </div>

          <div className="upgrade-plan-box target">
            <span className="upgrade-box-label">Yeni Seçilən Plan</span>
            <div className="upgrade-box-title">{targetPlan.name}</div>
            <div className="upgrade-box-comm text-success font-bold">
              Daxili: {targetPlan.domesticCommission ?? targetPlan.commissionRate ?? 5}% / Xarici: {targetPlan.foreignCommission ?? targetPlan.commissionRate ?? 7}%
            </div>
          </div>
        </div>

        {/* Financial Charge Summary */}
        <div className="upgrade-price-summary">
          <div className="upgrade-price-row">
            <span>Hesablaşma Dövrü:</span>
            <strong>{billingCycle === 'YEARLY' ? `İllik (${yearlyDisc}% Qənaətlə)` : 'Aylıq'}</strong>
          </div>
          <div className="upgrade-price-row total">
            <span>Ödəniləcək Məbləğ:</span>
            <strong className="upgrade-total-amount">
              {chargeAmount > 0 ? `${chargeAmount} AZN` : 'Ödənişsiz (0 AZN)'}
            </strong>
          </div>
        </div>

        {/* 3 Payment Methods Selection (If chargeAmount > 0) */}
        {chargeAmount > 0 && !isDowngradeBlocked && (
          <div className="upgrade-payment-section">
            <div className="upgrade-section-title">Ödəniş Üsulunu Seçin:</div>

            <div className="upgrade-methods-tabs">
              {/* Option 1: Direct Card */}
              <button
                type="button"
                className={`upgrade-method-tab ${paymentMethod === 'CARD' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('CARD')}
              >
                <CreditCard size={15} />
                <span>Bank Kartı</span>
              </button>

              {/* Option 2: Balance */}
              <button
                type="button"
                className={`upgrade-method-tab ${paymentMethod === 'BALANCE' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('BALANCE')}
              >
                <Wallet size={15} />
                <span>Balansdan</span>
              </button>

              {/* Option 3: B2B Bank Transfer */}
              <button
                type="button"
                className={`upgrade-method-tab ${paymentMethod === 'BANK_TRANSFER' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('BANK_TRANSFER')}
              >
                <Building2 size={15} />
                <span>B2B Faktura</span>
              </button>
            </div>

            {/* TAB CONTENT 1: CARD */}
            {paymentMethod === 'CARD' && (
              <div className="upgrade-tab-content card">
                <div className="upgrade-card-notice">
                  <ShieldCheck size={15} />
                  <span>Kartla ödənişdən sonra <strong>{targetPlan.name}</strong> planı dərhal aktivləşəcək.</span>
                </div>
                <div className="upgrade-card-grid">
                  <div className="upgrade-card-field full">
                    <label>Kart Nömrəsi</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="4169 7388 •••• ••••"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      maxLength={19}
                    />
                  </div>
                  <div className="upgrade-card-field">
                    <label>Bitmə Tarixi (AA/İİ)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="08/28"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                      maxLength={5}
                    />
                  </div>
                  <div className="upgrade-card-field">
                    <label>CVV / CVC</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      placeholder="•••"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      maxLength={4}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB CONTENT 2: BALANCE */}
            {paymentMethod === 'BALANCE' && (
              <div className={`upgrade-tab-content balance ${canAffordWithBalance ? 'ok' : 'insufficient'}`}>
                <div className="upgrade-balance-row">
                  <div>
                    <div className="upgrade-balance-label">Platforma Mövcud Çıxarış Balansı</div>
                    <div className="upgrade-balance-num">{availableBalance.toFixed(2)} AZN</div>
                  </div>
                  {canAffordWithBalance ? (
                    <span className="upgrade-badge-pill success">
                      <Check size={13} /> Kifayətdir
                    </span>
                  ) : (
                    <span className="upgrade-badge-pill error">Yetərsiz Balans</span>
                  )}
                </div>

                {!canAffordWithBalance ? (
                  <div className="upgrade-insufficient-wrap">
                    <p className="upgrade-balance-hint error">
                      Balansınızda kifayət qədər vəsait yoxdur. <strong>Bank Kartı</strong> ilə ödəyə və ya balansınızı artıra bilərsiniz.
                    </p>
                    {onOpenTopUp && (
                      <button
                        type="button"
                        className="upgrade-topup-quick-btn"
                        onClick={() => {
                          onClose();
                          onOpenTopUp();
                        }}
                      >
                        <PlusCircle size={14} />
                        <span>Və ya Balansı Artır</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="upgrade-balance-hint success">
                    Təsdiq etdikdən sonra <strong>{chargeAmount} AZN</strong> məbləğ mövcud balansınızdan dərhal silinəcək və plan aktivləşəcək.
                  </p>
                )}
              </div>
            )}

            {/* TAB CONTENT 3: B2B BANK TRANSFER */}
            {paymentMethod === 'BANK_TRANSFER' && (
              <div className="upgrade-tab-content transfer">
                <div className="upgrade-transfer-info">
                  <div className="transfer-header">
                    <Info size={16} className="text-primary-600" />
                    <span>Hüquqi Şəxslər üçün Rəsmi Hesablaşma Fakturası</span>
                  </div>
                  <p>
                    Təsdiq etdikdən sonra şirkətiniz adına <strong>{chargeAmount} AZN</strong> məbləğində rəsmi ödəniş fakturası tərtib ediləcək. Ödəniş admin tərəfindən təsdiqləndikdən sonra abunəlik planınız aktivləşdiriləcək.
                  </p>

                  {bankLoading ? (
                    <div className="upgrade-bank-loading">
                      <Spinner size="sm" />
                      <span>Platforma bank rekvizitləri yüklənir...</span>
                    </div>
                  ) : bankError ? (
                    <div className="upgrade-bank-error">{bankError}</div>
                  ) : bankDetails ? (
                    <div className="transfer-details-box">
                      <div>
                        <span>Alan:</span>
                        <strong>{bankDetails.recipientName}</strong>
                      </div>
                      <div>
                        <span>Bank:</span>
                        <strong>{bankDetails.bankName} ({bankDetails.swift})</strong>
                      </div>
                      <div>
                        <span>IBAN:</span>
                        <span className="transfer-iban-wrap">
                          <strong>{bankDetails.iban}</strong>
                          <button
                            type="button"
                            className="transfer-copy-btn"
                            onClick={handleCopyIban}
                            title="IBAN kopyala"
                          >
                            {copiedIban ? <Check size={12} /> : <Copy size={12} />}
                          </button>
                        </span>
                      </div>
                      <div>
                        <span>VÖEN:</span>
                        <strong>{bankDetails.recipientVoen}</strong>
                      </div>
                      <div>
                        <span>Təyinat:</span>
                        <strong>Abunəlik ({targetPlan.name}) — {currentSubscription?.companyName || 'Şirkət'}</strong>
                      </div>
                    </div>
                  ) : null}

                  <div className="upgrade-proof-fields">
                    <label className="upgrade-proof-upload-btn">
                      {uploadingProof ? (
                        <>
                          <Spinner size="sm" />
                          <span>Qəbz yüklənir...</span>
                        </>
                      ) : proofUrl ? (
                        <>
                          <FileCheck2 size={15} className="text-success" />
                          <span>{proofFileName || 'Ödəniş qəbzi əlavə edildi'}</span>
                        </>
                      ) : (
                        <>
                          <Upload size={15} />
                          <span>Ödəniş Qəbzi Yüklə (İstəyə bağlı)</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*,.pdf"
                        onChange={handleProofUpload}
                        disabled={uploadingProof}
                        hidden
                      />
                    </label>
                    <input
                      type="text"
                      className="upgrade-ref-input"
                      placeholder="Köçürmə qeydi / ödəniş tapşırığı № (istəyə bağlı)"
                      value={paymentReference}
                      onChange={(e) => setPaymentReference(e.target.value)}
                      maxLength={120}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Benefits List */}
        <div className="upgrade-benefits">
          <div className="upgrade-benefits-title">Bu planla əldə edəcəyiniz üstünlüklər:</div>
          <ul>
            {targetPlan.features?.slice(0, 4).map((feat, idx) => (
              <li key={idx}>
                <Check size={14} className="upgrade-check" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Modal Actions */}
        <div className="upgrade-actions">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            Bağla
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirm}
            isLoading={loading}
            disabled={
              isDowngradeBlocked ||
              uploadingProof ||
              (chargeAmount > 0 && paymentMethod === 'BALANCE' && !canAffordWithBalance)
            }
          >
            {isDowngradeBlocked
              ? 'Limit Aşıldı (Keçid Bloklanıb)'
              : chargeAmount > 0
                ? paymentMethod === 'BANK_TRANSFER'
                  ? 'Faktura Tərtib Et və Göndər'
                  : `${chargeAmount} AZN Ödə və Aktivləşdir`
                : 'Planı Təsdiqlə'}
          </Button>
        </div>
      </div>
    </div>
  );
};
