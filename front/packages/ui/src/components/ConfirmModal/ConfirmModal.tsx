'use client';

import React from 'react';
import { AlertTriangle, HelpCircle, AlertCircle } from 'lucide-react';
import { Modal } from '../Modal/Modal';
import { Button } from '../Button/Button';
import './ConfirmModal.css';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary' | 'warning';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Təsdiq et',
  cancelText = 'Ləğv et',
  variant = 'primary',
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const handleClose = () => {
    if (!isLoading) {
      onCancel();
    }
  };

  const renderIcon = () => {
    switch (variant) {
      case 'danger':
        return <AlertTriangle size={22} strokeWidth={1.75} />;
      case 'warning':
        return <AlertCircle size={22} strokeWidth={1.75} />;
      case 'primary':
      default:
        return <HelpCircle size={22} strokeWidth={1.75} />;
    }
  };

  const confirmButtonVariant =
    variant === 'danger' ? 'danger' : variant === 'warning' ? 'gold' : 'primary';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={handleClose}
            disabled={isLoading}
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={confirmButtonVariant}
            size="md"
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {confirmText}
          </Button>
        </>
      }
    >
      <div className="ui-confirm-content">
        <div className={`ui-confirm-icon ui-confirm-icon-${variant}`}>
          {renderIcon()}
        </div>
        <div className="ui-confirm-message">{message}</div>
      </div>
    </Modal>
  );
};
