import React from 'react';
import { BusSeatPicker } from '@/modules/booking/components/BusSeatPicker/BusSeatPicker';
import { PromoInput } from '@/modules/booking/components/PromoInput/PromoInput';
import { SeatMatrix } from '@toursales/types';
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
}) => {
  return (
    <div className="web-seat-step-wrapper">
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
