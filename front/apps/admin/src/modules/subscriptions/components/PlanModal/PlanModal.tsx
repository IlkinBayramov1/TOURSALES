import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@toursales/ui';
import { Calculator, Infinity as InfinityIcon, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { AdminPlanItem, subscriptionsAdminApi } from '../../subscriptionsAdminApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './PlanModal.css';

interface PlanModalProps {
  plan: AdminPlanItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

interface QuotaInputRowProps {
  label: string;
  hint?: string;
  value: number;
  onChange: (val: number) => void;
  disabled?: boolean;
}

const QuotaInputRow: React.FC<QuotaInputRowProps> = ({ label, hint, value, onChange, disabled }) => {
  const isUnlimited = value === -1;
  return (
    <div className="plan-quota-box">
      <div className="plan-quota-head">
        <div>
          <span className="plan-quota-label">{label}</span>
          {hint && <span className="plan-quota-hint">{hint}</span>}
        </div>
        <button
          type="button"
          className={`plan-unlimited-btn ${isUnlimited ? 'active' : ''}`}
          onClick={() => onChange(isUnlimited ? 5 : -1)}
          disabled={disabled}
          title="Limitsiz et"
        >
          <InfinityIcon size={13} />
          <span>Limitsiz</span>
        </button>
      </div>
      <input
        type="number"
        min={0}
        step={1}
        disabled={disabled || isUnlimited}
        value={isUnlimited ? '' : value}
        placeholder={isUnlimited ? 'Limitsiz (-1)' : '0'}
        onChange={(e) => {
          const num = parseInt(e.target.value || '0', 10);
          onChange(Number.isFinite(num) && num >= 0 ? num : 0);
        }}
      />
    </div>
  );
};

export const PlanModal: React.FC<PlanModalProps> = ({
  plan,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const toast = useAdminToast();
  const [name, setName] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('0');
  const [yearlyDiscountPercent, setYearlyDiscountPercent] = useState('20');
  const [domesticCommission, setDomesticCommission] = useState('5');
  const [foreignCommission, setForeignCommission] = useState('7');
  const [sampleAmount, setSampleAmount] = useState('100');

  // Quotas
  const [maxTours, setMaxTours] = useState<number>(10);
  const [maxMembers, setMaxMembers] = useState<number>(3);
  const [maxPromos, setMaxPromos] = useState<number>(5);
  const [maxApiKeys, setMaxApiKeys] = useState<number>(0);

  // Entitlements / Permissions
  const [adDiscountPercent, setAdDiscountPercent] = useState('0');
  const [canUseTeamRBAC, setCanUseTeamRBAC] = useState(true);
  const [canUsePromos, setCanUsePromos] = useState(true);
  const [canUseTenderBoard, setCanUseTenderBoard] = useState(false);
  const [canUseYieldAnalytics, setCanUseYieldAnalytics] = useState(false);
  const [canExportManifest, setCanExportManifest] = useState(false);
  const [canExportEQaime, setCanExportEQaime] = useState(false);
  const [isPopular, setIsPopular] = useState(false);

  const [features, setFeatures] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(plan?.name || '');
    setMonthlyPrice(String(plan?.monthlyPrice ?? 0));
    setYearlyDiscountPercent(String(plan?.yearlyDiscountPercent ?? 20));
    setDomesticCommission(String(plan?.domesticCommission ?? plan?.commissionRate ?? 5));
    setForeignCommission(String(plan?.foreignCommission ?? plan?.domesticCommission ?? 7));
    setMaxTours(plan?.maxTours ?? 10);
    setMaxMembers(plan?.maxMembers ?? 3);
    setMaxPromos(plan?.maxPromos ?? 5);
    setMaxApiKeys(plan?.maxApiKeys ?? 0);
    setAdDiscountPercent(String(plan?.adDiscountPercent ?? 0));
    setCanUseTeamRBAC(plan?.canUseTeamRBAC ?? true);
    setCanUsePromos(plan?.canUsePromos ?? true);
    setCanUseTenderBoard(plan?.canUseTenderBoard ?? false);
    setCanUseYieldAnalytics(plan?.canUseYieldAnalytics ?? false);
    setCanExportManifest(plan?.canExportManifest ?? false);
    setCanExportEQaime(plan?.canExportEQaime ?? false);
    setIsPopular(plan?.isPopular ?? false);
    setFeatures((plan?.features || []).join('\n'));
    setError(null);
  }, [plan, isOpen]);

  // Live Financial & Commission Preview
  const calc = useMemo(() => {
    const price = Math.max(0, Number(monthlyPrice) || 0);
    const yDisc = Math.min(100, Math.max(0, Number(yearlyDiscountPercent) || 0));
    const yearlyPrice = price > 0 ? Math.round(price * 12 * (1 - yDisc / 100) * 100) / 100 : 0;
    const sample = Math.max(0, Number(sampleAmount) || 0);
    const domRate = Math.min(100, Math.max(0, Number(domesticCommission) || 0));
    const forRate = Math.min(100, Math.max(0, Number(foreignCommission) || 0));

    const domFee = Math.round(sample * (domRate / 100) * 100) / 100;
    const domNet = Math.round((sample - domFee) * 100) / 100;
    const forFee = Math.round(sample * (forRate / 100) * 100) / 100;
    const forNet = Math.round((sample - forFee) * 100) / 100;

    return { yearlyPrice, yDisc, sample, domRate, domFee, domNet, forRate, forFee, forNet };
  }, [monthlyPrice, yearlyDiscountPercent, sampleAmount, domesticCommission, foreignCommission]);

  if (!isOpen) return null;

  const handleAutoFillFeatures = () => {
    const domRate = Number(domesticCommission) || 0;
    const forRate = Number(foreignCommission) || 0;
    const adDisc = Number(adDiscountPercent) || 0;
    const lines = [
      maxTours === -1 ? 'Limitsiz aktiv tur elanları' : `${maxTours} aktiv tur elanı`,
      maxMembers === -1
        ? 'Limitsiz işçi hesabı & RBAC'
        : maxMembers <= 1 && !canUseTeamRBAC
          ? '1 hesab (Yalnız rəhbər)'
          : `${maxMembers} işçi hesabı${canUseTeamRBAC ? ' & RBAC rol bölgüsü' : ''}`,
      !canUsePromos || maxPromos === 0
        ? 'Promokod yaratma bağlıdır'
        : maxPromos === -1
          ? 'Limitsiz aktiv promokodlar'
          : `${maxPromos} aktiv promokod`,
      `${domRate}% daxili, ${forRate}% xarici komissiya`,
    ];
    if (canUseTenderBoard) lines.push('Fərdi Tur Tender Masasına çıxış');
    if (canUseYieldAnalytics) lines.push('Dərin Analitika & Dinamik Yield Qiymətqoyma');
    if (canExportManifest) lines.push('Sərnişin Manifesti Excel/PDF ixracı');
    if (canExportEQaime) lines.push('Avtomatlaşdırılmış e-Qaimə XML ixracı');
    if (adDisc > 0) lines.push(`Reklam kampaniyalarında ${adDisc}% endirim`);
    if (maxApiKeys === -1) lines.push('Limitsiz API Açar inteqrasiyası');
    else if (maxApiKeys > 0) lines.push(`${maxApiKeys} API Açar inteqrasiyası`);
    setFeatures(lines.join('\n'));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number(monthlyPrice);
    const parsedYearlyDisc = Number(yearlyDiscountPercent);
    const parsedDomestic = Number(domesticCommission);
    const parsedForeign = Number(foreignCommission);
    const parsedAdDisc = Number(adDiscountPercent);

    if (!name.trim()) {
      setError('Planın adını daxil edin.');
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Aylıq qiymət düzgün daxil edilməyib.');
      return;
    }
    if (!Number.isFinite(parsedDomestic) || parsedDomestic < 0 || parsedDomestic > 100) {
      setError('Daxili tur komissiyası 0-100 arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedForeign) || parsedForeign < 0 || parsedForeign > 100) {
      setError('Xarici tur komissiyası 0-100 arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedYearlyDisc) || parsedYearlyDisc < 0 || parsedYearlyDisc > 100) {
      setError('İllik endirim faizi 0-100 arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedAdDisc) || parsedAdDisc < 0 || parsedAdDisc > 100) {
      setError('Reklam endirimi 0-100 arasında olmalıdır.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const featureList = features
        .split('\n')
        .map((f) => f.trim())
        .filter(Boolean);

      const payload = {
        name: name.trim(),
        monthlyPrice: parsedPrice,
        yearlyDiscountPercent: Math.round(parsedYearlyDisc),
        domesticCommission: parsedDomestic,
        foreignCommission: parsedForeign,
        maxTours,
        maxMembers: canUseTeamRBAC ? maxMembers : Math.min(maxMembers, 1),
        maxPromos: canUsePromos ? maxPromos : 0,
        maxApiKeys,
        adDiscountPercent: Math.round(parsedAdDisc),
        canUseTeamRBAC,
        canUsePromos,
        canUseTenderBoard,
        canUseYieldAnalytics,
        canExportManifest,
        canExportEQaime,
        isPopular,
        features: featureList,
      };

      if (plan) {
        await subscriptionsAdminApi.updatePlan(plan.id, payload);
        toast.success('Abunəlik planı və qaydaları yeniləndi.');
      } else {
        await subscriptionsAdminApi.createPlan(payload);
        toast.success('Yeni abunəlik planı və qaydaları yaradıldı.');
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Plan saxlanılarkən xəta baş verdi');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="plan-modal-overlay" onClick={onClose}>
      <div className="plan-modal-card plan-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="plan-modal-header">
          <div>
            <h3>{plan ? 'Abunəlik Planını Redaktə Et' : 'Yeni Abunəlik Planı Yarat'}</h3>
            <p className="plan-modal-subtitle">
              Komissiya dərəcələrini, şirkət kvotalarını və modul icazələrini konfiqurasiya edin
            </p>
          </div>
          <button type="button" className="plan-close-btn" onClick={onClose} aria-label="Bağla">
            ×
          </button>
        </div>

        {error && (
          <div className="plan-error-banner">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* 1. Əsas Məlumatlar və Qiymət */}
          <div className="plan-section">
            <div className="plan-section-title">1. Əsas Parametrlər & Qiymət</div>
            <div className="plan-grid-3">
              <div className="plan-form-group" style={{ gridColumn: 'span 1' }}>
                <label>Planın Adı</label>
                <input
                  type="text"
                  placeholder="Məs: Qızıl Tərəfdaş (Gold)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="plan-form-group">
                <label>Aylıq Qiymət (AZN)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={monthlyPrice}
                  onChange={(e) => setMonthlyPrice(e.target.value)}
                  required
                />
              </div>
              <div className="plan-form-group">
                <label>İllik Ödəniş Endirimi (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={yearlyDiscountPercent}
                  onChange={(e) => setYearlyDiscountPercent(e.target.value)}
                />
              </div>
            </div>

            <div className="plan-price-summary-bar">
              <span>
                İllik abunəlik haqqı ({calc.yDisc}% endirimlə):{' '}
                <strong>{calc.yearlyPrice} AZN / il</strong>
              </span>
              <label className="plan-popular-toggle">
                <input
                  type="checkbox"
                  checked={isPopular}
                  onChange={(e) => setIsPopular(e.target.checked)}
                />
                <Sparkles size={14} />
                <span>"Ən Məşhur" nişanı göstər</span>
              </label>
            </div>
          </div>

          {/* 2. Komissiya Qaydaları & Canlı Kalkulyator */}
          <div className="plan-section">
            <div className="plan-section-title">
              <Calculator size={15} />
              <span>2. Komissiya Qaydaları & Canlı Hesablama</span>
            </div>
            <div className="plan-grid-3">
              <div className="plan-form-group">
                <label>Daxili Tur Komissiyası (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={domesticCommission}
                  onChange={(e) => setDomesticCommission(e.target.value)}
                  required
                />
              </div>
              <div className="plan-form-group">
                <label>Xarici Tur Komissiyası (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={foreignCommission}
                  onChange={(e) => setForeignCommission(e.target.value)}
                  required
                />
              </div>
              <div className="plan-form-group">
                <label>Nümunə Bilet Məbləği (AZN)</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={sampleAmount}
                  onChange={(e) => setSampleAmount(e.target.value)}
                />
              </div>
            </div>

            <div className="plan-commission-preview">
              <div className="commission-preview-col">
                <div className="commission-preview-title">Daxili Tur ({calc.sample} AZN satış)</div>
                <div className="commission-preview-row">
                  <span>Platforma komissiyası ({calc.domRate}%):</span>
                  <strong className="fee">{calc.domFee.toFixed(2)} AZN</strong>
                </div>
                <div className="commission-preview-row">
                  <span>Agentliyə qalan xalis:</span>
                  <strong className="net">{calc.domNet.toFixed(2)} AZN</strong>
                </div>
              </div>
              <div className="commission-preview-col">
                <div className="commission-preview-title">Xarici Tur ({calc.sample} AZN satış)</div>
                <div className="commission-preview-row">
                  <span>Platforma komissiyası ({calc.forRate}%):</span>
                  <strong className="fee">{calc.forFee.toFixed(2)} AZN</strong>
                </div>
                <div className="commission-preview-row">
                  <span>Agentliyə qalan xalis:</span>
                  <strong className="net">{calc.forNet.toFixed(2)} AZN</strong>
                </div>
              </div>
            </div>
          </div>

          {/* 3. Şirkət Kvotları (Limitlər) */}
          <div className="plan-section">
            <div className="plan-section-title">3. Şirkət Kvotları (Limitlər)</div>
            <div className="plan-grid-2">
              <QuotaInputRow
                label="Aktiv Tur Limiti"
                hint="Eyni anda aktiv ola biləcək turlar"
                value={maxTours}
                onChange={setMaxTours}
              />
              <QuotaInputRow
                label="İşçi Hesabı Limiti"
                hint="Rəhbər + əməkdaş hesabları"
                value={maxMembers}
                onChange={setMaxMembers}
                disabled={!canUseTeamRBAC}
              />
              <QuotaInputRow
                label="Aktiv Promokod Limiti"
                hint="Şirkətin yarada biləcəyi kupon sayı"
                value={maxPromos}
                onChange={setMaxPromos}
                disabled={!canUsePromos}
              />
              <QuotaInputRow
                label="API Açar Limiti"
                hint="Aktiv inteqrasiya açarları"
                value={maxApiKeys}
                onChange={setMaxApiKeys}
              />
            </div>
          </div>

          {/* 4. Modul və Əməliyyat İcazələri */}
          <div className="plan-section">
            <div className="plan-section-title">
              <ShieldCheck size={15} />
              <span>4. Modul və Əməliyyat İcazələri</span>
            </div>
            <div className="plan-permissions-grid">
              <label className="plan-perm-toggle">
                <input
                  type="checkbox"
                  checked={canUseTeamRBAC}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setCanUseTeamRBAC(checked);
                    if (checked && maxMembers <= 1) setMaxMembers(5);
                    if (!checked) setMaxMembers(1);
                  }}
                />
                <div>
                  <span className="perm-name">İşçi Hesabları & RBAC</span>
                  <span className="perm-desc">Menecer, Mühasib, Bələdçi əlavə etmə</span>
                </div>
              </label>

              <label className="plan-perm-toggle">
                <input
                  type="checkbox"
                  checked={canUsePromos}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setCanUsePromos(checked);
                    if (checked && maxPromos === 0) setMaxPromos(5);
                  }}
                />
                <div>
                  <span className="perm-name">Promokod Yaratmaq</span>
                  <span className="perm-desc">Endirim kuponu və kampaniya başlatma</span>
                </div>
              </label>

              <label className="plan-perm-toggle">
                <input
                  type="checkbox"
                  checked={canUseTenderBoard}
                  onChange={(e) => setCanUseTenderBoard(e.target.checked)}
                />
                <div>
                  <span className="perm-name">Tender Masası (Fərdi Tur)</span>
                  <span className="perm-desc">Müştəri tələblərinə qiymət təklifi göndərmə</span>
                </div>
              </label>

              <label className="plan-perm-toggle">
                <input
                  type="checkbox"
                  checked={canUseYieldAnalytics}
                  onChange={(e) => setCanUseYieldAnalytics(e.target.checked)}
                />
                <div>
                  <span className="perm-name">Dərin Analitika & Yield</span>
                  <span className="perm-desc">Dinamik qiymətqoyma və gəlir proqnozu</span>
                </div>
              </label>

              <label className="plan-perm-toggle">
                <input
                  type="checkbox"
                  checked={canExportManifest}
                  onChange={(e) => setCanExportManifest(e.target.checked)}
                />
                <div>
                  <span className="perm-name">Manifest Excel İxracı</span>
                  <span className="perm-desc">Sərnişin siyahısı və minik faylları</span>
                </div>
              </label>

              <label className="plan-perm-toggle">
                <input
                  type="checkbox"
                  checked={canExportEQaime}
                  onChange={(e) => setCanExportEQaime(e.target.checked)}
                />
                <div>
                  <span className="perm-name">Avtomatik e-Qaimə XML</span>
                  <span className="perm-desc">Rəsmi vergi qaiməsi ixracı</span>
                </div>
              </label>
            </div>

            <div className="plan-form-group" style={{ marginTop: '0.875rem', marginBottom: 0 }}>
              <label>Reklam Kampaniyalarında Endirim (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="1"
                value={adDiscountPercent}
                onChange={(e) => setAdDiscountPercent(e.target.value)}
              />
            </div>
          </div>

          {/* 5. Vitrin Maddələri */}
          <div className="plan-section">
            <div className="plan-features-header">
              <div className="plan-section-title" style={{ marginBottom: 0 }}>
                5. Vitrin Funksiyaları (Hər sətirdə bir maddə)
              </div>
              <button
                type="button"
                className="plan-autofill-btn"
                onClick={handleAutoFillFeatures}
              >
                <Wand2 size={13} />
                <span>Qaydalardan Avtomatik Doldur</span>
              </button>
            </div>
            <div className="plan-form-group" style={{ marginBottom: 0 }}>
              <textarea
                rows={4}
                placeholder="Boş buraxsanız yuxarıdakı limit və icazələrdən avtomatik yaradılacaq"
                value={features}
                onChange={(e) => setFeatures(e.target.value)}
              />
            </div>
          </div>

          <div className="plan-modal-actions">
            <Button variant="secondary" type="button" onClick={onClose} disabled={loading}>
              Ləğv et
            </Button>
            <Button variant="primary" type="submit" isLoading={loading}>
              Yadda Saxla
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
