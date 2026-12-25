'use client';

import React, { useState, useEffect } from 'react';
import { Modal, Input, Button } from '@toursales/ui';
import { ShieldCheck } from 'lucide-react';
import { parseApiError } from '../../../../shared/api/errorHandler';
import './Verify2FAModal.css';

interface Verify2FAModalProps {
  isOpen: boolean;
  onClose: () => void;
  onVerify: (code: string) => Promise<void>;
  isLoading: boolean;
}

export const Verify2FAModal: React.FC<Verify2FAModalProps> = ({
  isOpen,
  onClose,
  onVerify,
  isLoading,
}) => {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setCode('');
      setError('');
    }
  }, [isOpen]);

  const handleClose = () => {
    setCode('');
    setError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) {
      setError('6 rəqəmli təhlükəsizlik kodunu daxil edin');
      return;
    }
    setError('');
    try {
      await onVerify(code);
    } catch (err) {
      setError(parseApiError(err));
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <ShieldCheck size={22} strokeWidth={1.75} color="var(--brand-primary, #1d4ed8)" />
          <span>İki Mərhələli Doğrulama (2FA)</span>
        </div>
      }
      size="sm"
    >
      <form className="auth-2fa-form" onSubmit={handleSubmit}>
        <p className="auth-2fa-desc">
          Google Authenticator tətbiqinizdə göstərilən 6 rəqəmli birdəfəlik kodu daxil edin.
        </p>

        {error && <div className="auth-form-error">{error}</div>}

        <Input
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          maxLength={6}
          style={{ textAlign: 'center', fontSize: '1.5rem', letterSpacing: '0.5rem' }}
          autoFocus
          required
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={isLoading}
          style={{ width: '100%' }}
        >
          Təsdiq et və Daxil ol
        </Button>
      </form>
    </Modal>
  );
};
