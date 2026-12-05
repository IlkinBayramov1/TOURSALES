import React, { useEffect, useState } from 'react';
import { Button } from '@toursales/ui';
import { AdminPlanItem, subscriptionsAdminApi } from '../../subscriptionsAdminApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './PlanModal.css';

interface PlanModalProps {
  plan: AdminPlanItem | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export const PlanModal: React.FC<PlanModalProps> = ({
  plan,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const toast = useAdminToast();
  const [name, setName] = useState('');
  const [monthlyPrice, setMonthlyPrice] = useState('0');
  const [domesticCommission, setDomesticCommission] = useState('5');
  const [foreignCommission, setForeignCommission] = useState('7');
  const [features, setFeatures] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName(plan?.name || '');
      setMonthlyPrice(String(plan?.monthlyPrice ?? 0));
      setDomesticCommission(String(plan?.domesticCommission ?? plan?.commissionRate ?? 5));
      setForeignCommission(String(plan?.foreignCommission ?? plan?.domesticCommission ?? 7));
      setFeatures((plan?.features || []).join('\n'));
      setError(null);
    }
  }, [plan, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number(monthlyPrice);
    const parsedDomestic = Number(domesticCommission);
    const parsedForeign = Number(foreignCommission);

    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Aylıq qiymət düzgün daxil edilməyib.');
      return;
    }
    if (!Number.isFinite(parsedDomestic) || parsedDomestic < 0 || parsedDomestic > 100) {
      setError('Daxili tur komissiyası 0-100 arasında olmalıdır.');
      return;
    }
    if (!Number.isFinite(parsedForeign) || parsedForeign < 0 || parsedForeign > 100) {
      setError('Xarici tur komissiyası 0-100 arasında olmalıdır.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const payload = {
        name: name.trim(),
        monthlyPrice: parsedPrice,
        domesticCommission: parsedDomestic,
        foreignCommission: parsedForeign,
        features: features
          .split('\n')
          .map((f) => f.trim())
          .filter(Boolean),
      };

      if (plan) {
        await subscriptionsAdminApi.updatePlan(plan.id, payload);
        toast.success('Abunəlik planı yeniləndi.');
      } else {
        await subscriptionsAdminApi.createPlan(payload);
        toast.success('Yeni abunəlik planı yaradıldı.');
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = getApiErrorMessage(err, 'Plan saxlanılarkən xəta baş verdi');
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="plan-modal-overlay" onClick={onClose}>
      <div className="plan-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="plan-modal-header">
          <h3>{plan ? 'Abunəlik Planını Redaktə Et' : 'Yeni Abunəlik Planı Yarat'}</h3>
          <button type="button" className="plan-close-btn" onClick={onClose} aria-label="Bağla">×</button>
        </div>

        {error && (
          <div style={{ color: 'var(--error-600)', fontSize: '0.875rem', marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="plan-form-group">
            <label>Planın Adı</label>
            <input
              type="text"
              placeholder="Məs: Qızıl Tərəfdaş (Gold)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="plan-form-group">
            <label>Aylıq Qiymət (AZN)</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={monthlyPrice}
              onChange={(e) => setMonthlyPrice(e.target.value)}
              required
            />
          </div>

          <div className="plan-grid-2">
            <div className="plan-form-group">
              <label>Daxili Tur Komissiyası (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={domesticCommission}
                onChange={(e) => setDomesticCommission(e.target.value)}
                required
              />
            </div>
            <div className="plan-form-group">
              <label>Xarici Tur Komissiyası (%)</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={foreignCommission}
                onChange={(e) => setForeignCommission(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="plan-form-group">
            <label>Funksiyalar (Hər sətirdə bir maddə)</label>
            <textarea
              rows={4}
              placeholder="50 aktiv tur&#10;Prioritet dəstək&#10;Avtomatlaşdırılmış e-Qaimə"
              value={features}
              onChange={(e) => setFeatures(e.target.value)}
              required
            />
          </div>

          <div className="plan-modal-actions">
            <Button variant="secondary" type="button" onClick={onClose} disabled={loading}>
              Ləğv et
            </Button>
            <Button variant="primary" type="submit" isLoading={loading}>
              Yadda Saxla
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
