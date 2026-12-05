import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Badge, Spinner } from '@toursales/ui';
import {
  DollarSign,
  TrendingUp,
  Building2,
  Users,
  ChevronRight,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from 'recharts';
import { adminDashboardApi, AdminStats } from '../../adminDashboardApi';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './AdminDashboardPage.css';

const AdminCustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="admin-chart-tooltip">
        <span className="admin-tooltip-month">{label}</span>
        <div className="admin-tooltip-row">
          <span className="dot-gmv" />
          <span>Ümumi Platforma Gəliri:</span>
          <strong>{Number(payload[0]?.value ?? 0).toLocaleString('az-AZ')} AZN</strong>
        </div>
        <div className="admin-tooltip-row">
          <span className="dot-comm" />
          <span>Komissiya Gəliri:</span>
          <strong>{Number(payload[1]?.value ?? 0).toLocaleString('az-AZ')} AZN</strong>
        </div>
      </div>
    );
  }
  return null;
};

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await adminDashboardApi.getStats();
      setStats(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Panel statistikası yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="admin-dashboard-loading">
        <Spinner size="lg" />
        <span>Platforma statistikası yüklənir...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="admin-dashboard-error">
        <AlertCircle size={20} strokeWidth={1.75} />
        <span>{error}</span>
        <Button variant="secondary" size="sm" onClick={load}>
          <RefreshCw size={14} strokeWidth={1.75} />
          Yenidən cəhd et
        </Button>
      </div>
    );
  }

  const series = stats?.monthlySeries || [];
  const operators = stats?.topOperators || [];

  return (
    <div className="admin-dashboard-page">
      {/* 1. Global KPI Metrics */}
      <div className="admin-stats-grid">
        <div className="admin-kpi-card">
          <div className="admin-kpi-header">
            <span className="admin-kpi-label">Platforma Ümumi Gəliri</span>
            <div className="admin-kpi-icon">
              <DollarSign size={15} strokeWidth={1.75} />
            </div>
          </div>
          <h2 className="admin-kpi-val">
            {(stats?.totalPlatformEarnings ?? 0).toLocaleString('az-AZ')} <span>AZN</span>
          </h2>
          <div className="admin-kpi-badge trend-neutral">
            Komissiya + abunəlik gəlirləri
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-header">
            <span className="admin-kpi-label">Bilet Komissiyası</span>
            <div className="admin-kpi-icon">
              <TrendingUp size={15} strokeWidth={1.75} />
            </div>
          </div>
          <h2 className="admin-kpi-val">
            {(stats?.totalCommissions ?? 0).toLocaleString('az-AZ')} <span>AZN</span>
          </h2>
          <div className="admin-kpi-badge trend-neutral">
            Abunəlik: {(stats?.totalSubscriptionsEarned ?? 0).toLocaleString('az-AZ')} AZN
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-header">
            <span className="admin-kpi-label">Aktiv Turizm Agentlikləri</span>
            <div className="admin-kpi-icon">
              <Building2 size={15} strokeWidth={1.75} />
            </div>
          </div>
          <h2 className="admin-kpi-val">{stats?.activeCompanies ?? 0}</h2>
          <div className="admin-kpi-badge trend-neutral">
            Cəmi {stats?.totalCompanies ?? 0} qeydiyyatlı agentlik
          </div>
        </div>

        <div className="admin-kpi-card">
          <div className="admin-kpi-header">
            <span className="admin-kpi-label">Qeydiyyatlı Müştərilər</span>
            <div className="admin-kpi-icon">
              <Users size={15} strokeWidth={1.75} />
            </div>
          </div>
          <h2 className="admin-kpi-val">
            {(stats?.totalCustomers ?? 0).toLocaleString('az-AZ')}
          </h2>
          <div className="admin-kpi-badge trend-neutral">
            {stats?.totalTours ?? 0} aktiv tur elanı
          </div>
        </div>
      </div>

      {/* 2. Urgent Action Banners */}
      <div className="admin-alerts-banner">
        <div className="alert-action-card warning">
          <div className="alert-action-info">
            <div className="alert-badge-pill warning">Təcili Verifikasiya</div>
            <h4>Təsdiq Gözləyən Agentliklər ({stats?.pendingVerifications ?? 0})</h4>
            <p>Yeni turizm şirkətləri VÖEN və lisenziya yoxlanışı üçün müraciət edib.</p>
          </div>
          <Link to="/companies">
            <Button variant="primary" size="sm">
              Nəzərdən Keçir <ChevronRight size={14} strokeWidth={1.75} />
            </Button>
          </Link>
        </div>

        <div className="alert-action-card danger">
          <div className="alert-action-info">
            <div className="alert-badge-pill danger">Maliyyə Çıxarışı</div>
            <h4>Gözləmədəki Pul Çıxarışları ({stats?.pendingPayoutsCount ?? 0})</h4>
            <p>
              Cəmi {(stats?.pendingPayoutsAmount ?? 0).toLocaleString('az-AZ')} AZN məbləğində bank çıxarışı təsdiq gözləyir.
            </p>
          </div>
          <Link to="/finance-audit">
            <Button variant="secondary" size="sm">
              Çıxarışları İdarə Et <ChevronRight size={14} strokeWidth={1.75} />
            </Button>
          </Link>
        </div>
      </div>

      {/* 3. Recharts Dual AreaChart */}
      <div className="admin-chart-section-card">
        <div className="admin-chart-header">
          <div>
            <h3 className="admin-chart-title">Platforma Gəlir Dinamikası (Cari İl)</h3>
            <p className="admin-chart-sub">Aylıq ümumi platforma gəliri və bilet komissiyasının müqayisəli qrafiki</p>
          </div>
          <div className="admin-chart-legend-pills">
            <span className="legend-pill gmv"><span className="legend-dot gmv" /> Ümumi Gəlir</span>
            <span className="legend-pill comm"><span className="legend-dot comm" /> Komissiya</span>
          </div>
        </div>

        {series.length === 0 ? (
          <div className="admin-empty-panel">Cari il üçün aylıq gəlir qeydi tapılmadı.</div>
        ) : (
          <div className="admin-recharts-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={series} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                <defs>
                  <linearGradient id="adminColorGMV" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="adminColorComm" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F172A" stopOpacity={0.14} />
                    <stop offset="95%" stopColor="#0F172A" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="month" stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke="#64748B" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(v) => `${v} AZN`} />
                <RechartsTooltip content={<AdminCustomTooltip />} cursor={{ stroke: '#CBD5E1', strokeWidth: 1, strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="totalRevenue" stroke="#1D4ED8" strokeWidth={2} fillOpacity={1} fill="url(#adminColorGMV)" />
                <Area type="monotone" dataKey="commissionRevenue" stroke="#0F172A" strokeWidth={2} fillOpacity={1} fill="url(#adminColorComm)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* 4. Registered Agencies Summary */}
      <div className="admin-leaderboard-card">
        <div className="admin-card-header">
          <div>
            <h3 className="admin-card-title">Tərəfdaş Turizm Agentlikləri</h3>
            <p className="admin-card-sub">Platformada qeydiyyatlı son agentliklər və komissiya dərəcələri</p>
          </div>
          <Link to="/companies" className="admin-link-all">
            Bütün Agentliklər ({stats?.totalCompanies ?? 0})
          </Link>
        </div>

        <div className="admin-leaderboard-table-wrap">
          {operators.length === 0 ? (
            <div className="admin-empty-panel">Hələ heç bir turizm agentliyi qeydiyyatdan keçməyib.</div>
          ) : (
            <table className="admin-leaderboard-table">
              <thead>
                <tr>
                  <th>Agentlik Adı</th>
                  <th>E-poçt</th>
                  <th>Komissiya</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {operators.map((op) => {
                  const normalized = op.status.toLowerCase();
                  const variant =
                    normalized === 'active'
                      ? 'success'
                      : normalized === 'pending'
                      ? 'warning'
                      : 'error';
                  const label =
                    normalized === 'active'
                      ? 'Aktiv'
                      : normalized === 'pending'
                      ? 'Gözləmədə'
                      : 'Dayandırılıb';
                  return (
                    <tr key={op.id}>
                      <td>
                        <div className="admin-op-cell">
                          <div className="admin-op-avatar">
                            <Building2 size={16} strokeWidth={1.75} />
                          </div>
                          <Link to={`/companies/${op.id}`} className="admin-op-name">
                            {op.name}
                          </Link>
                        </div>
                      </td>
                      <td>{op.email || '-'}</td>
                      <td><strong>{op.commissionRate ?? 10}%</strong></td>
                      <td>
                        <Badge variant={variant} pill>{label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
