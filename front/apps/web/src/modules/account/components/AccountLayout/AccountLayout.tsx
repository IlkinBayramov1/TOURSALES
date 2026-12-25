'use client';

import React from 'react';
import { AccountSidebar } from '../AccountSidebar/AccountSidebar';
import './AccountLayout.css';

interface AccountLayoutProps {
  children: React.ReactNode;
}

export const AccountLayout: React.FC<AccountLayoutProps> = ({ children }) => {
  return (
    <div className="web-account-layout-container">
      <div className="web-account-grid">
        <aside className="web-account-sidebar-col">
          <AccountSidebar />
        </aside>
        <div className="web-account-main-col">{children}</div>
      </div>
    </div>
  );
};
