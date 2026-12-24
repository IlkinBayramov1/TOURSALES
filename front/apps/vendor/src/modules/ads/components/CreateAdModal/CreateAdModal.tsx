import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button, resolveMediaUrl, extractImageList } from '@toursales/ui';
import {
  AlertCircle,
  CheckCircle,
  Zap,
  CreditCard,
  Wallet,
  FileText,
  Eye,
  Sparkles,
  ExternalLink,
  Layers,
  RefreshCw
} from 'lucide-react';
import { AdPackage, Tour } from '@toursales/types';
import { tourManageApi } from '../../../tour-manage/api/tourManageApi';
import { vendorAdsApi } from '../../vendorAdsApi';
import { vendorFinanceApi } from '../../../finance/vendorFinanceApi';
import './CreateAdModal.css';

interface CreateAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  packages: AdPackage[];
  preselectedPackageId?: string | null;
  availableBalance?: number;
  adDiscountPercent?: number;
  planName?: string;
}

const getPlanDiscountLabel = (discountPercent: number, planName?: string): string => {
  if (planName) {
    const clean = planName.replace(/\s*plan[ıi]?/i, '').trim();
    return `-${discountPercent}% ${clean}`;
  }
  if (discountPercent >= 20) return `-${discountPercent}% Korporativ`;
  if (discountPercent >= 15) return `-${discountPercent}% Biznes`;
  if (discountPercent >= 10) return `-${discountPercent}% Pro`;
  return `-${discountPercent}%`;
};

type PaymentMethodType = 'BALANCE' | 'CARD' | 'INVOICE';
type AdPositionType = 'VIP_LIST' | 'HERO' | 'SIDEBAR' | 'POPUP';

interface PositionOption {
  id: AdPositionType;
  label: string;
  desc: string;
  tourOnly?: boolean;
}

const UNIFIED_PLACEMENT_OPTIONS: PositionOption[] = [
  {
    id: 'HERO',
    label: 'Ana Səhifə Hero Banner',
    desc: 'Üst vitrində böyük banner (mövcud tur və ya fərdi brend banneri)'
  },
  {
    id: 'VIP_LIST',
    label: 'VIP Kataloq 1-ci Sıra (Tur Boost)',
    desc: 'Mövcud turunuzu axtarış və kataloqda qızıl VIP nişanı ilə önə çıxarır',
    tourOnly: true
  },
  {
    id: 'SIDEBAR',
    label: 'Yan Panel & Oxşar Turlar',
    desc: 'Tur səhifələrində tövsiyə edilən hədəfli reklam bloku'
  },
  {
    id: 'POPUP',
    label: 'Xüsusi Təklif Pəncərəsi (Popup)',
    desc: 'Müştəri portalında açılan diqqətçəkən kampaniya pəncərəsi'
  }
];

export const CreateAdModal: React.FC<CreateAdModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  packages,
  preselectedPackageId,
  availableBalance = 0,
  adDiscountPercent: adDiscountPercentProp,
  planName: planNameProp,
}) => {
  const [fetchedDiscount, setFetchedDiscount] = useState<number>(0);
  const [fetchedPlanName, setFetchedPlanName] = useState<string>('');
  const adDiscountPercent = adDiscountPercentProp ?? fetchedDiscount;
  const planName = planNameProp ?? fetchedPlanName;

  const [localPackages, setLocalPackages] = useState<AdPackage[]>(packages);
  const [packagesLoading, setPackagesLoading] = useState(false);
  const [packagesError, setPackagesError] = useState(false);

  const [position, setPosition] = useState<AdPositionType>('HERO');
  const [contentMode, setContentMode] = useState<'TOUR' | 'CUSTOM'>('TOUR');
  const [tours, setTours] = useState<Tour[]>([]);
  const [selectedTourId, setSelectedTourId] = useState<string>('');
  const [selectedPackageId, setSelectedPackageId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('BALANCE');

  // Banner / campaign content fields
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  // Bank card form state
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectivePackages = packages.length > 0 ? packages : localPackages;
  const effectiveContentMode: 'TOUR' | 'CUSTOM' = position === 'VIP_LIST' ? 'TOUR' : contentMode;

  useEffect(() => {
    if (packages.length > 0) {
      setLocalPackages(packages);
      setPackagesError(false);
    }
  }, [packages]);

  const fetchFallbackPackages = async () => {
    try {
      setPackagesLoading(true);
      setPackagesError(false);
      const list = await vendorAdsApi.getPackages();
      setLocalPackages(Array.isArray(list) ? list : []);
    } catch {
      setPackagesError(true);
    } finally {
      setPackagesLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');

    tourManageApi
      .getMyTours()
      .then((res) => {
        const tourList = res.data || [];
        setTours(tourList);
        if (tourList.length > 0) {
          setSelectedTourId((prev) => prev || tourList[0].id);
        } else {
          setContentMode('CUSTOM');
        }
      })
      .catch(() => {});

    if (adDiscountPercentProp === undefined) {
      vendorFinanceApi
        .getCurrentSubscription()
        .then((sub) => {
          setFetchedDiscount(Number(sub?.entitlements?.adDiscountPercent || 0));
          setFetchedPlanName(sub?.planName || '');
        })
        .catch(() => {});
    }

    if (packages.length === 0 && localPackages.length === 0) {
      fetchFallbackPackages();
    }
  }, [isOpen, adDiscountPercentProp]);

  useEffect(() => {
    if (!isOpen) return;
    if (preselectedPackageId && effectivePackages.some((p) => p.id === preselectedPackageId)) {
      setSelectedPackageId(preselectedPackageId);
    } else if (effectivePackages.length > 0) {
      setSelectedPackageId((prev) =>
        prev && effectivePackages.some((p) => p.id === prev) ? prev : effectivePackages[0].id
      );
    }
  }, [isOpen, preselectedPackageId, effectivePackages]);

  // When tour changes in TOUR mode, update defaults
  useEffect(() => {
    if (effectiveContentMode === 'TOUR' && selectedTourId) {
      const tour = tours.find((t) => t.id === selectedTourId);
      if (tour) {
        setTitle(tour.title);
        setImageUrl(extractImageList(tour.images)[0] || '');
        setLinkUrl(`/tours/${tour.id}`);
      }
    }
  }, [selectedTourId, effectiveContentMode, tours]);

  // Check balance and set initial payment method
  const currentPackage = effectivePackages.find((p) => p.id === selectedPackageId);
  const originalPackagePrice = Number(currentPackage?.price || 0);
  const packagePrice =
    adDiscountPercent > 0
      ? Number((originalPackagePrice * (1 - adDiscountPercent / 100)).toFixed(2))
      : originalPackagePrice;
  const hasEnoughBalance = availableBalance >= packagePrice;

  useEffect(() => {
    if (!hasEnoughBalance && paymentMethod === 'BALANCE') {
      // Auto-suggest CARD if balance is insufficient
      setPaymentMethod('CARD');
    }
  }, [hasEnoughBalance, packagePrice]);

  const selectedTour = tours.find((t) => t.id === selectedTourId);
  const displayTitle = title.trim() || selectedTour?.title || 'Seçilmiş VIP Ekskursiya Turu';
  const displayPrice = selectedTour ? (selectedTour.basePrice || (selectedTour as any).price || 85) : 120;
  const displayImage = resolveMediaUrl(
    imageUrl.trim(),
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800'
  );

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackageId) {
      setError('Zəhmət olmasa bir reklam paketi seçin.');
      return;
    }

    if (effectiveContentMode === 'TOUR' && !selectedTourId) {
      setError('Zəhmət olmasa reklam üçün tur seçin.');
      return;
    }

    if (effectiveContentMode === 'CUSTOM' && (!title.trim() || !imageUrl.trim())) {
      setError('Fərdi banner üçün başlıq və şəkil URL-i mütləqdir.');
      return;
    }

    if (paymentMethod === 'BALANCE' && !hasEnoughBalance) {
      setError(
        `Platforma balansınızda kifayət qədər vəsait yoxdur (${availableBalance} AZN). Zəhmət olmasa Bank Kartı və ya B2B Faktura ilə ödəyin.`
      );
      return;
    }

    const digitsOnly = cardNumber.replace(/\D/g, '');
    if (paymentMethod === 'CARD') {
      if (digitsOnly.length < 16) {
        setError('Zəhmət olmasa 16 rəqəmli bank kartı nömrəsini düzgün daxil edin.');
        return;
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        setError('Kartın bitmə tarixini MM/YY formatında daxil edin (məs: 08/28).');
        return;
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        setError('CVV kodunu (3 rəqəm) düzgün daxil edin.');
        return;
      }
    }

    try {
      setLoading(true);
      setError(null);

      await vendorAdsApi.purchaseAd({
        tourId: effectiveContentMode === 'TOUR' ? selectedTourId : undefined,
        packageId: selectedPackageId,
        position,
        title: title.trim() || selectedTour?.title || 'VIP Tur Kampaniyası',
        imageUrl: imageUrl.trim() || undefined,
        linkUrl: linkUrl.trim() || undefined,
        paymentMethod,
        ...(paymentMethod === 'CARD' ? { cardLast4: digitsOnly.slice(-4) } : {})
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          err?.message ||
          'Reklam yaradılarkən xəta baş verdi.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-dialog modal-dialog-wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-header-info">
            <div className="modal-header-badge">
              <Sparkles size={14} /> VIP Reklam & Vitrin Kampaniyası
            </div>
            <h3>Yeni Reklam Kampaniyası Başlat</h3>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body create-ad-modal-grid">
            {/* SOL SÜTUN: Parametrlər və Seçimlər */}
            <div className="ad-config-col">
              {error && (
                <div className="balance-warning alert-box" style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
                  <AlertCircle size={18} />
                  <span>{error}</span>
                </div>
              )}

              {/* Birləşdirilmiş Reklam Formatı və Yerləşmə Mövqeyi */}
              <div className="form-group">
                <label>Reklam Formatı və Yerləşmə Mövqeyi</label>
                <div className="position-select-grid">
                  {UNIFIED_PLACEMENT_OPTIONS.map((pos) => {
                    const isSelected = position === pos.id;
                    return (
                      <button
                        type="button"
                        key={pos.id}
                        aria-pressed={isSelected}
                        className={`position-chip ${isSelected ? 'active' : ''}`}
                        onClick={() => {
                          setPosition(pos.id);
                          if (pos.tourOnly) {
                            setContentMode('TOUR');
                          }
                        }}
                      >
                        <div className="position-chip-header">
                          <Layers size={15} />
                          <span className="position-chip-title">{pos.label}</span>
                          {isSelected && <CheckCircle size={14} className="chip-selected-icon" />}
                        </div>
                        <span className="position-chip-desc">{pos.desc}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tur və ya Fərdi Brend Banneri Məzmunu */}
              {effectiveContentMode === 'TOUR' && (
                <div className="form-group">
                  <div className="ad-tour-label-row">
                    <label>Reklam Ediləcək Tur</label>
                    {position !== 'VIP_LIST' && (
                      <label className="ad-custom-banner-toggle">
                        <input
                          type="checkbox"
                          checked={false}
                          onChange={() => setContentMode('CUSTOM')}
                        />
                        <span>Fərdi brend banneri istifadə et</span>
                      </label>
                    )}
                  </div>
                  {tours.length > 0 ? (
                    <select
                      value={selectedTourId}
                      onChange={(e) => setSelectedTourId(e.target.value)}
                      required
                    >
                      {tours.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.title} ({t.basePrice || (t as any).price || 0} AZN)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="empty-tours-hint">
                      <span>Hələ dərc olunmuş turunuz yoxdur. </span>
                      <Link to="/tours/new" className="ad-inline-create-link" onClick={onClose}>
                        Yeni Tur Yarat →
                      </Link>
                      {position !== 'VIP_LIST' && (
                        <span> və ya yuxarıdan fərdi brend banneri seçin.</span>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Fərdi Banner Sahələri */}
              {effectiveContentMode === 'CUSTOM' && (
                <>
                  <div className="ad-tour-label-row">
                    <label className="form-group-inline-title">Fərdi Brend Banneri Məlumatları</label>
                    {tours.length > 0 && (
                      <button
                        type="button"
                        className="ad-switch-to-tour-btn"
                        onClick={() => setContentMode('TOUR')}
                      >
                        Mövcud Turdan Seç →
                      </button>
                    )}
                  </div>
                  <div className="form-group">
                    <label>Kampaniya Başlığı</label>
                    <input
                      type="text"
                      placeholder="Məsələn: Payız Fürsətləri Şahdağ Turları"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Banner Şəkil URL-i</label>
                    <input
                      type="url"
                      placeholder="https://images.unsplash.com/..."
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Keçid Linki (Target URL)</label>
                    <input
                      type="text"
                      placeholder="/tours/shahdag-winter"
                      value={linkUrl}
                      onChange={(e) => setLinkUrl(e.target.value)}
                    />
                  </div>
                </>
              )}

              {/* Paket Seçimi */}
              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <span>VIP Reklam Paketi</span>
                  {adDiscountPercent > 0 && (
                    <span
                      style={{
                        background: '#ecfdf5',
                        color: '#059669',
                        border: '1px solid #a7f3d0',
                        padding: '0.1rem 0.5rem',
                        borderRadius: '9999px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                      }}
                    >
                      {getPlanDiscountLabel(adDiscountPercent, planName)}
                    </span>
                  )}
                </label>
                {packagesLoading ? (
                  <div className="package-select-grid">
                    {[1, 2, 3].map((idx) => (
                      <div key={idx} className="package-select-card package-skeleton">
                        <div className="package-skel-line short" />
                        <div className="package-skel-line price" />
                        <div className="package-skel-line" />
                      </div>
                    ))}
                  </div>
                ) : effectivePackages.length === 0 ? (
                  <div className="package-empty-box">
                    <span>
                      {packagesError
                        ? 'Reklam paketləri yüklənərkən xəta baş verdi.'
                        : 'Hazırda mövcud reklam paketi tapılmadı.'}
                    </span>
                    <button
                      type="button"
                      className="package-retry-btn"
                      onClick={fetchFallbackPackages}
                    >
                      <RefreshCw size={14} /> Yenidən yüklə
                    </button>
                  </div>
                ) : (
                  <div className="package-select-grid">
                    {effectivePackages.map((pkg) => {
                      const rawPrice = Number(pkg.price);
                      const finalPrice =
                        adDiscountPercent > 0
                          ? Number((rawPrice * (1 - adDiscountPercent / 100)).toFixed(2))
                          : rawPrice;
                      const isSelected = selectedPackageId === pkg.id;
                      const isVip =
                        pkg.id === 'ADP-14D' ||
                        pkg.durationDays === 14 ||
                        String(pkg.name || '').toLowerCase().includes('vip');
                      return (
                        <button
                          type="button"
                          key={pkg.id}
                          aria-pressed={isSelected}
                          className={`package-select-card ${isVip ? 'vip-card' : ''} ${isSelected ? 'active' : ''}`}
                          onClick={() => {
                            setSelectedPackageId(pkg.id);
                            setError(null);
                          }}
                        >
                          <div className="package-card-top">
                            <span className="package-select-name">{pkg.name || `${pkg.durationDays} Günlük`}</span>
                            {isVip && <span className="package-vip-tag">VIP</span>}
                            {isSelected && <CheckCircle size={15} className="package-selected-check" />}
                          </div>
                          <div className="package-select-price">
                            {adDiscountPercent > 0 && (
                              <span
                                style={{
                                  textDecoration: 'line-through',
                                  color: '#9ca3af',
                                  fontSize: '0.8em',
                                  marginRight: '0.35rem',
                                  fontWeight: 500,
                                }}
                              >
                                {rawPrice.toFixed(0)} AZN
                              </span>
                            )}
                            <span>{Number.isInteger(finalPrice) ? finalPrice.toFixed(0) : finalPrice.toFixed(2)} AZN</span>
                          </div>
                          <div className="package-select-duration">{pkg.durationDays} gün aktiv yayım</div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Multi-Metod Ödəniş Seçimi */}
              <div className="form-group">
                <label>Ödəniş Metodu</label>
                <div className="payment-method-selector">
                  {/* Platforma Balansı */}
                  <div
                    className={`payment-method-card ${paymentMethod === 'BALANCE' ? 'active' : ''} ${!hasEnoughBalance ? 'disabled-balance' : ''}`}
                    onClick={() => setPaymentMethod('BALANCE')}
                  >
                    <div className="payment-method-header">
                      <div className="payment-method-icon">
                        <Wallet size={18} />
                      </div>
                      <div className="payment-method-info">
                        <div className="payment-method-name">Platforma Balansı</div>
                        <div className="payment-method-sub">
                          Mövcud: <strong>{availableBalance.toFixed(2)} AZN</strong>
                        </div>
                      </div>
                    </div>
                    {hasEnoughBalance ? (
                      <span className="payment-badge success">Kifayətdir</span>
                    ) : (
                      <span className="payment-badge danger">Qeyri-kafi</span>
                    )}
                  </div>

                  {/* Onlayn Bank Kartı */}
                  <div
                    className={`payment-method-card ${paymentMethod === 'CARD' ? 'active' : ''}`}
                    onClick={() => setPaymentMethod('CARD')}
                  >
                    <div className="payment-method-header">
                      <div className="payment-method-icon card-icon">
                        <CreditCard size={18} />
                      </div>
                      <div className="payment-method-info">
                        <div className="payment-method-name">Bank Kartı (Onlayn)</div>
                        <div className="payment-method-sub">Visa, MasterCard, Birkart (0% komissiya)</div>
                      </div>
                    </div>
                    <span className="payment-badge info">Dərhal</span>
                  </div>

                  {/* B2B Hesab-Faktura */}
                  <div
                    className={`payment-method-card ${paymentMethod === 'INVOICE' ? 'active' : ''}`}
                    onClick={() => setPaymentMethod('INVOICE')}
                  >
                    <div className="payment-method-header">
                      <div className="payment-method-icon invoice-icon">
                        <FileText size={18} />
                      </div>
                      <div className="payment-method-info">
                        <div className="payment-method-name">B2B Hesab-Faktura</div>
                        <div className="payment-method-sub">Rəsmi VÖEN & Bank köçürməsi üçün</div>
                      </div>
                    </div>
                    <span className="payment-badge neutral">Faktura</span>
                  </div>
                </div>

                {paymentMethod === 'CARD' && (
                  <div className="ad-card-form-box">
                    <div className="form-group">
                      <label>Kart Nömrəsi</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="4169 7388 •••• ••••"
                        maxLength={19}
                        value={cardNumber}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/\D/g, '').slice(0, 16);
                          setCardNumber(raw.replace(/(.{4})/g, '$1 ').trim());
                        }}
                      />
                    </div>
                    <div className="ad-card-form-row">
                      <div className="form-group">
                        <label>Bitmə Tarixi (MM/YY)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="08/28"
                          maxLength={5}
                          value={cardExpiry}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
                            setCardExpiry(raw.length > 2 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw);
                          }}
                        />
                      </div>
                      <div className="form-group">
                        <label>CVV</label>
                        <input
                          type="password"
                          inputMode="numeric"
                          placeholder="•••"
                          maxLength={3}
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 3))}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Maliyyə Xülasəsi Qutusu */}
              <div className="balance-check-card">
                {adDiscountPercent > 0 ? (
                  <>
                    <div className="balance-row">
                      <span>Standart Paket Qiyməti:</span>
                      <span style={{ textDecoration: 'line-through', color: '#9ca3af' }}>
                        {originalPackagePrice.toFixed(2)} AZN
                      </span>
                    </div>
                    <div className="balance-row">
                      <span>Plan Endirimi ({getPlanDiscountLabel(adDiscountPercent, planName)}):</span>
                      <span style={{ color: '#059669', fontWeight: 600 }}>
                        -{(originalPackagePrice - packagePrice).toFixed(2)} AZN
                      </span>
                    </div>
                    <div className="balance-row">
                      <span>Yekun Paket Qiyməti:</span>
                      <span className="price-tag-value">{packagePrice.toFixed(2)} AZN</span>
                    </div>
                  </>
                ) : (
                  <div className="balance-row">
                    <span>Seçilmiş Paket Qiyməti:</span>
                    <span className="price-tag-value">{packagePrice.toFixed(2)} AZN</span>
                  </div>
                )}
                {paymentMethod === 'BALANCE' && (
                  <>
                    <div className="balance-row">
                      <span>Mövcud Balans:</span>
                      <span>{availableBalance.toFixed(2)} AZN</span>
                    </div>
                    <div className="balance-row total">
                      <span>Ödənişdən Sonrakı Qalıq:</span>
                      <span style={{ color: hasEnoughBalance ? '#059669' : '#dc2626' }}>
                        {(availableBalance - packagePrice).toFixed(2)} AZN
                      </span>
                    </div>
                  </>
                )}
                {paymentMethod === 'CARD' && (
                  <div className="balance-row total">
                    <span>Kartdan çıxılacaq məbləğ:</span>
                    <span style={{ color: '#2563eb' }}>{packagePrice.toFixed(2)} AZN (Dərhal)</span>
                  </div>
                )}
                {paymentMethod === 'INVOICE' && (
                  <div className="balance-row total">
                    <span>Faktura Məbləği:</span>
                    <span style={{ color: '#7c3aed' }}>{packagePrice.toFixed(2)} AZN (Ödəniş tapşırığı)</span>
                  </div>
                )}
              </div>
            </div>

            {/* SAĞ SÜTUN: Canlı Banner Mockup & Proqnozlaşdırma */}
            <div className="ad-preview-col">
              <div className="preview-sticky-wrap">
                {/* 1. Canlı Banner Önizləməsi */}
                <div className="preview-container">
                  <div className="preview-header">
                    <div className="preview-title">
                      <Eye size={16} /> Canlı Reklam Mockup Önizləməsi
                    </div>
                    <span className="preview-position-tag">{position} REJİMİ</span>
                  </div>

                  {/* HERO Mockup */}
                  {position === 'HERO' && (
                    <div className="mockup-hero-banner" style={{ backgroundImage: `url(${displayImage})` }}>
                      <div className="mockup-hero-overlay">
                        <div className="mockup-hero-badge">
                          <Sparkles size={13} /> ƏN ÇOX BAXILAN TƏKLİF
                        </div>
                        <h4 className="mockup-hero-title">{displayTitle}</h4>
                        <div className="mockup-hero-footer">
                          <div className="mockup-hero-price">
                            <span className="price-label">Başlanğıc:</span>
                            <span className="price-val">{displayPrice} AZN</span>
                          </div>
                          <button type="button" className="mockup-hero-btn">
                            İndi Rezerv Et <ExternalLink size={13} />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* VIP_LIST Mockup */}
                  {position === 'VIP_LIST' && (
                    <div className="mockup-vip-card">
                      <div className="mockup-vip-badge">VIP SPONSORLU TUR</div>
                      <div className="mockup-vip-img-box">
                        <img src={displayImage} alt={displayTitle} />
                        <div className="mockup-vip-price-tag">{displayPrice} AZN</div>
                      </div>
                      <div className="mockup-vip-content">
                        <h5>{displayTitle}</h5>
                        <p className="mockup-vip-agency">Rəsmi Təsdiqlənmiş Turizm Agentliyi</p>
                      </div>
                    </div>
                  )}

                  {/* SIDEBAR Mockup */}
                  {position === 'SIDEBAR' && (
                    <div className="mockup-sidebar-card">
                      <div className="mockup-sidebar-badge">TÖVSİYƏ EDİLƏN</div>
                      <div className="mockup-sidebar-inner">
                        <img src={displayImage} alt={displayTitle} />
                        <div className="mockup-sidebar-info">
                          <h6>{displayTitle}</h6>
                          <div className="mockup-sidebar-price">{displayPrice} AZN-dən</div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* POPUP Mockup */}
                  {position === 'POPUP' && (
                    <div className="mockup-popup-box">
                      <div className="mockup-popup-close">X</div>
                      <img src={displayImage} alt={displayTitle} className="mockup-popup-img" />
                      <div className="mockup-popup-body">
                        <span className="mockup-popup-tag">XÜSUSİ FÜRSƏT</span>
                        <h6>{displayTitle}</h6>
                        <div className="mockup-popup-price">{displayPrice} AZN</div>
                        <button type="button" className="mockup-popup-btn">
                          Yerinizi Ayırın
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="modal-actions">
            <Button variant="secondary" onClick={onClose} disabled={loading}>
              Ləğv et
            </Button>
            <Button
              variant="primary"
              type="submit"
              isLoading={loading}
              disabled={loading || (paymentMethod === 'BALANCE' && !hasEnoughBalance)}
            >
              <Zap size={16} style={{ marginRight: 6 }} />
              {paymentMethod === 'BALANCE' && `Balansdan Ödə və Başlat (${packagePrice} AZN)`}
              {paymentMethod === 'CARD' && `Kartla Ödə və Dərhal Başlat (${packagePrice} AZN)`}
              {paymentMethod === 'INVOICE' && `Hesab-Faktura Tərtib Et (${packagePrice} AZN)`}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
