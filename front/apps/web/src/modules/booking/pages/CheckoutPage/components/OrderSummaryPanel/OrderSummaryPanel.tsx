'use client';

import React from 'react';
import { Tour, PassengerInfo, PriceCalculationResult } from '@toursales/types';
import { Card, Button, Badge } from '@toursales/ui';
import { ShieldCheck, ArrowRight, User, Layers, CheckCircle2 } from 'lucide-react';
import { DynamicPriceBreakdown } from '@/modules/booking/components/DynamicPriceBreakdown/DynamicPriceBreakdown';
import { PromoInput } from '@/modules/booking/components/PromoInput/PromoInput';
import './OrderSummaryPanel.css';

interface OrderSummaryPanelProps {
  tour: Tour;
  passengers: PassengerInfo[];
  priceBreakdown: PriceCalculationResult | null;
  onPay: () => void;
  isLoading: boolean;
  paymentScheme?: 'FULL' | 'DEPOSIT';
  depositAmount?: number;
  remainingAmount?: number;
  promoCode?: string;
  promoError?: string | null;
  onApplyPromo?: (code: string) => void;
  onRemovePromo?: () => void;
  packageName?: string | null;
  packageInclusions?: string[];
}

export const OrderSummaryPanel: React.FC<OrderSummaryPanelProps> = ({
  tour,
  passengers,
  priceBreakdown,
  onPay,
  isLoading,
  paymentScheme = 'FULL',
  depositAmount,
  remainingAmount,
  promoCode,
  promoError,
  onApplyPromo,
  onRemovePromo,
  packageName,
  packageInclusions,
}) => {
  const isDeposit = paymentScheme === 'DEPOSIT' && depositAmount !== undefined;
  const isForeign = tour.type === 'FOREIGN';

  const resolvedPackageName = packageName || priceBreakdown?.packageName || null;
  const resolvedPackageInclusions =
    packageInclusions && packageInclusions.length > 0
      ? packageInclusions
      : Array.isArray(priceBreakdown?.packageInclusions)
      ? priceBreakdown!.packageInclusions
      : [];

  return (
    <Card variant="glass" className="web-order-summary-panel">
      <h3 className="web-order-summary-title">Sifariş Xülasəsi</h3>

      {resolvedPackageName && (
        <div className="web-order-package-summary">
          <div className="web-order-package-header">
            <span className="web-order-section-label">Seçilmiş Paket</span>
            <Badge variant="info" size="sm" pill>
              <Layers size={11} /> {resolvedPackageName}
            </Badge>
          </div>
          {resolvedPackageInclusions.length > 0 && (
            <ul className="web-order-package-inclusions">
              {resolvedPackageInclusions.map((inc, idx) => (
                <li key={idx}>
                  <CheckCircle2 size={13} className="web-order-package-check" />
                  <span>{inc}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="web-order-passenger-summary">
        <span className="web-order-section-label">Qeydiyyatdan keçən sərnişinlər:</span>
        <div className="web-order-passenger-list">
          {passengers.map((p, idx) => (
            <div key={p.seatNumber || idx} className="web-order-passenger-item">
              <User size={14} />
              <div className="web-order-passenger-details">
                <span>
                  <strong>{isForeign ? `Sərnişin ${idx + 1}:` : `Yer ${p.seatNumber}:`}</strong> {p.fullName || 'Adsız'}
                </span>
                {(p.finCode || p.idNumber) && (
                  <span className="web-order-passenger-tag">
                    FİN: {p.finCode || p.idNumber}
                  </span>
                )}
                {p.passportNumber && (
                  <span className="web-order-passenger-tag passport">
                    Pasport: {p.passportNumber}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {onApplyPromo && (
        <div style={{ margin: '12px 0' }}>
          <PromoInput
            onApplyPromo={onApplyPromo}
            onRemovePromo={onRemovePromo}
            appliedPromo={promoCode}
            discountAmount={priceBreakdown?.promoDiscount}
            promoError={promoError}
          />
        </div>
      )}

      <DynamicPriceBreakdown
        breakdown={priceBreakdown}
        seatsCount={passengers.length}
        packageName={resolvedPackageName}
      />

      {isDeposit && (
        <div className="web-order-deposit-breakdown-box">
          <div className="deposit-row now">
            <span>İndi Ödəniləcək (30%):</span>
            <strong>{depositAmount.toFixed(2)} {tour.currency || 'AZN'}</strong>
          </div>
          <div className="deposit-row later">
            <span>Qalan Qalıq Borc (70%):</span>
            <span>{remainingAmount?.toFixed(2)} {tour.currency || 'AZN'}</span>
          </div>
        </div>
      )}

      <div className="web-order-security">
        <ShieldCheck size={18} className="security-icon" />
        <span>3D Secure ilə 100% güvənli ödəniş</span>
      </div>

      <Button
        variant="primary"
        size="lg"
        onClick={onPay}
        isLoading={isLoading}
        rightIcon={<ArrowRight size={18} />}
        style={{ width: '100%' }}
      >
        {isDeposit ? `30% Depoziti Ödə (${depositAmount.toFixed(2)} ${tour.currency || 'AZN'})` : 'Ödənişi Tamamla'}
      </Button>
    </Card>
  );
};
