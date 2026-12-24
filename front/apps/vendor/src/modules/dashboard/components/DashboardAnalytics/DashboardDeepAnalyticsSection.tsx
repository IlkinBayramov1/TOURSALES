import React, { useState } from 'react';
import {
  TrendingUp,
  Users,
  Clock,
  Zap,
  DollarSign,
  AlertCircle,
  Loader2,
  Info,
  Download,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
} from 'recharts';
import {
  HeatmapResponse,
  RouteProfitabilityResponse,
  CustomerRetentionResponse,
  RevenueTrendResponse,
  YieldPriceEvaluation,
  YieldLogsResponse,
} from '@toursales/types';
import './DashboardAnalytics.css';

export type AnalyticsPeriodType = 'ALL' | 'THIS_MONTH' | '30D' | '7D' | 'TODAY';

export interface DashboardDeepAnalyticsSectionProps {
  period: AnalyticsPeriodType;
  onPeriodChange: (period: AnalyticsPeriodType) => void;
  onRefresh: () => void;
  loading: boolean;
  refreshing?: boolean;
  error: string | null;
  heatmapData: HeatmapResponse | null;
  profitabilityData: RouteProfitabilityResponse | null;
  retentionData: CustomerRetentionResponse | null;
  revenueTrendData: RevenueTrendResponse | null;
  yieldOverview: YieldPriceEvaluation[];
  yieldLogsData: YieldLogsResponse | null;
}

const DAYS_LABEL = [
  'Bazar e.',
  'Çərş. axş.',
  'Çərşənbə',
  'Cümə axş.',
  'Cümə',
  'Şənbə',
  'Bazar',
];

const getCellColor = (count: number) => {
  if (count === 0) return '#f8fafc';
  if (count <= 2) return '#bfdbfe';
  if (count <= 5) return '#60a5fa';
  if (count <= 9) return '#2563eb';
  return '#1e3a8a';
};

export const DashboardDeepAnalyticsSection: React.FC<DashboardDeepAnalyticsSectionProps> = ({
  period,
  onPeriodChange,
  onRefresh,
  loading,
  refreshing = false,
  error,
  heatmapData,
  profitabilityData,
  retentionData,
  revenueTrendData,
  yieldOverview,
  yieldLogsData,
}) => {
  const [hoveredCell, setHoveredCell] = useState<{
    day: string;
    hour: string;
    count: number;
    revenue: number;
  } | null>(null);

  const handleExportCSV = () => {
    if (!profitabilityData?.routes || profitabilityData.routes.length === 0) return;

    const headers = [
      'Tur Adı',
      'Növ',
      'Baza Qiymət (AZN)',
      'Tətbiq Edilən Qiymət (AZN)',
      'Ümumi Tutum',
      'Satılan Yer',
      'Doluluq (%)',
      'Gəlir (AZN)',
      'Təxmini Xərc (AZN)',
      'Xalis Mənfəət (AZN)',
      'Rentabellik (%)',
      'Dinamik Qiymət',
    ];

    const rows = profitabilityData.routes.map((r) => {
      const yieldInfo = yieldOverview.find((y) => y.tourId === r.id);
      const appliedPrice = yieldInfo?.appliedPrice || r.basePrice;
      const cost = Math.max(0, Math.round((r.revenue || 0) - (r.estimatedProfit || 0)));

      return [
        `"${r.title.replace(/"/g, '""')}"`,
        r.type === 'DOMESTIC' ? 'Daxili' : 'Xarici',
        r.basePrice,
        appliedPrice,
        r.totalCapacity,
        r.bookedSeats,
        r.occupancyRate + '%',
        r.revenue,
        cost,
        r.estimatedProfit,
        r.marginPercent + '%',
        r.isDynamicPricingActive ? 'Aktiv' : 'Deaktiv',
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `toursales_rentabellik_${period}_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalYieldUplift = yieldLogsData?.estimatedYieldUplift || 0;

  return (
    <section className="va-section" aria-label="Dərin Analitika">
      {/* Header */}
      <div className="va-header">
        <div>
          <div className="va-badge">Dərin Analitika və Smart Yield Engine</div>
          <h2>Gəlir, Doluluq və Satış İstilik Paneli</h2>
          <p>
            Həftənin günləri üzrə rezervasiya pik saatları, marşrut rentabelliyi və müştəri sadiqliyi dinamikası
          </p>
        </div>

        <div className="va-header-actions">
          <div className="va-period-tabs">
            <button
              type="button"
              className={`va-period-pill ${period === 'ALL' ? 'active' : ''}`}
              onClick={() => onPeriodChange('ALL')}
            >
              Bütün Dövr
            </button>
            <button
              type="button"
              className={`va-period-pill ${period === 'THIS_MONTH' ? 'active' : ''}`}
              onClick={() => onPeriodChange('THIS_MONTH')}
            >
              Bu Ay
            </button>
            <button
              type="button"
              className={`va-period-pill ${period === '30D' ? 'active' : ''}`}
              onClick={() => onPeriodChange('30D')}
            >
              Son 30 Gün
            </button>
            <button
              type="button"
              className={`va-period-pill ${period === '7D' ? 'active' : ''}`}
              onClick={() => onPeriodChange('7D')}
            >
              Son 7 Gün
            </button>
            <button
              type="button"
              className={`va-period-pill ${period === 'TODAY' ? 'active' : ''}`}
              onClick={() => onPeriodChange('TODAY')}
            >
              Bu Gün
            </button>
          </div>

          <button
            type="button"
            className="va-export-btn"
            onClick={handleExportCSV}
            disabled={loading || !profitabilityData?.routes?.length}
            title="CSV Hesabat Yüklə"
          >
            <Download size={15} /> CSV İxrac
          </button>

          <button
            type="button"
            className="va-refresh-btn"
            onClick={onRefresh}
            disabled={loading || refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'va-spin' : ''} />
            <span>Yenilə</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="va-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="va-loading">
          <Loader2 size={36} className="va-spin" color="#2563eb" />
          <p>Məlumatlar aqreqasiya edilir və analitik qrafiklər qurulur...</p>
        </div>
      ) : (
        <>
          {/* KPI Summary Grid - 5 Cards */}
          <div className="va-kpi-grid">
            <div className="va-kpi-card">
              <div className="va-kpi-top">
                <span className="va-kpi-label">Toplam Dövriyyə</span>
                <div className="va-kpi-icon-wrap">
                  <DollarSign size={15} strokeWidth={1.75} />
                </div>
              </div>
              <span className="va-kpi-value">
                {(profitabilityData?.totalRevenue || 0).toLocaleString()} AZN
              </span>
            </div>

            <div className="va-kpi-card">
              <div className="va-kpi-top">
                <span className="va-kpi-label">Orta Doluluq Əmsalı</span>
                <div className="va-kpi-icon-wrap">
                  <TrendingUp size={15} strokeWidth={1.75} />
                </div>
              </div>
              <span className="va-kpi-value">{profitabilityData?.avgOccupancy || 0}%</span>
            </div>

            <div className="va-kpi-card">
              <div className="va-kpi-top">
                <span className="va-kpi-label">Təkrar Alış Əmsalı</span>
                <div className="va-kpi-icon-wrap">
                  <Users size={15} strokeWidth={1.75} />
                </div>
              </div>
              <span className="va-kpi-value">{retentionData?.repeatRatePercent || 0}%</span>
            </div>

            <div className="va-kpi-card">
              <div className="va-kpi-top">
                <span className="va-kpi-label">Pik Rezervasiya Vaxtı</span>
                <div className="va-kpi-icon-wrap">
                  <Clock size={15} strokeWidth={1.75} />
                </div>
              </div>
              <span className="va-kpi-value va-kpi-value-compact">
                {heatmapData?.peakDay && heatmapData?.peakHour
                  ? `${heatmapData.peakDay}, ${heatmapData.peakHour}`
                  : '—'}
              </span>
            </div>

            <div className="va-kpi-card">
              <div className="va-kpi-top">
                <span className="va-kpi-label">Smart Yield Qazancı</span>
                <div className="va-kpi-icon-wrap">
                  <Zap size={15} strokeWidth={1.75} />
                </div>
              </div>
              <span className="va-kpi-value">+{totalYieldUplift.toLocaleString()} AZN</span>
            </div>
          </div>

          {/* SECTION 1: REVENUE & BOOKINGS TREND (AreaChart) */}
          <div className="va-card">
            <div className="va-card-header-flex">
              <div>
                <h3>Gəlir və Rezervasiya Dinamikası (Revenue Trend)</h3>
                <p>Seçilmiş dövr ərzində günlər üzrə formalaşan gəlir və sifariş sayının zaman trendi</p>
              </div>

              <div className="va-trend-summary-pills">
                <div className="va-trend-summary-pill">
                  <span>Dövr üzrə sifariş:</span>
                  <strong>{revenueTrendData?.totalBookings || 0} ədəd</strong>
                </div>
                <div className="va-trend-summary-pill">
                  <span>Orta sifariş çeki:</span>
                  <strong>{revenueTrendData?.avgBookingValue || 0} AZN</strong>
                </div>
              </div>
            </div>

            <div className="va-recharts-box" style={{ height: 280 }}>
              {revenueTrendData?.trend && revenueTrendData.trend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={revenueTrendData.trend}
                    margin={{ top: 10, right: 20, left: 0, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="vaRevenueColor" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} stroke="#cbd5e1" />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748b' }}
                      stroke="#cbd5e1"
                      tickFormatter={(val) => `${val} ₼`}
                    />
                    <RechartsTooltip
                      formatter={(value: any, name: any) => [
                        name === 'revenue' ? `${Number(value).toLocaleString()} AZN` : value,
                        name === 'revenue' ? 'Gəlir' : 'Rezervasiya',
                      ]}
                    />
                    <Area
                      type="monotone"
                      dataKey="revenue"
                      stroke="#2563eb"
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#vaRevenueColor)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div className="va-empty-chart">Seçilmiş dövrdə rezervasiya qeydə alınmayıb</div>
              )}
            </div>
          </div>

          {/* SECTION 2: 7x24 SALES HEATMAP */}
          <div className="va-card">
            <div className="va-card-header-flex">
              <div>
                <h3>Satış İstilik Xəritəsi (7x24 Sales Heatmap)</h3>
                <p>Müştərilərin hansı günlərdə və saatlarda daha sıx sifariş etdiyini göstərən canlı sıxlıq matrisi</p>
              </div>

              <div className="va-heatmap-legend">
                <span>Az</span>
                <span className="va-legend-box" style={{ background: '#f8fafc' }} />
                <span className="va-legend-box" style={{ background: '#bfdbfe' }} />
                <span className="va-legend-box" style={{ background: '#60a5fa' }} />
                <span className="va-legend-box" style={{ background: '#2563eb' }} />
                <span className="va-legend-box" style={{ background: '#1e3a8a' }} />
                <span>Çox</span>
              </div>
            </div>

            <div className="va-heatmap-wrapper">
              <div className="va-heatmap-hours-header">
                <div className="va-heatmap-empty-corner" />
                {Array.from({ length: 24 }).map((_, h) => (
                  <span key={h} className="va-heatmap-hour-label">
                    {h % 3 === 0 ? `${h}:00` : ''}
                  </span>
                ))}
              </div>

              <div className="va-heatmap-grid">
                {Array.from({ length: 7 }).map((_, dayIdx) => (
                  <div key={dayIdx} className="va-heatmap-row">
                    <span className="va-heatmap-day-label">{DAYS_LABEL[dayIdx]}</span>
                    {Array.from({ length: 24 }).map((_, hour) => {
                      const cell = heatmapData?.heatmap.find(
                        (c) => c.dayIndex === dayIdx && c.hour === hour
                      );
                      const count = cell?.bookingCount || 0;
                      const revenue = cell?.revenue || 0;

                      return (
                        <div
                          key={hour}
                          className="va-heatmap-cell"
                          style={{ background: getCellColor(count) }}
                          onMouseEnter={() =>
                            setHoveredCell({
                              day: DAYS_LABEL[dayIdx],
                              hour: `${String(hour).padStart(2, '0')}:00`,
                              count,
                              revenue,
                            })
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            {/* Heatmap Tooltip / Info Banner */}
            <div className="va-heatmap-info-row">
              {hoveredCell ? (
                <div className="va-heatmap-active-info">
                  <strong>
                    {hoveredCell.day}, {hoveredCell.hour}:
                  </strong>
                  <span>{hoveredCell.count} Rezervasiya</span>
                  <span>({hoveredCell.revenue.toLocaleString()} AZN)</span>
                </div>
              ) : (
                <div className="va-heatmap-hint">
                  <Info size={15} />
                  <span>
                    {heatmapData?.peakDay && heatmapData?.peakHour ? (
                      <>
                        Müşahidə: Ən qaynar satışlar <strong>{heatmapData.peakDay}</strong> günü saat{' '}
                        <strong>{heatmapData.peakHour}</strong> radələrində qeydə alınır.
                      </>
                    ) : (
                      'Seçilmiş dövr üzrə pik saat məlumatı xanaların üzərində göstərilir.'
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* SECTION 3: PROFITABILITY & CUSTOMER RETENTION */}
          <div className="va-2col">
            <div className="va-card">
              <div className="va-card-header-flex">
                <div>
                  <h3>Marşrut Rentabelliyi və Doluluq</h3>
                  <p>Hər turun sərnişin tutumu, satılmış bilet sayı və doluluq faizi</p>
                </div>
              </div>

              <div className="va-recharts-box" style={{ height: 320 }}>
                {profitabilityData?.routes && profitabilityData.routes.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={profitabilityData.routes.slice(0, 6)}>
                      <XAxis
                        dataKey="title"
                        tick={{ fontSize: 11 }}
                        interval={0}
                        tickFormatter={(v) => (v.length > 14 ? v.slice(0, 14) + '...' : v)}
                      />
                      <YAxis tick={{ fontSize: 11 }} />
                      <RechartsTooltip />
                      <Legend />
                      <Bar dataKey="bookedSeats" name="Satılan Yer" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="totalCapacity" name="Ümumi Tutum" fill="#e2e8f0" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="va-empty-chart">Kifayət qədər tur məlumatı yoxdur</div>
                )}
              </div>
            </div>

            {/* CUSTOMER RETENTION COHORT */}
            <div className="va-card">
              <div className="va-card-header-flex">
                <div>
                  <h3>Müştəri Sadiqliyi və LTV</h3>
                  <p>Təkrar alış edən müştərilər və ortalama müştəri ömür dəyəri</p>
                </div>
                <div className="va-ltv-pill">
                  LTV: <strong>{retentionData?.avgLifetimeValue || 0} AZN</strong>
                </div>
              </div>

              <div className="va-recharts-box" style={{ height: 260 }}>
                {retentionData?.cohortBreakdown ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={retentionData.cohortBreakdown}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={95}
                        paddingAngle={5}
                      >
                        {retentionData.cohortBreakdown.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <RechartsTooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="va-empty-chart">Retensiya məlumatı hesablanır...</div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
