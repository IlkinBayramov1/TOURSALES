import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  Flame,
  Zap,
  Calendar,
  AlertCircle,
  Loader2,
  CheckCircle2,
  X,
  Sliders,
  Search,
  ShieldCheck,
  History,
  Lock,
  RefreshCw,
} from 'lucide-react';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import { useVendorToast } from '@/shared/context/VendorToastContext';
import { vendorAnalyticsApi } from '../../../analytics/api/vendorAnalyticsApi';
import {
  RouteProfitabilityResponse,
  YieldPriceEvaluation,
  RouteProfitability,
  YieldLogsResponse,
} from '@toursales/types';
import './DashboardAnalytics.css';

export interface DashboardSmartYieldSectionProps {
  loading: boolean;
  refreshing?: boolean;
  error: string | null;
  profitabilityData: RouteProfitabilityResponse | null;
  yieldOverview: YieldPriceEvaluation[];
  yieldLogsData: YieldLogsResponse | null;
  canUseYieldAnalytics: boolean;
  onRefresh: () => void;
}

type RouteFilterType = 'ALL' | 'DOMESTIC' | 'FOREIGN' | 'HIGH_OCC' | 'LOW_OCC';

export const DashboardSmartYieldSection: React.FC<DashboardSmartYieldSectionProps> = ({
  loading,
  refreshing = false,
  error,
  profitabilityData,
  yieldOverview,
  yieldLogsData,
  canUseYieldAnalytics,
  onRefresh,
}) => {
  const { activeAgencyRole } = useVendorAuth();
  const toast = useVendorToast();
  const canEditYield = activeAgencyRole === 'OWNER' || activeAgencyRole === 'MANAGER';

  // Route Table Search & Filter
  const [routeSearch, setRouteSearch] = useState('');
  const [routeFilter, setRouteFilter] = useState<RouteFilterType>('ALL');

  // Yield Modal State
  const [selectedRouteForYield, setSelectedRouteForYield] = useState<RouteProfitability | null>(null);
  const [yieldFormSuccess, setYieldFormSuccess] = useState(false);
  const [yieldFormError, setYieldFormError] = useState<string | null>(null);
  const [yieldSaving, setYieldSaving] = useState(false);

  // Yield Modal Form Values
  const [dynamicPricingActive, setDynamicPricingActive] = useState(true);
  const [surgeThreshold, setSurgeThreshold] = useState(5);
  const [surgePercent, setSurgePercent] = useState(15);
  const [lastMinuteHours, setLastMinuteHours] = useState(36);
  const [lastMinuteDiscount, setLastMinuteDiscount] = useState(15);
  const [earlyBirdDays, setEarlyBirdDays] = useState(21);
  const [earlyBirdDiscount, setEarlyBirdDiscount] = useState(10);

  const closeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const closeYieldModal = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setSelectedRouteForYield(null);
  };

  // Open modal and hydrate with the tour's ACTUAL database values
  const openYieldModal = (route: RouteProfitability) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setSelectedRouteForYield(route);
    setDynamicPricingActive(route.isDynamicPricingActive);
    setSurgeThreshold(route.surgeThreshold ?? 5);
    setSurgePercent(route.surgePercent ?? 10);
    setLastMinuteHours(route.lastMinuteHours ?? 36);
    setLastMinuteDiscount(route.lastMinuteDiscount ?? 15);
    setEarlyBirdDays(route.earlyBirdDays ?? 21);
    setEarlyBirdDiscount(route.earlyBirdDiscount ?? 10);
    setYieldFormSuccess(false);
    setYieldFormError(null);
  };

  const handleSaveYieldRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRouteForYield) return;

    try {
      setYieldSaving(true);
      setYieldFormError(null);
      await vendorAnalyticsApi.updateTourYieldRules(selectedRouteForYield.id, {
        dynamicPricingActive,
        surgeThreshold,
        surgePercent,
        lastMinuteHours,
        lastMinuteDiscount,
        earlyBirdDays,
        earlyBirdDiscount,
      });

      setYieldFormSuccess(true);
      closeTimerRef.current = window.setTimeout(() => {
        closeTimerRef.current = null;
        setSelectedRouteForYield(null);
        onRefresh();
      }, 1000);
    } catch (err: any) {
      console.error('Failed to update yield rules:', err);
      const msg =
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        err?.message ||
        'Dinamik qiymət qaydaları yadda saxlanılarkən xəta baş verdi.';
      setYieldFormError(msg);
      toast.error(msg);
    } finally {
      setYieldSaving(false);
    }
  };

  // Filtered Routes
  const filteredRoutes = useMemo(() => {
    if (!profitabilityData?.routes) return [];
    return profitabilityData.routes.filter((r) => {
      if (routeSearch.trim() && !r.title.toLowerCase().includes(routeSearch.toLowerCase())) {
        return false;
      }
      if (routeFilter === 'DOMESTIC') return r.type === 'DOMESTIC';
      if (routeFilter === 'FOREIGN') return r.type === 'FOREIGN';
      if (routeFilter === 'HIGH_OCC') return r.occupancyRate >= 70;
      if (routeFilter === 'LOW_OCC') return r.occupancyRate < 40;
      return true;
    });
  }, [profitabilityData?.routes, routeSearch, routeFilter]);

  const totalYieldUplift = yieldLogsData?.estimatedYieldUplift || 0;

  return (
    <section className="va-section" aria-label="Dinamik Qiymət (Smart Yield)">
      {/* Header */}
      <div className="va-header">
        <div>
          <div className="va-badge">Smart Yield Dinamik Qiymət Mühərriki</div>
          <h2>Avtomatik Qiymətləndirmə Qaydaları və Audit Jurnalı</h2>
          <p>
            Yüksək tələbat anında (Surge) avtomatik qiymət artımı, son dəqiqə fürsətləri və erkən rezervasiya qaydaları
          </p>
        </div>

        <div className="va-header-actions">
          <div className="va-trend-summary-pill">
            <span>Smart Yield Qazancı:</span>
            <strong>+{totalYieldUplift.toLocaleString()} AZN</strong>
          </div>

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
          <p>Smart Yield qaydaları və audit qeydləri yüklənir...</p>
        </div>
      ) : (
        <>
          {/* SECTION 1: SMART YIELD RULES MANAGEMENT TABLE WITH SEARCH & FILTER */}
          <div className="va-card">
            <div className="va-card-header-flex">
              <div>
                <h3>Smart Yield Dinamik Qiymət və Qaydalar</h3>
                <p>
                  Yüksək tələbat anında (Surge) avtomatik qiymət artımı və çıxışa az qalmış boş yerlər üçün (Last Minute) endirimlər
                </p>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="va-table-controls">
              <div className="va-search-wrap">
                <Search size={15} color="#94a3b8" />
                <input
                  type="text"
                  placeholder="Tur adı ilə axtarış..."
                  value={routeSearch}
                  onChange={(e) => setRouteSearch(e.target.value)}
                  className="va-route-search-input"
                />
              </div>

              <div className="va-route-filter-tabs">
                <button
                  type="button"
                  className={`va-filter-tab ${routeFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setRouteFilter('ALL')}
                >
                  Bütün Turlar ({profitabilityData?.routes?.length || 0})
                </button>
                <button
                  type="button"
                  className={`va-filter-tab ${routeFilter === 'DOMESTIC' ? 'active' : ''}`}
                  onClick={() => setRouteFilter('DOMESTIC')}
                >
                  Daxili
                </button>
                <button
                  type="button"
                  className={`va-filter-tab ${routeFilter === 'FOREIGN' ? 'active' : ''}`}
                  onClick={() => setRouteFilter('FOREIGN')}
                >
                  Xarici
                </button>
                <button
                  type="button"
                  className={`va-filter-tab ${routeFilter === 'HIGH_OCC' ? 'active' : ''}`}
                  onClick={() => setRouteFilter('HIGH_OCC')}
                >
                  Yüksək Doluluq (≥70%)
                </button>
                <button
                  type="button"
                  className={`va-filter-tab ${routeFilter === 'LOW_OCC' ? 'active' : ''}`}
                  onClick={() => setRouteFilter('LOW_OCC')}
                >
                  Boş Qalan (&lt;40%)
                </button>
              </div>
            </div>

            <div className="va-table-responsive">
              <table className="va-yield-table">
                <thead>
                  <tr>
                    <th>Tur Adı</th>
                    <th>Doluluq (Load Factor)</th>
                    <th>Baza Qiymət</th>
                    <th>Cari Tətbiq Olunan</th>
                    <th>Smart Yield Qaydası</th>
                    <th>Əməliyyat</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoutes.length > 0 ? (
                    filteredRoutes.map((r) => {
                      const yieldInfo = yieldOverview.find((y) => y.tourId === r.id);
                      const isSurge = yieldInfo?.ruleTriggered === 'SURGE_HIGH_DEMAND';
                      const isLastMin = yieldInfo?.ruleTriggered === 'LAST_MINUTE_FLASH';
                      const isEarly = yieldInfo?.ruleTriggered === 'EARLY_BIRD_DISCOUNT';

                      return (
                        <tr key={r.id}>
                          <td>
                            <strong>{r.title}</strong>
                            <span className="va-table-sub">
                              {r.type === 'DOMESTIC' ? 'Daxili Tur' : 'Xarici Tur'}
                            </span>
                          </td>
                          <td>
                            <div className="va-occupancy-bar-wrap">
                              <div
                                className="va-occupancy-fill"
                                style={{
                                  width: `${r.occupancyRate}%`,
                                  background:
                                    r.occupancyRate >= 75
                                      ? '#10b981'
                                      : r.occupancyRate >= 40
                                      ? '#2563eb'
                                      : '#f59e0b',
                                }}
                              />
                            </div>
                            <span className="va-occupancy-text">
                              {r.bookedSeats} / {r.totalCapacity} yer ({r.occupancyRate}%)
                            </span>
                          </td>
                          <td>
                            <strong>{r.basePrice} AZN</strong>
                          </td>
                          <td>
                            <strong
                              style={{
                                color: isSurge ? '#ea580c' : isLastMin ? '#10b981' : '#0f172a',
                              }}
                            >
                              {yieldInfo?.appliedPrice || r.basePrice} AZN
                            </strong>
                          </td>
                          <td>
                            {isSurge ? (
                              <span className="va-yield-badge surge">
                                <Flame size={12} /> Surge (+{r.surgePercent ?? 10}%)
                              </span>
                            ) : isLastMin ? (
                              <span className="va-yield-badge last-min">
                                <Zap size={12} /> Flash Deal (-{r.lastMinuteDiscount ?? 15}%)
                              </span>
                            ) : isEarly ? (
                              <span className="va-yield-badge early">
                                Early Bird (-{r.earlyBirdDiscount ?? 10}%)
                              </span>
                            ) : r.isDynamicPricingActive ? (
                              <span className="va-yield-badge standard active-ready">
                                <ShieldCheck size={12} /> Standart Qiymət (Nəzarətdə)
                              </span>
                            ) : (
                              <span className="va-yield-badge standard">Deaktiv</span>
                            )}
                          </td>
                          <td>
                            {canEditYield ? (
                              <button
                                type="button"
                                className="va-btn-configure-yield"
                                onClick={() => openYieldModal(r)}
                                title={
                                  canUseYieldAnalytics
                                    ? 'Smart Yield qaydalarını tənzimlə'
                                    : 'Smart Yield qaydaları Biznes+ abunəlik planları üçün aktivdir'
                                }
                              >
                                {canUseYieldAnalytics ? <Sliders size={13} /> : <Lock size={13} />}
                                <span>Qaydaları Tənzimlə</span>
                                {!canUseYieldAnalytics && (
                                  <span className="va-plan-badge">Biznes+</span>
                                )}
                              </button>
                            ) : (
                              <span className="va-yield-badge standard">Yalnız Baxış</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={6} className="va-empty-table-cell">
                        Seçilmiş filtrə uyğun tur tapılmadı
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* SECTION 2: SMART YIELD AUDIT JURNALI */}
          <div className="va-card">
            <div className="va-card-header-flex">
              <div>
                <div className="va-audit-title-row">
                  <History size={18} color="#2563eb" />
                  <h3>Smart Yield Audit Jurnalı (Canlı Qiymət Dəyişikliyi Tarixçəsi)</h3>
                </div>
                <p>
                  Sistem tərəfindən yüksək tələbat, son dəqiqə və ya erkən rezervasiya səbəbilə avtomatik tənzimlənmiş qiymət audit qeydləri
                </p>
              </div>
            </div>

            <div className="va-table-responsive">
              <table className="va-yield-table">
                <thead>
                  <tr>
                    <th>Tarix və Vaxt</th>
                    <th>Tur Adı</th>
                    <th>Tətbiq Olunan Qayda</th>
                    <th>Doluluq</th>
                    <th>Baza Qiymət</th>
                    <th>Dinamik Qiymət</th>
                    <th>Gəlir Təsiri</th>
                  </tr>
                </thead>
                <tbody>
                  {yieldLogsData?.logs && yieldLogsData.logs.length > 0 ? (
                    yieldLogsData.logs.slice(0, 15).map((log) => {
                      const isUp = log.difference > 0;
                      return (
                        <tr key={log.id}>
                          <td style={{ color: '#64748b', fontSize: '12px' }}>
                            {new Date(log.createdAt).toLocaleString('az-AZ', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td>
                            <strong>{log.tourTitle}</strong>
                          </td>
                          <td>
                            {log.ruleTriggered === 'SURGE_HIGH_DEMAND' ? (
                              <span className="va-yield-badge surge">
                                <Flame size={12} /> Surge (Yüksək Tələbat)
                              </span>
                            ) : log.ruleTriggered === 'LAST_MINUTE_FLASH' ? (
                              <span className="va-yield-badge last-min">
                                <Zap size={12} /> Flash Deal (Son Dəqiqə)
                              </span>
                            ) : log.ruleTriggered === 'EARLY_BIRD_DISCOUNT' ? (
                              <span className="va-yield-badge early">
                                Early Bird (Erkən Rezervasiya)
                              </span>
                            ) : (
                              <span className="va-yield-badge standard">{log.ruleTriggered}</span>
                            )}
                          </td>
                          <td>
                            {log.occupancyRate !== null ? (
                              <span style={{ fontWeight: 600 }}>{log.occupancyRate}%</span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>{log.basePrice} AZN</td>
                          <td>
                            <strong style={{ color: isUp ? '#ea580c' : '#10b981' }}>
                              {log.appliedPrice} AZN
                            </strong>
                          </td>
                          <td>
                            {isUp ? (
                              <span style={{ color: '#ea580c', fontWeight: 700 }}>
                                +{log.difference} AZN
                              </span>
                            ) : log.difference < 0 ? (
                              <span style={{ color: '#10b981', fontWeight: 700 }}>
                                {log.difference} AZN
                              </span>
                            ) : (
                              <span style={{ color: '#94a3b8' }}>0 AZN</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="va-empty-table-cell">
                        Dinamik qiymət qaydaları aktiv olduqda və tələbat/tarix şərtləri ödəndikdə avtomatik audit qeydləri burada görünəcək.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* YIELD CONFIGURATION MODAL (100% Real-Data Hydrated) */}
      {selectedRouteForYield && (
        <div className="va-modal-backdrop" onClick={closeYieldModal}>
          <div className="va-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="va-modal-header">
              <div>
                <div className="va-modal-sub">Smart Yield Mühərriki Tənzimləməsi</div>
                <h3>{selectedRouteForYield.title}</h3>
              </div>
              <button
                type="button"
                className="va-modal-close-btn"
                onClick={closeYieldModal}
                aria-label="Bağla"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveYieldRules}>
              {yieldFormError && (
                <div className="va-modal-alert-error">
                  <AlertCircle size={16} />
                  <span>{yieldFormError}</span>
                </div>
              )}
              {yieldFormSuccess && (
                <div className="va-modal-alert-success">
                  <CheckCircle2 size={16} />
                  <span>Dinamik qiymət qaydaları bazada uğurla yadda saxlanıldı!</span>
                </div>
              )}

              {/* Master Switch */}
              <div className="va-yield-switch-row">
                <div>
                  <strong>Bu Tur üçün Dinamik Qiymətləndirmə</strong>
                  <p>Sistem doluluq və çıxış tarixinə əsasən qiyməti avtomatik artırıb endirəcək</p>
                </div>
                <label className="va-toggle-switch">
                  <input
                    type="checkbox"
                    checked={dynamicPricingActive}
                    onChange={(e) => setDynamicPricingActive(e.target.checked)}
                  />
                  <span className="va-toggle-slider" />
                </label>
              </div>

              {/* Live Calculation Preview Card */}
              <div className="va-modal-calc-preview">
                <div className="va-preview-item">
                  <span>Baza Qiymət:</span>
                  <strong>{selectedRouteForYield.basePrice} AZN</strong>
                </div>
                <div className="va-preview-item">
                  <span>Surge Qiymət (+{surgePercent}%):</span>
                  <strong style={{ color: '#ea580c' }}>
                    {Math.round(selectedRouteForYield.basePrice * (1 + surgePercent / 100))} AZN
                  </strong>
                </div>
                <div className="va-preview-item">
                  <span>Son Dəqiqə (-{lastMinuteDiscount}%):</span>
                  <strong style={{ color: '#10b981' }}>
                    {Math.round(selectedRouteForYield.basePrice * (1 - lastMinuteDiscount / 100))} AZN
                  </strong>
                </div>
              </div>

              {dynamicPricingActive && (
                <div className="va-yield-rules-fields">
                  {/* Surge Section */}
                  <div className="va-yield-rule-card">
                    <div className="va-rule-title">
                      <Flame size={16} color="#ea580c" />
                      <strong>Yüksək Tələbat Artımı (Surge Pricing)</strong>
                    </div>
                    <p className="va-rule-sub">
                      Avtobus dolmaq üzrə olanda qiyməti qaldıraraq gəliri maksimallaşdırın.
                    </p>
                    <div className="va-rule-inputs-2col">
                      <div>
                        <label>Son neçə yer qaldıqda aktivləşsin?</label>
                        <input
                          type="number"
                          min="1"
                          max="20"
                          value={surgeThreshold}
                          onChange={(e) => setSurgeThreshold(Number(e.target.value))}
                        />
                      </div>
                      <div>
                        <label>Artım faizi (+%)</label>
                        <input
                          type="number"
                          min="5"
                          max="50"
                          value={surgePercent}
                          onChange={(e) => setSurgePercent(Number(e.target.value))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Last Minute Section */}
                  <div className="va-yield-rule-card">
                    <div className="va-rule-title">
                      <Zap size={16} color="#10b981" />
                      <strong>Son Dəqiqə Fürsəti (Flash Deal)</strong>
                    </div>
                    <p className="va-rule-sub">
                      Çıxışa az qalmış boş qalan oturacaqları endirimlə doldurun.
                    </p>
                    <div className="va-rule-inputs-2col">
                      <div>
                        <label>Çıxışa neçə saat qalmış?</label>
                        <input
                          type="number"
                          min="12"
                          max="72"
                          value={lastMinuteHours}
                          onChange={(e) => setLastMinuteHours(Number(e.target.value))}
                        />
                      </div>
                      <div>
                        <label>Endirim faizi (-%)</label>
                        <input
                          type="number"
                          min="5"
                          max="40"
                          value={lastMinuteDiscount}
                          onChange={(e) => setLastMinuteDiscount(Number(e.target.value))}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Early Bird Section */}
                  <div className="va-yield-rule-card">
                    <div className="va-rule-title">
                      <Calendar size={16} color="#2563eb" />
                      <strong>Erkən Rezervasiya Təşviqi (Early Bird)</strong>
                    </div>
                    <p className="va-rule-sub">
                      Həftələr öncədən sifariş edənlərə kiçik endirim təklif edin.
                    </p>
                    <div className="va-rule-inputs-2col">
                      <div>
                        <label>Neçə gün öncədən?</label>
                        <input
                          type="number"
                          min="14"
                          max="90"
                          value={earlyBirdDays}
                          onChange={(e) => setEarlyBirdDays(Number(e.target.value))}
                        />
                      </div>
                      <div>
                        <label>Endirim faizi (-%)</label>
                        <input
                          type="number"
                          min="5"
                          max="25"
                          value={earlyBirdDiscount}
                          onChange={(e) => setEarlyBirdDiscount(Number(e.target.value))}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="va-modal-actions">
                <button type="button" className="va-btn-cancel-modal" onClick={closeYieldModal}>
                  Ləğv et
                </button>
                <button type="submit" className="va-btn-submit-modal" disabled={yieldSaving}>
                  {yieldSaving ? 'Yadda saxlanılır...' : 'Qaydaları Tətbiq Et'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
