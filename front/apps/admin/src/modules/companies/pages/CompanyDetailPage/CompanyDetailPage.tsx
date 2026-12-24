import React, { useCallback, useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Button, Badge, Spinner } from '@toursales/ui';
import {
  ArrowLeft,
  ShieldAlert,
  AlertCircle,
  RefreshCw,
  Wallet,
  Clock,
  TrendingUp,
  Award,
  ExternalLink,
  MapPin,
  Briefcase,
  Users,
  ShoppingBag,
  FileText,
  ArrowUpRight,
  CreditCard,
} from 'lucide-react';
import { companiesApi } from '../../companiesApi';
import {
  formatAdminTourDestination,
  formatTourPriceRange,
  getTourPriceRange,
  getTourSearchText,
  normalizeTour,
} from '../../../moderation/moderationApi';
import { CompanyVerificationModal } from '../../components/CompanyVerificationModal/CompanyVerificationModal';
import { Company } from '@toursales/types';
import { formatAzDate, formatAzDateTime, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './CompanyDetailPage.css';

interface EnrichedCompanyPlan {
  id: string;
  name: string;
  monthlyPrice?: number | string;
  domesticCommission?: number | string;
  foreignCommission?: number | string;
  commissionRate?: number;
}

interface EnrichedCompany extends Company {
  totalTurnover?: number;
  plan?: EnrichedCompanyPlan | null;
  tours?: any[];
  bookings?: any[];
  customBids?: any[];
  users?: any[];
  transactions?: any[];
  payouts?: any[];
}

type CompanyTabKey = 'tours' | 'bookings' | 'customBids' | 'users' | 'transactions' | 'payouts';

const statusBadgeVariant = (status?: string | null): 'success' | 'warning' | 'error' | 'primary' | 'neutral' => {
  const s = String(status || '').toLowerCase();
  if (['active', 'approved', 'completed', 'confirmed', 'paid', 'accepted'].includes(s)) return 'success';
  if (['pending', 'processing', 'in_progress', 'open'].includes(s)) return 'warning';
  if (['rejected', 'cancelled', 'canceled', 'failed', 'suspended'].includes(s)) return 'error';
  return 'neutral';
};

export const CompanyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [company, setCompany] = useState<EnrichedCompany | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isVerifyOpen, setIsVerifyOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<CompanyTabKey>('tours');
  const [tourSearch, setTourSearch] = useState('');

  const loadCompany = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await companiesApi.getCompanyById(id);
      setCompany(data as EnrichedCompany);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Agentlik məlumatları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setTourSearch('');
    loadCompany();
  }, [loadCompany]);

  if (loading) {
    return (
      <div className="company-detail-loading">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="company-detail-error-wrap">
        <Link to="/companies" className="back-btn">
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>Agentliklərə qayıt</span>
        </Link>
        <div className="company-detail-error-banner">
          <AlertCircle size={18} strokeWidth={1.75} />
          <span>{error || 'Agentlik tapılmadı.'}</span>
          <Button variant="secondary" size="sm" onClick={loadCompany}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      </div>
    );
  }

  const normalizedStatus = String(company.status || '').toLowerCase();
  const statusVariant =
    normalizedStatus === 'active'
      ? 'success'
      : normalizedStatus === 'pending'
      ? 'warning'
      : 'error';

  const statusLabel =
    normalizedStatus === 'active'
      ? 'Aktiv'
      : normalizedStatus === 'pending'
      ? 'Gözləmədə'
      : normalizedStatus === 'suspended'
      ? 'Dayandırılmış'
      : 'İmtina Edilmiş';

  const activePlan = company.plan || company.subscriptionPlan;
  const domesticRate = Number(
    (activePlan as EnrichedCompanyPlan | undefined)?.domesticCommission ?? company.commissionRate ?? 0
  );
  const foreignRate = Number(
    (activePlan as EnrichedCompanyPlan | undefined)?.foreignCommission ?? company.commissionRate ?? 0
  );

  const tours = (company.tours ?? []).map((t) => normalizeTour(t));
  const normalizedTourSearch = tourSearch.trim().toLowerCase();
  const filteredTours = normalizedTourSearch
    ? tours.filter((t) => getTourSearchText(t).toLowerCase().includes(normalizedTourSearch))
    : tours;
  const bookings = company.bookings ?? [];
  const customBids = company.customBids ?? [];
  const users = company.users ?? [];
  const transactions = company.transactions ?? [];
  const payouts = company.payouts ?? [];

  const tabs: { key: CompanyTabKey; label: string; count: number; icon: React.ReactNode }[] = [
    { key: 'tours', label: 'Turlar', count: tours.length, icon: <MapPin size={15} /> },
    { key: 'bookings', label: 'Sifarişlər', count: bookings.length, icon: <ShoppingBag size={15} /> },
    { key: 'customBids', label: 'Fərdi Tur Təklifləri', count: customBids.length, icon: <FileText size={15} /> },
    { key: 'users', label: 'Komanda Üzvləri', count: users.length, icon: <Users size={15} /> },
    { key: 'transactions', label: 'Əməliyyatlar', count: transactions.length, icon: <CreditCard size={15} /> },
    { key: 'payouts', label: 'Pul Çıxarışları', count: payouts.length, icon: <ArrowUpRight size={15} /> },
  ];

  return (
    <div className="company-detail-page">
      <div className="detail-header">
        <div className="detail-title-wrap">
          <Link to="/companies" className="back-btn">
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Geri</span>
          </Link>
          <div>
            <div className="detail-title-row">
              <h1>{company.name}</h1>
              <Badge variant={statusVariant}>{statusLabel}</Badge>
            </div>
            <p className="detail-subtitle">
              ID: {company.id} {company.legalName ? `• ${company.legalName}` : ''}
            </p>
          </div>
        </div>

        <div className="detail-header-actions">
          <Button variant="primary" onClick={() => setIsVerifyOpen(true)}>
            <ShieldAlert size={15} strokeWidth={1.75} />
            <span>Statusu Dəyiş</span>
          </Button>
        </div>
      </div>

      {/* Financial Summary KPI Cards */}
      <div className="company-kpi-grid">
        <div className="company-kpi-card">
          <div className="company-kpi-icon kpi-green">
            <Wallet size={20} strokeWidth={1.75} />
          </div>
          <div className="company-kpi-content">
            <span className="company-kpi-label">Mövcud Balans</span>
            <strong className="company-kpi-value">{formatCurrency(company.availableBalance)}</strong>
          </div>
        </div>

        <div className="company-kpi-card">
          <div className="company-kpi-icon kpi-amber">
            <Clock size={20} strokeWidth={1.75} />
          </div>
          <div className="company-kpi-content">
            <span className="company-kpi-label">Dondurulmuş Balans</span>
            <strong className="company-kpi-value">{formatCurrency(company.frozenBalance ?? company.pendingBalance ?? 0)}</strong>
          </div>
        </div>

        <div className="company-kpi-card">
          <div className="company-kpi-icon kpi-blue">
            <TrendingUp size={20} strokeWidth={1.75} />
          </div>
          <div className="company-kpi-content">
            <span className="company-kpi-label">Ümumi Dövriyyə</span>
            <strong className="company-kpi-value">{formatCurrency(company.totalTurnover ?? 0)}</strong>
          </div>
        </div>

        <div className="company-kpi-card">
          <div className="company-kpi-icon kpi-purple">
            <Award size={20} strokeWidth={1.75} />
          </div>
          <div className="company-kpi-content">
            <span className="company-kpi-label">Aktiv Plan</span>
            <strong className="company-kpi-value">{activePlan?.name || 'Standart'}</strong>
            <span className="company-kpi-sub">
              Daxili {domesticRate}% / Xarici {foreignRate}%
            </span>
          </div>
        </div>
      </div>

      {company.rejectionReason && (
        <div className="detail-card detail-card-rejection">
          <h3>Son Bildiriş / İmtina Səbəbi</h3>
          <p className="rejection-text">{company.rejectionReason}</p>
        </div>
      )}

      {/* Legal & Contact Info */}
      <div className="detail-card">
        <h3>
          <Briefcase size={17} strokeWidth={1.75} />
          <span>Hüquqi & Əlaqə Məlumatları</span>
        </h3>
        <div className="info-grid">
          <div className="info-group">
            <label>VÖEN</label>
            <div className="value">{company.voen || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Rəsmi E-poçt</label>
            <div className="value">{company.email || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Əlaqə Telefonu</label>
            <div className="value">{company.phone || company.phoneNumber || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Şəhər</label>
            <div className="value">{company.city || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Faktiki Hüquqi Ünvan</label>
            <div className="value">{company.address || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Veb-sayt</label>
            <div className="value">
              {company.website ? (
                <a
                  href={company.website.startsWith('http') ? company.website : `https://${company.website}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="detail-external-link"
                >
                  <span>{company.website}</span>
                  <ExternalLink size={13} />
                </a>
              ) : (
                'Qeyd edilməyib'
              )}
            </div>
          </div>
          <div className="info-group">
            <label>İş Saatları</label>
            <div className="value">{company.workingHours || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Qeydiyyat Tarixi</label>
            <div className="value">{formatAzDate(company.createdAt)}</div>
          </div>
        </div>
        {company.description && (
          <div className="info-description-box">
            <label>Şirkət Haqqında</label>
            <p>{company.description}</p>
          </div>
        )}
      </div>

      {/* Bank & Accounting Details */}
      <div className="detail-card">
        <h3>
          <CreditCard size={17} strokeWidth={1.75} />
          <span>Bank & Mühasibatlıq Rekvizitləri</span>
        </h3>
        <div className="info-grid">
          <div className="info-group">
            <label>Xidmət Göstərən Bank</label>
            <div className="value">{company.bankName || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Bank Hesabı (IBAN)</label>
            <div className="value mono-value">{company.iban || company.bankIban || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Bank VÖEN</label>
            <div className="value mono-value">{company.bankVoen || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>SWIFT / BIC</label>
            <div className="value mono-value">{company.swiftBic || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Mühasib Adı</label>
            <div className="value">{company.accountantName || 'Qeyd edilməyib'}</div>
          </div>
          <div className="info-group">
            <label>Mühasib Telefonu</label>
            <div className="value">{company.accountantPhone || 'Qeyd edilməyib'}</div>
          </div>
        </div>
      </div>

      {/* Tabs Section */}
      <div className="detail-card detail-tabs-card">
        <div className="detail-tabs-bar" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`detail-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span className="detail-tab-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="detail-tab-panel">
          {activeTab === 'tours' && (
            tours.length === 0 ? (
              <div className="detail-empty-state">Bu agentliyin hələ turu yoxdur.</div>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                    flexWrap: 'wrap',
                    marginBottom: '1rem',
                  }}
                >
                  <input
                    type="search"
                    value={tourSearch}
                    onChange={(e) => setTourSearch(e.target.value)}
                    placeholder="Tur adı, rayon, marşrut və ya kod ilə axtarın..."
                    aria-label="Şirkət turlarında axtar"
                    style={{
                      maxWidth: '380px',
                      width: '100%',
                      padding: '0.55rem 0.9rem',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-default)',
                      backgroundColor: 'var(--bg-app)',
                      color: 'var(--text-primary)',
                      fontSize: '0.875rem',
                    }}
                  />
                  {normalizedTourSearch && (
                    <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {filteredTours.length} / {tours.length} tur
                    </span>
                  )}
                </div>

                {filteredTours.length === 0 ? (
                  <div className="detail-empty-state">Axtarışa uyğun tur tapılmadı.</div>
                ) : (
                  <div className="detail-table-wrap">
                    <table className="detail-table">
                      <thead>
                        <tr>
                          <th>Tur Adı</th>
                          <th>İstiqamət</th>
                          <th>Qiymət</th>
                          <th>Tarix</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredTours.map((t) => {
                          const priceInfo = getTourPriceRange(t);
                          const destinationText = formatAdminTourDestination(t, 3);
                          const fullRouteTitle = formatAdminTourDestination(t);
                          return (
                            <tr key={t.id}>
                              <td>
                                <div className="table-primary-text">
                                  <Link to={`/moderation/tours/${t.id}`} className="detail-inline-link">
                                    {t.title || (t as any).name || 'Adsız Tur'}
                                  </Link>
                                </div>
                                <div className="table-secondary-text">{t.id}</div>
                              </td>
                              <td title={fullRouteTitle}>{destinationText}</td>
                              <td className="table-primary-text">
                                {priceInfo.isPackages ? (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '0.25rem' }}>
                                    <span>{formatTourPriceRange(priceInfo.min, priceInfo.max, t.currency || 'AZN')}</span>
                                    <Badge variant="info" size="sm">
                                      {priceInfo.packageCount} paket
                                    </Badge>
                                  </div>
                                ) : (
                                  formatCurrency(t.price)
                                )}
                              </td>
                              <td>{formatAzDate(t.startDate || t.createdAt)}</td>
                              <td>
                                <Badge variant={statusBadgeVariant(t.status)}>{t.status || 'Aktiv'}</Badge>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )
          )}

          {activeTab === 'bookings' && (
            bookings.length === 0 ? (
              <div className="detail-empty-state">Bu agentlik üzrə sifariş tapılmadı.</div>
            ) : (
              <div className="detail-table-wrap">
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>Sifariş №</th>
                      <th>Tur</th>
                      <th>Müştəri</th>
                      <th>Məbləğ / Ödənilib</th>
                      <th>Tarix</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="mono-value">{b.bookingNumber || b.id}</td>
                        <td>{b.tour?.title || '-'}</td>
                        <td>
                          <div className="table-primary-text">
                            {[b.passengerName, b.passengerSurname].filter(Boolean).join(' ') || b.contactEmail || '-'}
                          </div>
                          <div className="table-secondary-text">{b.contactEmail || b.contactNumber || ''}</div>
                        </td>
                        <td>
                          <div className="table-primary-text">{formatCurrency(b.totalAmount)}</div>
                          <div className="table-secondary-text">Ödənilib: {formatCurrency(b.paidAmount)}</div>
                        </td>
                        <td>{formatAzDate(b.createdAt)}</td>
                        <td>
                          <Badge variant={statusBadgeVariant(b.status)}>{b.status || '-'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'customBids' && (
            customBids.length === 0 ? (
              <div className="detail-empty-state">Fərdi tur təklifi tapılmadı.</div>
            ) : (
              <div className="detail-table-wrap">
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>Sorğu</th>
                      <th>Təklif Qiyməti</th>
                      <th>Sorğu Statusu</th>
                      <th>Təklif Statusu</th>
                      <th>Tarix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customBids.map((bid) => (
                      <tr key={bid.id}>
                        <td>
                          <Link to="/custom-tours" className="detail-inline-link">
                            {bid.request?.requestNumber || bid.requestId} — {bid.request?.title || 'Fərdi Tur'}
                          </Link>
                        </td>
                        <td className="table-primary-text">{formatCurrency(bid.price ?? bid.proposedPrice ?? 0)}</td>
                        <td>
                          <Badge variant={statusBadgeVariant(bid.request?.status)}>
                            {bid.request?.status || '-'}
                          </Badge>
                        </td>
                        <td>
                          <Badge variant={statusBadgeVariant(bid.status)}>{bid.status || '-'}</Badge>
                        </td>
                        <td>{formatAzDate(bid.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'users' && (
            users.length === 0 ? (
              <div className="detail-empty-state">Komanda üzvü tapılmadı.</div>
            ) : (
              <div className="detail-table-wrap">
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>Ad Soyad</th>
                      <th>E-poçt</th>
                      <th>Telefon</th>
                      <th>Agentlik Rolu</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <Link to={`/users/${u.id}`} className="detail-inline-link">
                            {u.name || 'Adsız'}
                          </Link>
                        </td>
                        <td>{u.email}</td>
                        <td>{u.phoneNumber || '-'}</td>
                        <td>
                          <Badge variant="primary">{u.agencyRole || u.role || '-'}</Badge>
                        </td>
                        <td>
                          <Badge variant={statusBadgeVariant(u.status)}>{u.status || 'Aktiv'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'transactions' && (
            transactions.length === 0 ? (
              <div className="detail-empty-state">Maliyyə əməliyyatı tapılmadı.</div>
            ) : (
              <div className="detail-table-wrap">
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Növ</th>
                      <th>Məbləğ</th>
                      <th>Status</th>
                      <th>Tarix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((tx) => (
                      <tr key={tx.id}>
                        <td className="mono-value">{tx.id}</td>
                        <td>{tx.type || '-'}</td>
                        <td className="table-primary-text">{formatCurrency(tx.amount)}</td>
                        <td>
                          <Badge variant={statusBadgeVariant(tx.status)}>{tx.status || '-'}</Badge>
                        </td>
                        <td>{formatAzDateTime(tx.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'payouts' && (
            payouts.length === 0 ? (
              <div className="detail-empty-state">Pul çıxarışı sorğusu tapılmadı.</div>
            ) : (
              <div className="detail-table-wrap">
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Məbləğ</th>
                      <th>Metod / Hesab</th>
                      <th>Status</th>
                      <th>Tarix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payouts.map((p) => (
                      <tr key={p.id}>
                        <td className="mono-value">{p.id}</td>
                        <td className="table-primary-text">{formatCurrency(p.amount)}</td>
                        <td className="mono-value">{p.iban || p.payoutAccount || p.method || '-'}</td>
                        <td>
                          <Badge variant={statusBadgeVariant(p.status)}>{p.status || '-'}</Badge>
                        </td>
                        <td>{formatAzDateTime(p.payoutDate || p.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>

      <CompanyVerificationModal
        company={company}
        isOpen={isVerifyOpen}
        onClose={() => setIsVerifyOpen(false)}
        onSuccess={loadCompany}
      />
    </div>
  );
};
