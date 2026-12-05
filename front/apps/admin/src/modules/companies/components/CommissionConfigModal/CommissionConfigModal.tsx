import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@toursales/ui';
import { Company } from '@toursales/types';
import './CommissionConfigModal.css';

interface CommissionConfigModalProps {
  company: Company | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const CommissionConfigModal: React.FC<CommissionConfigModalProps> = ({
  company,
  isOpen,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !company) return null;

  return (
    <div className="comm-modal-overlay" onClick={onClose}>
      <div className="comm-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="comm-modal-header">
          <h3>Komissiya & Abunəlik Tarifi</h3>
          <button type="button" className="comm-close-btn" onClick={onClose} aria-label="Bağla">×</button>
        </div>

        <div style={{ marginBottom: '1.25rem', fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
          <strong>{company.name}</strong> üçün komissiya dərəcəsi ({company.commissionRate ?? 10}%) şirkətin aktiv
          abunəlik planına (<strong>{company.subscriptionPlan?.name || 'Standart'}</strong>) əsasən tənzimlənir.
        </div>

        <div className="comm-modal-actions">
          <Button variant="secondary" type="button" onClick={onClose}>
            Bağla
          </Button>
          <Link to="/subscriptions" onClick={onClose}>
            <Button variant="primary" type="button">
              Abunəlik Planlarına Keç
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
