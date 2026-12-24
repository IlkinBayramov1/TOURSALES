import React, { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { VendorSidebar } from '../shared/components/VendorSidebar/VendorSidebar';
import { VendorHeader } from '../shared/components/VendorHeader/VendorHeader';
import { SimulationBanner } from '../shared/components/SimulationBanner/SimulationBanner';
import { QrScannerModal } from '../modules/bookings/components/QrScannerModal/QrScannerModal';
import { useVendorAuth } from '../shared/context/VendorAuthContext';
import { useVendorToast } from '../shared/context/VendorToastContext';
import { VendorNotificationProvider } from '../shared/context/VendorNotificationContext';
import { vendorSocketService } from '../shared/services/vendorSocketService';
import './VendorLayout.css';

export const VendorLayout: React.FC = () => {
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const { user, token, activeAgencyRole } = useVendorAuth();
  const toast = useVendorToast();
  const canUseBoarding = ['OWNER', 'MANAGER', 'GUIDE'].includes(activeAgencyRole);

  useEffect(() => {
    if (!canUseBoarding && isScannerOpen) {
      setIsScannerOpen(false);
    }
  }, [canUseBoarding, isScannerOpen]);

  useEffect(() => {
    if (token && user?.id) {
      vendorSocketService.connect(user.id);
    }
  }, [token, user?.id]);

  return (
    <VendorNotificationProvider>
      <div className="vendor-layout">
        <VendorSidebar
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        <div className="vendor-layout-main">
          <SimulationBanner />
          <VendorHeader
            onOpenScanner={canUseBoarding ? () => setIsScannerOpen(true) : undefined}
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
    </VendorNotificationProvider>
  );
};
