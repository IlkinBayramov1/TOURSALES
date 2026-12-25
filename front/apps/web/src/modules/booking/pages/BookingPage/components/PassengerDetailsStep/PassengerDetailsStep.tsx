'use client';

import React from 'react';
import { PassengerInfo } from '@toursales/types';
import { PassengerForm } from '@/modules/booking/components/PassengerForm/PassengerForm';
import './PassengerDetailsStep.css';

interface PassengerDetailsStepProps {
  passengers: PassengerInfo[];
  onUpdatePassenger: (seatNumber: number, field: keyof PassengerInfo, value: any) => void;
  onCopyDetailsToAll?: (sourceSeatNumber: number) => void;
  isForeignTour?: boolean;
  onAddPassenger?: () => void;
  onRemovePassenger?: (seatNumber: number) => void;
}

export const PassengerDetailsStep: React.FC<PassengerDetailsStepProps> = ({
  passengers,
  onUpdatePassenger,
  onCopyDetailsToAll,
  isForeignTour = false,
  onAddPassenger,
  onRemovePassenger,
}) => {
  return (
    <div className="web-passenger-step-wrapper">
      <div className="web-passenger-step-header">
        <h3 className="web-step-heading">Sərnişin Məlumatlarını Daxil Edin</h3>
        <p className="web-step-subheading">
          {isForeignTour
            ? 'Xarici tur üçün hər bir səyahətçinin xarici pasport, doğum tarixi və əlaqə məlumatları tələb olunur.'
            : 'Sığorta və bilet qeydiyyatı üçün hər bir oturacaq sahibinin ad, soyad və əlaqə məlumatları tələb olunur.'}
        </p>
      </div>

      <PassengerForm
        passengers={passengers}
        onUpdatePassenger={onUpdatePassenger}
        onCopyDetailsToAll={onCopyDetailsToAll}
        isForeignTour={isForeignTour}
        onAddPassenger={onAddPassenger}
        onRemovePassenger={onRemovePassenger}
      />
    </div>
  );
};
