import React, { useEffect, useState } from 'react';
import { Button, Spinner } from '@toursales/ui';
import {
  Wallet,
  CreditCard,
  Building2,
  AlertCircle,
  Check,
  Upload,
  FileCheck2,
  Copy,
  ShieldCheck,
  Info,
} from 'lucide-react';
import {
  PlatformBankDetails,
  WalletTopUpResponse,
  vendorFinanceApi,
} from '../../vendorFinanceApi';
import './WalletTopUpModal.css';

interface WalletTopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentBalance?: number;
  currency?: string;
  onSuccess: (response: WalletTopUpResponse) => void;
}

const PRESET_AMOUNTS = [50, 100, 250, 500];

const formatCardNumber = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
};

const formatExpiry = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
};

export const WalletTopUpModal: React.FC<WalletTopUpModalProps> = ({
  isOpen,
  onClose,
  currentBalance = 0,
  currency = 'AZN',
  onSuccess,
}) => {
  const [amountInput, setAmountInput] = useState<string>('100');
  const [paymentMethod, setPaymentMethod] = useState<'CARD' | 'BANK_TRANSFER'>('CARD');

  // Card fields
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  // Bank transfer fields
  const [bankDetails, setBankDetails] = useState<PlatformBankDetails | null>(null);
  const [bankLoading, setBankLoading] = useState(false);
  const [bankError, setBankError] = useState<string | null>(null);
  const [copiedIban, setCopiedIban] = useState(false);
  const [proofUrl, setProofUrl] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [paymentReference, setPaymentReference] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setAmountInput('100');
    setPaymentMethod('CARD');
    setCardNumber('');
    setCardExpiry('');
    setCardCvv('');
    setProofUrl('');
    setProofFileName('');
    setPaymentReference('');
    setError(null);
    setCopiedIban(false);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || paymentMethod !== 'BANK_TRANSFER' || bankDetails) return;
    let active = true;
    const loadBankDetails = async () => {
      try {
        setBankLoading(true);
        setBankError(null);
        const data = await vendorFinanceApi.getPlatformBankDetails();
        if (active) setBankDetails(data);
      } catch {
        if (active) setBankError('Platformanın bank rekvizitləri yüklənə bilmədi.');
      } finally {
        if (active) setBankLoading(false);
      }
    };
    loadBankDetails();
    return () => {
      active = false;
    };
  }, [isOpen, paymentMethod, bankDetails]);

  if (!isOpen) return null;

  const parsedAmount = Number(amountInput);
  const isAmountValid = Number.isFinite(parsedAmount) && parsedAmount >= 10 && parsedAmount <= 50000;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isAmountValid) {
      setError('Balans artırma məbləği minimum 10 AZN, maksimum 50,000 AZN olmalıdır.');
      return;
    }

    if (paymentMethod === 'CARD') {
      const cardErr = validateCardFields();
      if (cardErr) {
        setError(cardErr);
        return;
      }
    }

    try {
      setSubmitting(true);
      const cardDigits = cardNumber.replace(/\D/g, '');
      const res = await vendorFinanceApi.topUpWallet({
        amount: Math.round(parsedAmount * 100) / 100,
        paymentMethod,
        cardLast4: paymentMethod === 'CARD' ? cardDigits.slice(-4) : undefined,
        proofUrl: paymentMethod === 'BANK_TRANSFER' && proofUrl ? proofUrl : undefined,
        paymentReference:
          paymentMethod === 'BANK_TRANSFER' && paymentReference.trim()
            ? paymentReference.trim()
            : undefined,
      });
      onSuccess(res);
      onClose();
    } catch (err: any) {
      setError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Balans artırılarkən xəta baş verdi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="topup-modal-overlay" onClick={onClose}>
      <div className="topup-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="topup-modal-header">
          <div>
            <div className="topup-header-badge">
              <Wallet size={13} />
              <span>Şirkət Cüzdanı</span>
            </div>
            <h3>Balans Artırma</h3>
            <p>Abunəlik ödənişləri və platforma xərcləri üçün balansınızı artırın</p>
          </div>
          <button type="button" className="topup-close-btn" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="topup-balance-banner">
          <span>Cari Mövcud Balans:</span>
          <strong>
            {currentBalance.toFixed(2)} {currency}
          </strong>
        </div>

        {error && (
          <div className="topup-error-banner">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="topup-form">
          {/* Amount Selection */}
          <div className="topup-field-group">
            <label>Artırılacaq Məbləğ ({currency}) *</label>
            <div className="topup-presets">
              {PRESET_AMOUNTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`topup-preset-btn ${Number(amountInput) === preset ? 'active' : ''}`}
                  onClick={() => setAmountInput(String(preset))}
                >
                  +{preset} {currency}
                </button>
              ))}
            </div>
            <div className="topup-amount-input-wrap">
              <input
                type="number"
                min={10}
                max={50000}
                step="0.01"
                placeholder="100.00"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                required
              />
              <span className="topup-currency-tag">{currency}</span>
            </div>
            <small className="topup-field-hint">Minimum: 10 AZN • Maksimum: 50,000 AZN</small>
          </div>

          {/* Payment Method Switch */}
          <div className="topup-field-group">
            <label>Ödəniş Üsulu</label>
            <div className="topup-method-tabs">
              <button
                type="button"
                className={`topup-method-tab ${paymentMethod === 'CARD' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('CARD')}
              >
                <CreditCard size={16} />
                <span>Bank Kartı ilə Dərhal Artır</span>
              </button>
              <button
                type="button"
                className={`topup-method-tab ${paymentMethod === 'BANK_TRANSFER' ? 'active' : ''}`}
                onClick={() => setPaymentMethod('BANK_TRANSFER')}
              >
                <Building2 size={16} />
                <span>B2B Qaimə / Bank Köçürməsi</span>
              </button>
            </div>
          </div>

          {/* Method 1: CARD */}
          {paymentMethod === 'CARD' && (
            <div className="topup-method-panel card-panel">
              <div className="topup-card-notice">
                <ShieldCheck size={15} />
                <span>Ödəniş təsdiqlənən kimi məbləğ dərhal balansınıza oturacaq.</span>
              </div>

              <div className="topup-card-grid">
                <div className="topup-input-col full">
                  <label>Kart Nömrəsi</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="4169 7388 •••• ••••"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                    maxLength={19}
                    required
                  />
                </div>
                <div className="topup-input-col">
                  <label>Bitmə Tarixi (AA/İİ)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="08/28"
                    value={cardExpiry}
                    onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                    maxLength={5}
                    required
                  />
                </div>
                <div className="topup-input-col">
                  <label>CVV / CVC</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="•••"
                    value={cardCvv}
                    onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    maxLength={4}
                    required
                  />
                </div>
              </div>
            </div>
          )}

          {/* Method 2: BANK_TRANSFER */}
          {paymentMethod === 'BANK_TRANSFER' && (
            <div className="topup-method-panel transfer-panel">
              <div className="topup-transfer-info">
                <Info size={15} />
                <span>
                  Aşağıdakı rəsmi platforma hesabına köçürmə edin. Admin təsdiqindən sonra balansınız artırılacaq.
                </span>
              </div>

              {bankLoading ? (
                <div className="topup-bank-loading">
                  <Spinner size="sm" />
                  <span>Bank rekvizitləri yüklənir...</span>
                </div>
              ) : bankError ? (
                <div className="topup-bank-error">{bankError}</div>
              ) : bankDetails ? (
                <div className="topup-bank-box">
                  <div className="topup-bank-row">
                    <span>Alan Şirkət:</span>
                    <strong>{bankDetails.recipientName}</strong>
                  </div>
                  <div className="topup-bank-row">
                    <span>VÖEN:</span>
                    <strong className="font-mono">{bankDetails.recipientVoen}</strong>
                  </div>
                  <div className="topup-bank-row">
                    <span>Bank:</span>
                    <strong>
                      {bankDetails.bankName} ({bankDetails.swift})
                    </strong>
                  </div>
                  <div className="topup-bank-row">
                    <span>IBAN:</span>
                    <div className="topup-iban-copy">
                      <strong className="font-mono">{bankDetails.iban}</strong>
                      <button
                        type="button"
                        className="topup-copy-btn"
                        onClick={handleCopyIban}
                        title="IBAN kopyala"
                      >
                        {copiedIban ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </div>
                  </div>
                  {bankDetails.supportNote && (
                    <div className="topup-support-note">{bankDetails.supportNote}</div>
                  )}
                </div>
              ) : null}

              <div className="topup-proof-row">
                <label>Ödəniş Qəbzi (İstəyə bağlı — JPG, PNG, PDF)</label>
                <label className={`topup-upload-btn ${uploadingProof ? 'disabled' : ''}`}>
                  {uploadingProof ? (
                    <>
                      <Spinner size="sm" />
                      <span>Yüklənir...</span>
                    </>
                  ) : proofUrl ? (
                    <>
                      <FileCheck2 size={15} className="text-success" />
                      <span>{proofFileName || 'Qəbz yükləndi'}</span>
                    </>
                  ) : (
                    <>
                      <Upload size={15} />
                      <span>Qəbz Faylı Seç</span>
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
              </div>

              <div className="topup-input-col">
                <label>Ödəniş Tapşırığı № / Qeyd (İstəyə bağlı)</label>
                <input
                  type="text"
                  placeholder="Məs: Ödəniş tapşırığı #45891"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  maxLength={120}
                />
              </div>
            </div>
          )}

          <div className="topup-actions">
            <Button variant="secondary" type="button" onClick={onClose} disabled={submitting}>
              Ləğv et
            </Button>
            <Button
              variant="primary"
              type="submit"
              isLoading={submitting}
              disabled={!isAmountValid || uploadingProof}
            >
              {paymentMethod === 'CARD'
                ? `${isAmountValid ? parsedAmount.toFixed(2) : '0.00'} ${currency} Dərhal Artır`
                : 'B2B Balans Sorğusu Göndər'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
