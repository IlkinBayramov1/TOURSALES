import React from 'react';
import { RouterProvider } from 'react-router-dom';
import { AdminAuthProvider } from './shared/context/AdminAuthContext';
import { AdminToastProvider } from './shared/context/AdminToastContext';
import { router } from './app/router';

export const App: React.FC = () => {
  return (
    <AdminAuthProvider>
      <AdminToastProvider>
        <RouterProvider router={router} />
      </AdminToastProvider>
    </AdminAuthProvider>
  );
};

export default App;
