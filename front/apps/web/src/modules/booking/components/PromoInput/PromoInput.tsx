'use client';

import React, { useState, useEffect } from 'react';
import { Tag, Check, X, AlertCircle } from 'lucide-react';
import { Button } from '@toursales/ui';
import { useCurrency } from '@/shared/context/CurrencyContext';
import './PromoInput.css';

interface PromoInputProps {
  onApplyPromo: (code: string) => void;
  onRemovePromo?: () => void;
  appliedPromo?: string;
  discountAmount?: number;
  promoError?: string | null;
}

export const PromoInput: React.FC<PromoInputProps> = ({
  onApplyPromo,
  onRemovePromo,
  appliedPromo,
  discountAmount,
  promoError,
}) => {
  const { formatPrice } = useCurrency();
  const [code, setCode] = useState(appliedPromo || '');

  useEffect(() => {
    setCode(appliedPromo || '');
  }, [appliedPromo]);

  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim()) {
      onApplyPromo(code.trim().toUpperCase());
    }
  };

  return (
    <div className="web-promo-container">
      <form className="web-promo-form" onSubmit={handleApply}>
        <div className="web-promo-input-wrapper">
          <Tag size={16} className="web-promo-icon" />
          <input
            type="text"
            placeholder="Promo kod daxil edin"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="web-promo-input"
          />
        </div>
        <Button type="submit" variant="secondary" size="sm">
          Tətbiq et
        </Button>
      </form>

      {promoError && (
        <div className="web-promo-error" style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#dc2626', fontSize: '0.82rem', marginTop: 6 }}>
          <AlertCircle size={14} />
          <span>{promoError}</span>
        </div>
      )}

      {appliedPromo && !promoError && (
        <div className="web-promo-applied" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Check size={14} />
            <span>
              <strong>{appliedPromo}</strong> promo kodu tətbiq edildi
              {discountAmount ? ` (-${formatPrice(discountAmount)})` : ''}
            </span>
          </span>
          {onRemovePromo && (
            <button
              type="button"
              onClick={onRemovePromo}
              aria-label="Promo kodu sil"
              style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
