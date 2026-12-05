import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Compass,
  Calendar,
  Users,
  MapPin,
  ArrowRight,
  Plus,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { customTourApi } from '../../api/customTourApi';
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
    default:
      return status;
  }
};

export const MyCustomToursPage: React.FC = () => {
  const [requests, setRequests] = useState<CustomTourRequest[]>([]);
  const [loading, setLoading] = useState(true);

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
            const isConfirmed = req.status === 'PAID_CONFIRMED';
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
