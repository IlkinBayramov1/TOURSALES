'use client';

import React, { useState, useEffect } from 'react';
import { CreditCard, ShieldCheck, Globe, Lock, AlertCircle } from 'lucide-react';
import './PaymentMethodSelector.css';

export interface CardDetails {
  cardNumber: string;
  expiry: string;
  cvv: string;
}

export interface CardValidationErrors {
  cardNumber?: string;
  expiry?: string;
  cvv?: string;
}

interface PaymentMethodSelectorProps {
  totalAmount?: number;
  currency?: string;
  isForeignTour?: boolean;
  cardDetails: CardDetails;
  onCardDetailsChange: (details: CardDetails) => void;
  showValidationErrors?: boolean;
  onValidationChange?: (isValid: boolean) => void;
}

function isValidLuhn(digits: string): boolean {
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validateCardDetails(details: CardDetails): CardValidationErrors {
  const errors: CardValidationErrors = {};
  const rawNumber = details.cardNumber.replace(/\s+/g, '');

  if (!rawNumber) {
    errors.cardNumber = 'Kart nömrəsini daxil edin';
  } else if (!/^\d{16}$/.test(rawNumber)) {
    errors.cardNumber = 'Kart nömrəsi 16 rəqəmdən ibarət olmalıdır';
  } else if (!isValidLuhn(rawNumber)) {
    errors.cardNumber = 'Kart nömrəsi etibarsızdır';
  }

  const expiry = details.expiry.trim();
  if (!expiry) {
    errors.expiry = 'Bitmə tarixini daxil edin';
  } else if (!/^\d{2}\/\d{2}$/.test(expiry)) {
    errors.expiry = 'Düzgün tarix daxil edin (MM/YY)';
  } else {
    const [mmStr, yyStr] = expiry.split('/');
    const month = parseInt(mmStr, 10);
    const year = 2000 + parseInt(yyStr, 10);
    if (month < 1 || month > 12) {
      errors.expiry = 'Ay 01-12 aralığında olmalıdır';
    } else {
      const now = new Date();
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      if (year < currentYear || (year === currentYear && month < currentMonth)) {
        errors.expiry = 'Kartın istifadə müddəti bitmişdir';
      }
    }
  }

  const cvv = details.cvv.trim();
  if (!cvv) {
    errors.cvv = 'CVV kodunu daxil edin';
  } else if (!/^\d{3}$/.test(cvv)) {
    errors.cvv = 'CVV 3 rəqəmdən ibarət olmalıdır';
  }

  return errors;
}

export function isCardDetailsValid(details: CardDetails): boolean {
  const errors = validateCardDetails(details);
  return !errors.cardNumber && !errors.expiry && !errors.cvv;
}

function formatCardNumber(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiry(value: string, prevValue: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return '';
  if (digits.length <= 2) {
    if (prevValue.endsWith('/') && value.length < prevValue.length) {
      return digits.slice(0, 1);
    }
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export const PaymentMethodSelector: React.FC<PaymentMethodSelectorProps> = ({
  totalAmount = 0,
  currency = 'AZN',
  isForeignTour = false,
  cardDetails,
  onCardDetailsChange,
  showValidationErrors = false,
  onValidationChange,
}) => {
  const [touched, setTouched] = useState<{
    cardNumber: boolean;
    expiry: boolean;
    cvv: boolean;
  }>({
    cardNumber: false,
    expiry: false,
    cvv: false,
  });

  const errors = validateCardDetails(cardDetails);
  const isValid = !errors.cardNumber && !errors.expiry && !errors.cvv;

  useEffect(() => {
    onValidationChange?.(isValid);
  }, [isValid, onValidationChange]);

  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatCardNumber(e.target.value);
    onCardDetailsChange({ ...cardDetails, cardNumber: formatted });
  };

  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatExpiry(e.target.value, cardDetails.expiry);
    onCardDetailsChange({ ...cardDetails, expiry: formatted });
  };

  const handleCvvChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
    onCardDetailsChange({ ...cardDetails, cvv: digits });
  };

  const showCardNumberError = (touched.cardNumber || showValidationErrors) && errors.cardNumber;
  const showExpiryError = (touched.expiry || showValidationErrors) && errors.expiry;
  const showCvvError = (touched.cvv || showValidationErrors) && errors.cvv;

  return (
    <div className="web-payment-selector-wrapper">
      <div className="web-payment-selector-heading-wrap">
        <h3 className="web-step-heading">Ödəniş Məlumatları</h3>
        <span className="web-payment-secure-badge">
          <ShieldCheck size={16} /> 256-Bit SSL Şifrələnmə
        </span>
      </div>

      {isForeignTour && totalAmount > 0 && (
        <div className="web-foreign-currency-estimate">
          <div className="estimate-currency-icon-badge">
            <Globe size={18} />
          </div>
          <div className="estimate-currency-body">
            <div className="estimate-currency-top">
              <span className="estimate-currency-title">Valyuta Ekvivalenti:</span>
              <div className="estimate-currency-chips">
                <span className="currency-chip">≈ ${(totalAmount / 1.70).toFixed(2)} USD</span>
                <span className="currency-chip">≈ €{(totalAmount / 1.85).toFixed(2)} EUR</span>
              </div>
            </div>
            <span className="estimate-currency-note">
              Hesablaşma {currency} ilə aparılır. Bankınızın kart məzənnəsinə uyğun konvertasiya oluna bilər.
            </span>
          </div>
        </div>
      )}

      <div className="web-card-payment-box">
        <div className="web-card-box-header">
          <div className="web-card-box-title-group">
            <div className="web-payment-option-icon active">
              <CreditCard size={22} />
            </div>
            <div>
              <strong className="web-card-box-title">Bank Kartı</strong>
              <p className="web-card-box-subtitle">
                Visa, Mastercard və yerli bank kartları ilə təhlükəsiz onlayn ödəniş
              </p>
            </div>
          </div>
          <div className="web-card-brand-badges">
            <span className="web-card-brand-pill">VISA</span>
            <span className="web-card-brand-pill">Mastercard</span>
          </div>
        </div>

        <div className="web-card-form-body">
          <div className="web-card-input-group">
            <label htmlFor="checkout-card-number" className="web-card-label">
              Kart Nömrəsi
            </label>
            <div className={`web-card-input-wrap ${showCardNumberError ? 'has-error' : ''}`}>
              <CreditCard size={18} className="web-card-input-icon" />
              <input
                id="checkout-card-number"
                type="text"
                inputMode="numeric"
                autoComplete="cc-number"
                placeholder="0000 0000 0000 0000"
                maxLength={19}
                value={cardDetails.cardNumber}
                onChange={handleCardNumberChange}
                onBlur={() => setTouched((prev) => ({ ...prev, cardNumber: true }))}
                className="web-card-input"
              />
            </div>
            {showCardNumberError && (
              <span className="web-card-error-text">
                <AlertCircle size={13} /> {errors.cardNumber}
              </span>
            )}
          </div>

          <div className="web-card-form-row">
            <div className="web-card-input-group">
              <label htmlFor="checkout-card-expiry" className="web-card-label">
                Bitmə Tarixi (MM/YY)
              </label>
              <div className={`web-card-input-wrap ${showExpiryError ? 'has-error' : ''}`}>
                <input
                  id="checkout-card-expiry"
                  type="text"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  placeholder="MM/YY"
                  maxLength={5}
                  value={cardDetails.expiry}
                  onChange={handleExpiryChange}
                  onBlur={() => setTouched((prev) => ({ ...prev, expiry: true }))}
                  className="web-card-input no-icon"
                />
              </div>
              {showExpiryError && (
                <span className="web-card-error-text">
                  <AlertCircle size={13} /> {errors.expiry}
                </span>
              )}
            </div>

            <div className="web-card-input-group">
              <label htmlFor="checkout-card-cvv" className="web-card-label">
                CVV
              </label>
              <div className={`web-card-input-wrap ${showCvvError ? 'has-error' : ''}`}>
                <Lock size={16} className="web-card-input-icon" />
                <input
                  id="checkout-card-cvv"
                  type="password"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  placeholder="•••"
                  maxLength={3}
                  value={cardDetails.cvv}
                  onChange={handleCvvChange}
                  onBlur={() => setTouched((prev) => ({ ...prev, cvv: true }))}
                  className="web-card-input"
                />
              </div>
              {showCvvError && (
                <span className="web-card-error-text">
                  <AlertCircle size={13} /> {errors.cvv}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
