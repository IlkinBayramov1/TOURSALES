'use client';

import React from 'react';
import { PriceCalculationResult } from '@toursales/types';
import { useCurrency } from '@/shared/context/CurrencyContext';
import './DynamicPriceBreakdown.css';

interface DynamicPriceBreakdownProps {
  breakdown: PriceCalculationResult | null;
  seatsCount: number;
  packageName?: string | null;
}

export const DynamicPriceBreakdown: React.FC<DynamicPriceBreakdownProps> = ({
  breakdown,
  seatsCount,
  packageName,
}) => {
  const { format } = useCurrency();

  if (!breakdown) {
    return (
      <div className="web-price-breakdown-box">
        <span className="web-price-placeholder">Oturacaq seçdikdə qiymət hesablanacaq</span>
      </div>
    );
  }

  const subtotal = Number(breakdown.subtotal ?? (breakdown as any).totalAmountAZN ?? 0);
  const totalPrice = Number(breakdown.totalPrice ?? (breakdown as any).totalAmountAZN ?? subtotal);
  const earlyBirdDiscount = Number(breakdown.earlyBirdDiscount || 0);
  const loyaltyDiscount = Number(breakdown.loyaltyDiscount || 0);
  const promoDiscount = Number(breakdown.promoDiscount || (breakdown as any).promoDiscountAZN || 0);
  const effectivePackageName = breakdown.packageName || packageName || null;

  return (
    <div className="web-price-breakdown-box">
      <h4 className="web-breakdown-heading">Qiymət Hesablaması</h4>

      <div className="web-breakdown-row">
        <span>
          {effectivePackageName
            ? `${effectivePackageName} (${seatsCount} oturacaq)`
            : `Baza qiymət (${seatsCount} oturacaq)`}
        </span>
        <span>{format(subtotal)}</span>
      </div>

      {earlyBirdDiscount > 0 && (
        <div className="web-breakdown-row discount">
          <span>Erkən Rezervasiya (-20%)</span>
          <span>-{format(earlyBirdDiscount)}</span>
        </div>
      )}

      {loyaltyDiscount > 0 && (
        <div className="web-breakdown-row discount">
          <span>Loyallıq Xal Endirimi</span>
          <span>-{format(loyaltyDiscount)}</span>
        </div>
      )}

      {promoDiscount > 0 && (
        <div className="web-breakdown-row discount">
          <span>Promokod Endirimi</span>
          <span>-{format(promoDiscount)}</span>
        </div>
      )}

      <div className="web-breakdown-divider" />

      <div className="web-breakdown-row total">
        <strong>Yekun Məbləğ</strong>
        <strong className="total-amount">{format(totalPrice)}</strong>
      </div>
    </div>
  );
};
