import React, { useState, useEffect, useCallback } from 'react';
import { Spinner, Button } from '@toursales/ui';
import { Clock, CheckCircle2, AlertTriangle, Star, Building2, RefreshCw } from 'lucide-react';
import { SupportReportData } from '@toursales/types';
import { adminDisputesApi } from '../../api/adminDisputesApi';
import { useAdminAuth } from '../../../../shared/context/AdminAuthContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';

const formatDuration = (mins: number) => {
  if (!mins || mins <= 0) return '0 dəq';
  if (mins < 60) return `${mins} dəq`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} saat ${m} dəq` : `${h} saat`;
};

export const SupportReportsView: React.FC = () => {
  const { isSupportAgent } = useAdminAuth();
  const [data, setData] = useState<SupportReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminDisputesApi.getReports();
      setData(res);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Hesabatlar yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  if (loading) {
    return (
      <div className="disputes-loading-box">
        <Spinner size="lg" />
        <span>Hesabatlar hazırlanır...</span>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="disputes-error-banner">
        <span>{error || 'Məlumat tapılmadı.'}</span>
        <Button variant="secondary" size="sm" onClick={loadReports}>
          <RefreshCw size={14} /> Yenilə
        </Button>
      </div>
    );
  }

  return (
    <div className="support-reports-container">
      <div className="support-section-top-note">
        <span>
          {isSupportAgent
            ? 'Şəxsi Hesabat: Yalnız sizin icra etdiyiniz biletlərin cavab vaxtı və reytinq statistikası göstərilir.'
            : 'Ümumi Support Komandası Hesabatı: Bütün şöbələr, işçilərin reytinqi və ən çox şikayət alan agentliklər.'}
        </span>
        <Button variant="secondary" size="sm" onClick={loadReports}>
          <RefreshCw size={14} /> Yenilə
        </Button>
      </div>

      {/* KPI Summary */}
      <div className="support-kpi-grid">
        <div className="support-kpi-card">
          <div className="support-kpi-icon blue">
            <Clock size={18} />
          </div>
          <div>
            <div className="support-kpi-label">Orta İlk Cavab Vaxtı</div>
            <div className="support-kpi-value">{formatDuration(data.summary.avgFirstResponseMinutes)}</div>
          </div>
        </div>

        <div className="support-kpi-card">
          <div className="support-kpi-icon green">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="support-kpi-label">SLA Vaxtında Cavab</div>
            <div className="support-kpi-value">{data.summary.slaComplianceRate}%</div>
          </div>
        </div>

        <div className="support-kpi-card">
          <div className="support-kpi-icon amber">
            <Star size={18} />
          </div>
          <div>
            <div className="support-kpi-label">Orta Reytinq ({data.summary.ratedCount} qiymət)</div>
            <div className="support-kpi-value">
              {data.summary.avgRating !== null ? `${data.summary.avgRating} / 5` : '—'}
            </div>
          </div>
        </div>

        <div className="support-kpi-card">
          <div className="support-kpi-icon red">
            <AlertTriangle size={18} />
          </div>
          <div>
            <div className="support-kpi-label">Gecikən Açıq Biletlər</div>
            <div className="support-kpi-value">{data.summary.overdueOpenCount}</div>
          </div>
        </div>
      </div>

      {/* İşçi Reytinqi Cədvəli */}
      <div className="disputes-table-card">
        <div className="support-panel-card-header">
          <Star size={16} color="#f59e0b" />
          <h3>İşçi Performansı və Reytinqi</h3>
        </div>
        <div className="disputes-table-scroll">
          <table className="disputes-table">
            <thead>
              <tr>
                <th>İşçi</th>
                <th>Rol</th>
                <th>Götürülən / Bağlanan</th>
                <th>Orta İlk Cavab</th>
                <th>İşçi Reytinqi</th>
              </tr>
            </thead>
            <tbody>
              {data.agentRatings.map((ag) => (
                <tr key={ag.staffId}>
                  <td className="disputes-cell-main">{ag.name}</td>
                  <td>
                    <span className="support-role-badge">
                      {ag.role === 'SuperAdmin'
                        ? 'SuperAdmin'
                        : ag.role === 'SupportLead'
                          ? 'Support Rəhbəri'
                          : 'Support İşçisi'}
                    </span>
                  </td>
                  <td>
                    {ag.assignedCount} / <strong>{ag.closedCount}</strong> bağlı
                  </td>
                  <td>{formatDuration(ag.avgFirstResponseMinutes)}</td>
                  <td>
                    {ag.avgRating !== null ? (
                      <span className="support-rating-pill">
                        <Star size={12} fill="#f59e0b" color="#f59e0b" />
                        <span>{ag.avgRating} / 5 ({ag.ratedCount})</span>
                      </span>
                    ) : (
                      <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Qiymət yoxdur</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ən Çox Şikayət Alan Agentliklər (SupportAgent görmür) */}
      {!isSupportAgent && (
        <div className="disputes-table-card">
          <div className="support-panel-card-header">
            <Building2 size={16} color="#dc2626" />
            <h3>Ən Çox Şikayət və Müştəri Müraciəti Alan Agentliklər</h3>
          </div>
          {data.topComplainedAgencies.length === 0 ? (
            <div className="disputes-empty-box">Agentlik şikayəti qeydə alınmayıb.</div>
          ) : (
            <div className="disputes-table-scroll">
              <table className="disputes-table">
                <thead>
                  <tr>
                    <th>Agentlik</th>
                    <th>Şikayət Biletləri</th>
                    <th>Geri Ödəniş Müraciəti</th>
                    <th>Cəmi Müştəri Bileti</th>
                    <th>Təsdiqlənmiş Qaytarılma</th>
                    <th>Dondurulmuş Balans</th>
                  </tr>
                </thead>
                <tbody>
                  {data.topComplainedAgencies.map((co) => (
                    <tr key={co.companyId}>
                      <td>
                        <div className="disputes-cell-main">{co.companyName}</div>
                        <div className="disputes-cell-sub">{co.companyId} • {co.status}</div>
                      </td>
                      <td>
                        <strong style={{ color: co.complaintTickets > 0 ? '#dc2626' : '#334155' }}>
                          {co.complaintTickets}
                        </strong>
                      </td>
                      <td>{co.refundTickets}</td>
                      <td>{co.totalCustomerTickets}</td>
                      <td><strong>{co.totalApprovedRefund.toFixed(2)} AZN</strong></td>
                      <td>
                        {co.frozenBalance > 0 ? (
                          <span style={{ color: '#b45309', fontWeight: 700 }}>
                            {co.frozenBalance.toFixed(2)} AZN
                          </span>
                        ) : (
                          '0.00 AZN'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
