'use client';

import React, { useState, useEffect } from 'react';
import { Link } from '@/shared/navigation';
import {
  Compass,
  Calendar,
  Users,
  MapPin,
  ArrowRight,
  Plus,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { customTourApi } from '../../api/customTourApi';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import { CustomTourRequest } from '@toursales/types';
import './MyCustomToursPage.css';

const getStatusLabel = (status: string): string => {
  switch (status) {
    case 'OPEN_FOR_BIDS':
      return 'Tender Açıqdır';
    case 'BIDS_REVIEW':
      return 'Təkliflər Nəzərdən Keçirilir';
    case 'ACCEPTED':
      return 'Təklif Qəbul Edildi';
    case 'PAID_CONFIRMED':
      return 'Təsdiqləndi (Ödənildi)';
    case 'COMPLETED':
      return 'Tamamlandı';
    case 'CANCELLED':
      return 'Ləğv Edildi';
    case 'EXPIRED':
      return 'Müddəti Bitib';
    default:
      return status;
  }
};

export const MyCustomToursPage: React.FC = () => {
  const { addToast } = useToast();
  const [requests, setRequests] = useState<CustomTourRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        const data = await customTourApi.getMyRequests();
        setRequests(Array.isArray(data) ? data : []);
      } catch {
        setRequests([]);
      } finally {
        setLoading(false);
      }
    };
    fetchRequests();
  }, []);

  const handleCancelRequest = async (id: string) => {
    if (cancellingId === id) return;
    setCancellingId(id);
    try {
      const updated = await customTourApi.cancelRequest(id);
      setRequests((prev) =>
        prev.map((req) => (req.id === id ? { ...req, status: updated?.status || 'CANCELLED' } : req))
      );
      addToast({ type: 'success', message: 'Fərdi tur sorğunuz ləğv edildi.' });
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Sorğu ləğv edilərkən xəta baş verdi.'),
      });
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <AccountLayout>
      <div className="web-my-custom-tours-header">
        <div>
          <h1 className="web-my-custom-tours-title">Fərdi Tur Sorğularım</h1>
          <p className="web-my-custom-tours-subtitle">
            Özünüz qurduğunuz marşrutlar və agentliklərdən daxil olan təkliflər
          </p>
        </div>

        <Link to="/custom-tour" className="web-my-custom-tours-new-btn">
          <Plus size={18} strokeWidth={1.75} />
          <span>Yeni Fərdi Tur Yarat</span>
        </Link>
      </div>

      {loading ? (
        <div className="web-my-custom-tours-loading">
          <Loader2 size={36} strokeWidth={1.75} className="animate-spin web-my-custom-tours-loader" />
          <p>Sorğular yüklənir...</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="web-my-custom-tours-empty">
          <Compass size={48} strokeWidth={1.5} className="web-my-custom-tours-empty-icon" />
          <h3 className="web-my-custom-tours-empty-title">
            Hələ heç bir fərdi tur sorğunuz yoxdur
          </h3>
          <p className="web-my-custom-tours-empty-desc">
            Ailəniz və ya dostlarınız üçün xüsusi marşrut, avtomobil və otel seçərək fərdi tur quraşdırın.
          </p>
          <Link to="/custom-tour" className="web-my-custom-tours-start-btn">
            <Sparkles size={16} strokeWidth={1.75} />
            <span>İndi Başla</span>
          </Link>
        </div>
      ) : (
        <div className="web-my-custom-tours-list">
          {requests.map((req) => {
            const isConfirmed = req.status === 'PAID_CONFIRMED' || req.status === 'COMPLETED';
            const canCancel = req.status === 'OPEN_FOR_BIDS' || req.status === 'BIDS_REVIEW';
            return (
              <div key={req.id} className="web-my-custom-tour-card">
                <div>
                  <div className="web-my-custom-tour-badges">
                    <span className="web-my-custom-tour-num">{req.requestNumber}</span>
                    <span className={`web-my-custom-tour-status ${isConfirmed ? 'confirmed' : ''}`}>
                      {getStatusLabel(req.status)}
                    </span>
                    <span className="web-my-custom-tour-bids-count">
                      {req.bidsCount || req.bids?.length || 0} Təklif
                    </span>
                  </div>

                  <h3 className="web-my-custom-tour-title">{req.title}</h3>

                  <div className="web-my-custom-tour-meta">
                    <div className="web-my-custom-tour-meta-item">
                      <MapPin size={14} strokeWidth={1.75} className="web-my-custom-tour-pin" />
                      <span>{req.destinations.join(' & ')}</span>
                    </div>
                    <div className="web-my-custom-tour-meta-item">
                      <Calendar size={14} strokeWidth={1.75} />
                      <span>
                        {req.durationDays} gün • {new Date(req.startDate).toLocaleDateString('az-AZ')}
                      </span>
                    </div>
                    <div className="web-my-custom-tour-meta-item">
                      <Users size={14} strokeWidth={1.75} />
                      <span>{req.totalPassengers} nəfər</span>
                    </div>
                  </div>
                </div>

                <div className="web-my-custom-tour-action">
                  {canCancel && (
                    <button
                      type="button"
                      className="web-my-custom-tour-cancel-btn"
                      onClick={() => handleCancelRequest(req.id)}
                      disabled={cancellingId === req.id}
                    >
                      {cancellingId === req.id ? (
                        <Loader2 size={15} strokeWidth={1.75} className="animate-spin" />
                      ) : (
                        <X size={15} strokeWidth={1.75} />
                      )}
                      <span>Sorğunu Ləğv Et</span>
                    </button>
                  )}
                  <Link to={`/custom-tour/${req.id}`} className="web-my-custom-tour-view-btn">
                    <span>Təkliflərə Bax</span>
                    <ArrowRight size={16} strokeWidth={1.75} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AccountLayout>
  );
};
