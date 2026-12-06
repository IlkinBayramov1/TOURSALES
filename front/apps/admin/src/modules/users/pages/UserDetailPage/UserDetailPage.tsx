import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Button, Spinner } from '@toursales/ui';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Building2,
  Compass,
  CreditCard,
  Headphones,
  MessageSquare,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { AdminUserDetail, usersApi } from '../../usersApi';
import { formatAzDate, formatAzDateTime, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './UserDetailPage.css';

type UserTabKey =
  | 'bookingHistory'
  | 'customTourRequests'
  | 'hotelBookings'
  | 'supportTickets'
  | 'loyaltyHistory'
  | 'conversations';

const statusBadgeVariant = (status?: string | null): 'success' | 'warning' | 'error' | 'primary' | 'neutral' => {
  const s = String(status || '').toLowerCase();
  if (['active', 'completed', 'confirmed', 'paid', 'resolved', 'closed', 'accepted'].includes(s)) return 'success';
  if (['pending', 'open', 'in_progress', 'processing'].includes(s)) return 'warning';
  if (['cancelled', 'canceled', 'rejected', 'failed', 'suspended'].includes(s)) return 'error';
  return 'neutral';
};

export const UserDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<UserTabKey>('bookingHistory');

  const loadUser = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setError(null);
      const data = await usersApi.getUserById(id);
      setUser(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'İstifadəçi məlumatları yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  if (loading) {
    return (
      <div className="user-detail-loading">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="user-detail-error-wrap">
        <Link to="/users" className="user-back-btn">
          <ArrowLeft size={16} strokeWidth={1.75} />
          <span>İstifadəçilərə qayıt</span>
        </Link>
        <div className="user-detail-error-banner">
          <AlertCircle size={18} strokeWidth={1.75} />
          <span>{error || 'İstifadəçi tapılmadı.'}</span>
          <Button variant="secondary" size="sm" onClick={loadUser}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      </div>
    );
  }

  const roleStr = String(user.role || 'User');
  const roleVariant = roleStr === 'SuperAdmin' ? 'error' : roleStr === 'Vendor' ? 'primary' : 'neutral';

  const isAnon = Boolean(user.deletedAt) || String(user.status || '').toLowerCase() === 'anonymized';
  const isSuspended = String(user.status || '').toLowerCase() === 'suspended';
  const statusVariant = isAnon ? 'neutral' : isSuspended ? 'error' : 'success';
  const statusLabel = isAnon ? 'Anonimləşdirilib' : isSuspended ? 'Dayandırılmış' : 'Aktiv';

  const hasDebt = Number(user.debtAmount || 0) > 0;

  const tabs: { key: UserTabKey; label: string; count: number; icon: React.ReactNode }[] = [
    { key: 'bookingHistory', label: 'Tur Sifarişləri', count: user.bookingHistory.length, icon: <ShoppingBag size={15} /> },
    { key: 'customTourRequests', label: 'Fərdi Tur Sorğuları', count: user.customTourRequests.length, icon: <Compass size={15} /> },
    { key: 'hotelBookings', label: 'Otel Rezervasiyaları', count: user.hotelBookings.length, icon: <Building2 size={15} /> },
    { key: 'supportTickets', label: 'Dəstək Biletləri', count: user.supportTickets.length, icon: <Headphones size={15} /> },
    { key: 'loyaltyHistory', label: 'Loyallıq Tarixçəsi', count: user.loyaltyHistory.length, icon: <Sparkles size={15} /> },
    { key: 'conversations', label: 'Daxili Yazışmalar', count: user.conversations.length, icon: <MessageSquare size={15} /> },
  ];

  return (
    <div className="user-detail-page">
      <div className="user-detail-header">
        <div className="user-detail-title-wrap">
          <Link to="/users" className="user-back-btn">
            <ArrowLeft size={16} strokeWidth={1.75} />
            <span>Geri</span>
          </Link>
          <div>
            <div className="user-detail-title-row">
              <h1>{user.name || 'Adsız İstifadəçi'}</h1>
              <Badge variant={roleVariant}>{roleStr}</Badge>
              <Badge variant={statusVariant}>{statusLabel}</Badge>
            </div>
            <p className="user-detail-subtitle">
              ID: {user.id} • {user.email}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="user-kpi-grid">
        <div className="user-kpi-card">
          <div className="user-kpi-icon kpi-purple">
            <Award size={20} strokeWidth={1.75} />
          </div>
          <div className="user-kpi-content">
            <span className="user-kpi-label">Loyallıq Balı</span>
            <strong className="user-kpi-value">{user.loyaltyPoints ?? 0} bal</strong>
            {user.loyaltyTier && <span className="user-kpi-sub">{user.loyaltyTier}</span>}
          </div>
        </div>

        <div className="user-kpi-card">
          <div className="user-kpi-icon kpi-blue">
            <ShoppingBag size={20} strokeWidth={1.75} />
          </div>
          <div className="user-kpi-content">
            <span className="user-kpi-label">Sifariş Sayı</span>
            <strong className="user-kpi-value">{user.bookingCount}</strong>
          </div>
        </div>

        <div className="user-kpi-card">
          <div className="user-kpi-icon kpi-green">
            <Wallet size={20} strokeWidth={1.75} />
          </div>
          <div className="user-kpi-content">
            <span className="user-kpi-label">Ümumi Xərc</span>
            <strong className="user-kpi-value">{formatCurrency(user.totalSpent)}</strong>
          </div>
        </div>

        <div className="user-kpi-card">
          <div className={`user-kpi-icon ${hasDebt ? 'kpi-red' : 'kpi-neutral'}`}>
            <CreditCard size={20} strokeWidth={1.75} />
          </div>
          <div className="user-kpi-content">
            <span className="user-kpi-label">Borc Statusu</span>
            <strong className={`user-kpi-value ${hasDebt ? 'text-danger' : ''}`}>
              {user.debtStatus || 'Borcu yoxdur'}
            </strong>
          </div>
        </div>
      </div>

      {/* Profile Information */}
      <div className="user-detail-card">
        <h3>
          <UserIcon size={17} strokeWidth={1.75} />
          <span>Profil Məlumatları</span>
        </h3>
        <div className="user-info-grid">
          <div className="user-info-group">
            <label>E-poçt</label>
            <div className="value">{user.email || '-'}</div>
          </div>
          <div className="user-info-group">
            <label>Telefon</label>
            <div className="value">{user.phoneNumber || user.phone || 'Qeyd edilməyib'}</div>
          </div>
          <div className="user-info-group">
            <label>Qeydiyyat Tarixi</label>
            <div className="value">{formatAzDateTime(user.createdAt)}</div>
          </div>
          <div className="user-info-group">
            <label>Rol</label>
            <div className="value">{roleStr}</div>
          </div>
        </div>
      </div>

      {/* Tabs Section */}
      <div className="user-detail-card user-tabs-card">
        <div className="user-tabs-bar" role="tablist">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className={`user-tab-btn ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span className="user-tab-count">{tab.count}</span>
            </button>
          ))}
        </div>

        <div className="user-tab-panel">
          {activeTab === 'bookingHistory' && (
            user.bookingHistory.length === 0 ? (
              <div className="user-empty-state">Tur sifarişi tapılmadı.</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-table">
                  <thead>
                    <tr>
                      <th>Sifariş №</th>
                      <th>Tur</th>
                      <th>Ümumi Məbləğ</th>
                      <th>Ödənilib / Qalıq</th>
                      <th>Tarix</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.bookingHistory.map((b) => (
                      <tr key={b.id}>
                        <td className="mono-value">{b.bookingNumber || b.id}</td>
                        <td>
                          <div className="table-primary-text">{b.tour?.title || 'Tur'}</div>
                          {b.tour?.startDate && (
                            <div className="table-secondary-text">Başlama: {formatAzDate(b.tour.startDate)}</div>
                          )}
                        </td>
                        <td className="table-primary-text">{formatCurrency(b.totalAmount)}</td>
                        <td>
                          <div className="table-primary-text">{formatCurrency(b.paidAmount)}</div>
                          {Number(b.remainingAmount || 0) > 0 && (
                            <div className="table-secondary-text text-danger">
                              Qalıq: {formatCurrency(b.remainingAmount)}
                            </div>
                          )}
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

          {activeTab === 'customTourRequests' && (
            user.customTourRequests.length === 0 ? (
              <div className="user-empty-state">Fərdi tur sorğusu tapılmadı.</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-table">
                  <thead>
                    <tr>
                      <th>Sorğu №</th>
                      <th>Başlıq / İstiqamət</th>
                      <th>Büdcə</th>
                      <th>Təkliflər</th>
                      <th>Status</th>
                      <th>Əməliyyat</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.customTourRequests.map((req) => (
                      <tr key={req.id}>
                        <td className="mono-value">{req.requestNumber || req.id}</td>
                        <td>
                          <div className="table-primary-text">{req.title || 'Fərdi Tur'}</div>
                          <div className="table-secondary-text">{req.destination || '-'}</div>
                        </td>
                        <td className="table-primary-text">
                          {req.budget ? formatCurrency(req.budget) : '-'}
                        </td>
                        <td>{req._count?.bids ?? 0} təklif</td>
                        <td>
                          <Badge variant={statusBadgeVariant(req.status)}>{req.status || '-'}</Badge>
                        </td>
                        <td>
                          <Link to="/custom-tours" className="user-inline-link">
                            Fərdi Turlara bax
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'hotelBookings' && (
            user.hotelBookings.length === 0 ? (
              <div className="user-empty-state">Otel rezervasiyası tapılmadı.</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-table">
                  <thead>
                    <tr>
                      <th>Rezervasiya №</th>
                      <th>Otel</th>
                      <th>Giriş / Çıxış</th>
                      <th>Məbləğ</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.hotelBookings.map((hb) => (
                      <tr key={hb.id}>
                        <td className="mono-value">{hb.bookingNumber || hb.id}</td>
                        <td>
                          <div className="table-primary-text">{hb.hotel?.name || 'Otel'}</div>
                          <div className="table-secondary-text">{hb.hotel?.city || ''}</div>
                        </td>
                        <td>
                          {formatAzDate(hb.checkIn)} — {formatAzDate(hb.checkOut)}
                        </td>
                        <td className="table-primary-text">
                          {formatCurrency(hb.totalAmount ?? hb.totalPrice ?? 0)}
                        </td>
                        <td>
                          <Badge variant={statusBadgeVariant(hb.status)}>{hb.status || '-'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'supportTickets' && (
            user.supportTickets.length === 0 ? (
              <div className="user-empty-state">Dəstək bileti tapılmadı.</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-table">
                  <thead>
                    <tr>
                      <th>Bilet №</th>
                      <th>Mövzu</th>
                      <th>Prioritet</th>
                      <th>Tarix</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.supportTickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td className="mono-value">{ticket.ticketNumber || ticket.id}</td>
                        <td>
                          <div className="table-primary-text">{ticket.subject || ticket.title || '-'}</div>
                          <div className="table-secondary-text">{ticket.category || ''}</div>
                        </td>
                        <td>{ticket.priority || 'Normal'}</td>
                        <td>{formatAzDateTime(ticket.createdAt)}</td>
                        <td>
                          <Badge variant={statusBadgeVariant(ticket.status)}>{ticket.status || '-'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'loyaltyHistory' && (
            user.loyaltyHistory.length === 0 ? (
              <div className="user-empty-state">Loyallıq balı tarixçəsi tapılmadı.</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-table">
                  <thead>
                    <tr>
                      <th>Əməliyyat</th>
                      <th>Açıqlama</th>
                      <th>Bal</th>
                      <th>Tarix</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.loyaltyHistory.map((item) => {
                      const pts = Number(item.points ?? item.amount ?? 0);
                      return (
                        <tr key={item.id}>
                          <td>
                            <Badge variant={pts >= 0 ? 'success' : 'warning'}>
                              {item.type || (pts >= 0 ? 'Qazanıldı' : 'Xərcləndi')}
                            </Badge>
                          </td>
                          <td>{item.description || item.reason || '-'}</td>
                          <td className={`table-primary-text ${pts >= 0 ? 'text-success' : 'text-danger'}`}>
                            {pts >= 0 ? `+${pts}` : pts}
                          </td>
                          <td>{formatAzDateTime(item.createdAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'conversations' && (
            user.conversations.length === 0 ? (
              <div className="user-empty-state">Daxili yazışma tapılmadı.</div>
            ) : (
              <div className="user-table-wrap">
                <table className="user-table">
                  <thead>
                    <tr>
                      <th>Şirkət / Agentlik</th>
                      <th>Mövzu / Son Mesaj</th>
                      <th>Status</th>
                      <th>Son Aktivlik</th>
                    </tr>
                  </thead>
                  <tbody>
                    {user.conversations.map((conv) => (
                      <tr key={conv.id}>
                        <td>
                          {conv.company?.id ? (
                            <Link to={`/companies/${conv.company.id}`} className="user-inline-link">
                              {conv.company.name || conv.company.id}
                            </Link>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td>{conv.subject || conv.lastMessage || conv.id}</td>
                        <td>
                          <Badge variant={statusBadgeVariant(conv.status)}>{conv.status || 'Aktiv'}</Badge>
                        </td>
                        <td>{formatAzDateTime(conv.lastMessageAt || conv.updatedAt || conv.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
