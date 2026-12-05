import React from 'react';
import { RouterProvider } from 'react-router-dom';
import { VendorAuthProvider } from './shared/context/VendorAuthContext';
import { VendorToastProvider } from './shared/context/VendorToastContext';
import { router } from './app/router';

export const App: React.FC = () => {
  return (
    <VendorToastProvider>
      <VendorAuthProvider>
        <RouterProvider router={router} />
      </VendorAuthProvider>
    </VendorToastProvider>
  );
};

export default App;
