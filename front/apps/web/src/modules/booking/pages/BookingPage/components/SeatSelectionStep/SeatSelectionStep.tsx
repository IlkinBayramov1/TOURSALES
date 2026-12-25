'use client';

import React from 'react';
import { Check, CheckCircle2, Layers } from 'lucide-react';
import { BusSeatPicker } from '@/modules/booking/components/BusSeatPicker/BusSeatPicker';
import { PromoInput } from '@/modules/booking/components/PromoInput/PromoInput';
import { SeatMatrix, TourPackage } from '@toursales/types';
import { useCurrency } from '@/shared/context/CurrencyContext';
import { getPackageEffectivePrice, getPackageInclusions } from '@/modules/tour/utils/packageHelpers';
import './SeatSelectionStep.css';

interface SeatSelectionStepProps {
  seatMatrix: SeatMatrix | null;
  selectedSeats: number[];
  onToggleSeat: (seatNumber: number) => void;
  lockTimeRemaining: number;
  promoCode: string;
  onApplyPromo: (code: string) => void;
  onRemovePromo?: () => void;
  promoDiscount?: number;
  promoError?: string | null;
  onExtendLock?: () => void;
  isSocketConnected?: boolean;
  packages?: TourPackage[];
  selectedPackageId?: string;
  onSelectPackage?: (packageId: string) => void;
}

export const SeatSelectionStep: React.FC<SeatSelectionStepProps> = ({
  seatMatrix,
  selectedSeats,
  onToggleSeat,
  lockTimeRemaining,
  promoCode,
  onApplyPromo,
  onRemovePromo,
  promoDiscount,
  promoError,
  onExtendLock,
  isSocketConnected,
  packages,
  selectedPackageId,
  onSelectPackage,
}) => {
  const { formatPrice } = useCurrency();
  const hasPackages = Array.isArray(packages) && packages.length > 0;

  return (
    <div className="web-seat-step-wrapper">
      {hasPackages && (
        <div className="web-seat-package-selector">
          <div className="web-seat-package-header">
            <div>
              <h3 className="web-seat-package-title">
                <Layers size={18} />
                <span>Tur Paketini Seçin</span>
              </h3>
              <p className="web-seat-package-subtitle">
                Seçdiyiniz paketə uyğun qiymət və daxil olan xidmətlər dərhal yenilənəcək.
              </p>
            </div>
          </div>

          <div className="web-seat-package-grid">
            {packages!.map((pkg) => {
              const isSelected = pkg.id === selectedPackageId;
              const effectivePrice = getPackageEffectivePrice(pkg);
              const inclusions = getPackageInclusions(pkg);
              const hasDiscount = pkg.dynamicPrice !== undefined && pkg.dynamicPrice < pkg.price;

              return (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => onSelectPackage?.(pkg.id)}
                  className={`web-seat-package-card ${isSelected ? 'selected' : ''}`}
                  aria-pressed={isSelected}
                >
                  <div className="web-seat-package-card-top">
                    <div className="web-seat-package-name-row">
                      <span className="web-seat-package-name">{pkg.name}</span>
                      {isSelected && (
                        <span className="web-seat-package-badge">
                          <Check size={12} strokeWidth={2.5} /> Seçilib
                        </span>
                      )}
                    </div>
                    <div className="web-seat-package-price-row">
                      {hasDiscount && (
                        <span className="web-seat-package-old-price">{formatPrice(pkg.price)}</span>
                      )}
                      <span className="web-seat-package-price">{formatPrice(effectivePrice)}</span>
                      <span className="web-seat-package-unit">/ nəfər</span>
                    </div>
                  </div>

                  {inclusions.length > 0 && (
                    <ul className="web-seat-package-inclusions">
                      {inclusions.map((inc, idx) => (
                        <li key={idx}>
                          <CheckCircle2 size={13} className="web-seat-package-check" />
                          <span>{inc}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="web-seat-step-header">
        <h3 className="web-step-heading">Avtobusda Oturacaq Yerinizi Seçin</h3>
        <p className="web-step-subheading">
          Yaşıl rəngdə işarələnən yerlər sizin seçiminizdir. Canlı şəbəkə vasitəsilə 10 dəqiqə ərzində yerlər sizin üçün rezerv saxlanılır.
        </p>
      </div>

      <BusSeatPicker
        seatMatrix={seatMatrix}
        selectedSeats={selectedSeats}
        onToggleSeat={onToggleSeat}
        lockTimeRemaining={lockTimeRemaining}
        onExtendLock={onExtendLock}
        isSocketConnected={isSocketConnected}
      />

      <div className="web-seat-step-promo-box">
        <PromoInput
          onApplyPromo={onApplyPromo}
          onRemovePromo={onRemovePromo}
          appliedPromo={promoCode}
          discountAmount={promoDiscount}
          promoError={promoError}
        />
      </div>
    </div>
  );
};
