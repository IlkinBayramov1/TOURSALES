import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, ConfirmModal } from '@toursales/ui';
import { AlertCircle, Eye, RefreshCw, UserX } from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { AdminUserItem, usersApi } from '../../usersApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDate, formatCurrency, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './UsersManagePage.css';

export const UsersManagePage: React.FC = () => {
  const toast = useAdminToast();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [anonymizeTarget, setAnonymizeTarget] = useState<AdminUserItem | null>(null);
  const [anonymizing, setAnonymizing] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await usersApi.getUsers();
      setUsers(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'İstifadəçi siyahısı yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleAnonymize = async () => {
    if (!anonymizeTarget) return;
    try {
      setAnonymizing(true);
      await usersApi.anonymizeUser(anonymizeTarget.id);
      toast.success(`${anonymizeTarget.name} hesabı GDPR qaydalarına uyğun anonimləşdirildi.`);
      setAnonymizeTarget(null);
      loadUsers();
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Anonimləşdirmə zamanı xəta baş verdi.'));
    } finally {
      setAnonymizing(false);
    }
  };

  const filteredUsers = users.filter((u) => {
    const matchRole =
      roleFilter === 'ALL' ||
      String(u.role || '').toLowerCase() === roleFilter.toLowerCase();
    const isAnon = Boolean(u.deletedAt) || String(u.status || '').toLowerCase() === 'anonymized';
    const matchStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'ACTIVE' && !isAnon) ||
      (statusFilter === 'ANONYMIZED' && isAnon);
    return matchRole && matchStatus;
  });

  return (
    <div className="users-manage-page">
      <div className="users-manage-header">
        <div>
          <h1>İstifadəçilər & Müştərilər</h1>
          <p>Platforma istifadəçilərinin siyahısı, rezervasiya aktivliyi və GDPR anonimləşdirmə əməliyyatları</p>
        </div>

        <div className="users-filters-bar">
          <select
            className="users-filter-select"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Rol filtri"
          >
            <option value="ALL">Bütün Rollar</option>
            <option value="User">Müştəri (User)</option>
            <option value="Vendor">Agentlik (Vendor)</option>
            <option value="SuperAdmin">SuperAdmin</option>
          </select>

          <select
            className="users-filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Status filtri"
          >
            <option value="ALL">Bütün Statuslar</option>
            <option value="ACTIVE">Aktiv</option>
            <option value="ANONYMIZED">Anonimləşdirilmiş</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="users-error-banner">
          <span className="users-error-text">
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadUsers}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <DataTable
        data={filteredUsers}
        isLoading={loading}
        searchPlaceholder="Ad, e-poçt və ya telefon ilə axtarın..."
        searchField={(u: AdminUserItem) => `${u.name || ''} ${u.email || ''} ${u.phoneNumber || u.phone || ''}`}
        emptyMessage="Seçilmiş filtr üzrə istifadəçi tapılmadı."
        columns={[
          {
            header: 'İstifadəçi',
            accessor: (u: AdminUserItem) => (
              <div>
                <Link
                  to={`/users/${u.id}`}
                  style={{ fontWeight: 700, color: 'var(--primary-600)' }}
                >
                  {u.name || 'Adsız'}
                </Link>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>{u.email}</div>
              </div>
            ),
          },
          {
            header: 'Telefon',
            accessor: (u: AdminUserItem) => u.phoneNumber || u.phone || '-',
          },
          {
            header: 'Rol',
            accessor: (u: AdminUserItem) => {
              const r = String(u.role || 'User');
              const variant = r === 'SuperAdmin' ? 'error' : r === 'Vendor' ? 'primary' : 'neutral';
              return <Badge variant={variant}>{r}</Badge>;
            },
          },
          {
            header: 'Rezervasiya & Xərc',
            accessor: (u: AdminUserItem) => (
              <div>
                <div style={{ fontWeight: 600 }}>{u.bookingsCount ?? 0} rezervasiya</div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  {formatCurrency(u.totalSpent ?? 0)}
                </div>
              </div>
            ),
          },
          {
            header: 'Qeydiyyat',
            accessor: (u: AdminUserItem) => formatAzDate(u.createdAt),
          },
          {
            header: 'Status',
            accessor: (u: AdminUserItem) => {
              const isAnon = Boolean(u.deletedAt) || String(u.status || '').toLowerCase() === 'anonymized';
              return (
                <Badge variant={isAnon ? 'neutral' : 'success'}>
                  {isAnon ? 'Anonimləşdirilib' : 'Aktiv'}
                </Badge>
              );
            },
          },
          {
            header: 'Əməliyyat',
            accessor: (u: AdminUserItem) => {
              const isAnon = Boolean(u.deletedAt) || String(u.status || '').toLowerCase() === 'anonymized';
              const isAdmin = u.role === 'SuperAdmin';
              return (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Link to={`/users/${u.id}`}>
                    <Button variant="secondary" size="sm">
                      <Eye size={14} strokeWidth={1.75} />
                      <span>Bax</span>
                    </Button>
                  </Link>
                  {!isAnon && !isAdmin && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setAnonymizeTarget(u)}
                      style={{ color: 'var(--error-600)' }}
                    >
                      <UserX size={14} strokeWidth={1.75} />
                      <span>Anonimləşdir</span>
                    </Button>
                  )}
                </div>
              );
            },
          },
        ]}
      />

      <ConfirmModal
        isOpen={!!anonymizeTarget}
        title="GDPR Anonimləşdirmə"
        message={`"${anonymizeTarget?.name || ''}" (${anonymizeTarget?.email || ''}) hesabının şəxsi məlumatlarını geri qaytarılmaz şəkildə anonimləşdirmək istədiyinizə əminsiniz?`}
        confirmText="Anonimləşdir"
        cancelText="Ləğv et"
        variant="danger"
        isLoading={anonymizing}
        onConfirm={handleAnonymize}
        onCancel={() => setAnonymizeTarget(null)}
      />
    </div>
  );
};
