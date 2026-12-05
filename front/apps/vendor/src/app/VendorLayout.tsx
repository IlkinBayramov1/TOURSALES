import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { VendorSidebar } from '../shared/components/VendorSidebar/VendorSidebar';
import { VendorHeader } from '../shared/components/VendorHeader/VendorHeader';
import { SimulationBanner } from '../shared/components/SimulationBanner/SimulationBanner';
import { QrScannerModal } from '../modules/bookings/components/QrScannerModal/QrScannerModal';
import { useVendorAuth } from '../shared/context/VendorAuthContext';
import { useVendorToast } from '../shared/context/VendorToastContext';
import { vendorSocketService } from '../shared/services/vendorSocketService';
import './VendorLayout.css';

export const VendorLayout: React.FC = () => {
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const { token } = useVendorAuth();
  const toast = useVendorToast();

  useEffect(() => {
    if (token) {
      vendorSocketService.connect(token);
    }
  }, [token]);

  return (
    <div className="vendor-layout">
      <VendorSidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      <div className="vendor-layout-main">
        <SimulationBanner />
        <VendorHeader
          onOpenScanner={() => setIsScannerOpen(true)}
          onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
        />

        <main className="vendor-layout-content">
          <Outlet />
        </main>
      </div>

      <QrScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onSuccess={(booking) => {
          const seats = booking.seatNumbers?.length ? ` (Oturacaq #${booking.seatNumbers.join(', ')})` : '';
          toast.success(
            `Sərnişin qeydiyyatdan keçdi: ${booking.passengerNames?.join(', ') || booking.bookingNumber}${seats}`
          );
          setIsScannerOpen(false);
        }}
      />
    </div>
  );
};
