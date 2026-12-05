import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Button } from '@toursales/ui';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { DataTable } from '../../../../shared/components/DataTable/DataTable';
import { auditLogsApi, AuditLog } from '../../auditLogsApi';
import { formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './AuditLogsPage.css';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entityFilter, setEntityFilter] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('');

  const loadLogs = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await auditLogsApi.getLogs({
        entity: entityFilter || undefined,
        action: actionFilter || undefined,
      });
      setLogs(data);
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'Audit jurnalı yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [entityFilter, actionFilter]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const distinctEntities = Array.from(new Set(logs.map((l) => l.entity).filter(Boolean)));
  const distinctActions = Array.from(new Set(logs.map((l) => l.action).filter(Boolean)));

  return (
    <div className="audit-logs-page">
      <div className="audit-logs-header">
        <div>
          <h1>Təhlükəsizlik & Audit Qeydləri (Audit Trail)</h1>
          <p>Bütün inzibati hərəkətlərin, maliyyə təsdiqlərinin və sistem dəyişikliklərinin dəyişməz qeydləri</p>
        </div>

        <div className="audit-filters-bar">
          <select
            className="audit-filter-select"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Obyekt filtri"
          >
            <option value="">Bütün Obyektlər</option>
            {distinctEntities.map((ent) => (
              <option key={ent} value={ent}>{ent}</option>
            ))}
          </select>

          <select
            className="audit-filter-select"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            aria-label="Əməliyyat filtri"
          >
            <option value="">Bütün Əməliyyatlar</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>{act}</option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1.25rem', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--error-50)', border: '1px solid var(--error-200)', color: 'var(--error-600)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={18} strokeWidth={1.75} />
            {error}
          </span>
          <Button variant="secondary" size="sm" onClick={loadLogs}>
            <RefreshCw size={14} strokeWidth={1.75} />
            Yenidən cəhd et
          </Button>
        </div>
      )}

      <DataTable
        data={logs}
        isLoading={loading}
        searchPlaceholder="İstifadəçi adı, əməliyyat və ya IP üzrə axtarın..."
        searchField={(l: AuditLog) => `${l.userName || ''} ${l.action} ${l.entity} ${l.ipAddress || ''}`}
        emptyMessage="Audit qeydi tapılmadı."
        columns={[
          {
            header: 'Tarix & Saat',
            accessor: (l: AuditLog) => formatAzDateTime(l.createdAt),
          },
          {
            header: 'İstifadəçi & Rol',
            accessor: (l: AuditLog) => {
              const isSuperAdmin = l.userRole === 'SuperAdmin' || l.userRole === 'ADMIN';
              return (
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{l.userName || 'Sistem'}</div>
                  <Badge variant={isSuperAdmin ? 'error' : 'primary'} size="sm">
                    {l.userRole || 'USER'}
                  </Badge>
                </div>
              );
            },
          },
          {
            header: 'Əməliyyat',
            accessor: (l: AuditLog) => (
              <span className="action-badge">{l.action}</span>
            ),
          },
          {
            header: 'Obyekt (Entity)',
            accessor: (l: AuditLog) => (
              <span>{l.entity} {l.entityId ? `#${l.entityId}` : ''}</span>
            ),
          },
          {
            header: 'IP Ünvanı',
            accessor: (l: AuditLog) => (
              <span style={{ fontFamily: 'monospace', fontSize: '0.8125rem' }}>{l.ipAddress || '-'}</span>
            ),
          },
          {
            header: 'Ətraflı Parametrlər',
            accessor: (l: AuditLog) => (
              <span className="details-code" title={l.details ? JSON.stringify(l.details) : '-'}>
                {l.details ? JSON.stringify(l.details) : '-'}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
};
