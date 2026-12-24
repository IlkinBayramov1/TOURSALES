import React, { useState, useEffect, useCallback } from 'react';
import { Button, Spinner } from '@toursales/ui';
import { Clock, Users, MessageSquare, Layers, Plus, Trash2, Save, Check } from 'lucide-react';
import {
  SupportStaffMember,
  SupportSettingConfig,
  SupportCannedResponseItem,
} from '@toursales/types';
import { adminDisputesApi } from '../../api/adminDisputesApi';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import { CUSTOMER_DEPARTMENTS, AGENCY_DEPARTMENTS } from '../../utils/supportCenterConstants';

const ALL_UNIQUE_DEPARTMENTS = Array.from(
  new Map([...CUSTOMER_DEPARTMENTS, ...AGENCY_DEPARTMENTS].map((d) => [d.key, d])).values()
);

export const SupportSettingsView: React.FC = () => {
  const toast = useAdminToast();
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SupportSettingConfig | null>(null);
  const [staff, setStaff] = useState<SupportStaffMember[]>([]);
  const [canned, setCanned] = useState<SupportCannedResponseItem[]>([]);

  // SLA saving
  const [savingSla, setSavingSla] = useState(false);

  // Create Staff state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<'SupportAgent' | 'SupportLead' | 'SuperAdmin'>('SupportAgent');
  const [newDepts, setNewDepts] = useState<string[]>(['ORDER_TOUR', 'CANCELLATION_REFUND']);
  const [newLimit, setNewLimit] = useState('250');
  const [creatingStaff, setCreatingStaff] = useState(false);

  // Edit Staff inline
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editRole, setEditRole] = useState<string>('SupportAgent');
  const [editDepts, setEditDepts] = useState<string[]>([]);
  const [editLimit, setEditLimit] = useState<string>('');
  const [savingStaff, setSavingStaff] = useState(false);

  // Create Canned Response
  const [cannedTitle, setCannedTitle] = useState('');
  const [cannedShortcut, setCannedShortcut] = useState('');
  const [cannedContent, setCannedContent] = useState('');
  const [savingCanned, setSavingCanned] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [s, st, cn] = await Promise.all([
        adminDisputesApi.getSettings(),
        adminDisputesApi.listStaff(false),
        adminDisputesApi.listCannedResponses(),
      ]);
      setSettings(s);
      setStaff(st);
      setCanned(cn);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Ayarlar yüklənmədi.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings || savingSla) return;
    setSavingSla(true);
    try {
      const updated = await adminDisputesApi.updateSettings({
        urgentSlaHours: Number(settings.urgentSlaHours),
        highSlaHours: Number(settings.highSlaHours),
        mediumSlaHours: Number(settings.mediumSlaHours),
        lowSlaHours: Number(settings.lowSlaHours),
        autoWarnDays: Number(settings.autoWarnDays),
        autoCloseDays: Number(settings.autoCloseDays),
        autoUrgentBeforeDepartureHours: Number(settings.autoUrgentBeforeDepartureHours),
        departmentsConfig: settings.departmentsConfig,
      });
      setSettings(updated);
      toast.success('Şöbə və SLA müddət ayarları yadda saxlandı.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Ayarlar saxlanmadı.'));
    } finally {
      setSavingSla(false);
    }
  };

  const toggleDeptCheckbox = (list: string[], setList: (next: string[]) => void, key: string) => {
    if (list.includes(key)) {
      setList(list.filter((k) => k !== key));
    } else {
      setList([...list, key]);
    }
  };

  const toggleDeptActive = (bucket: 'customer' | 'agency', key: string) => {
    if (!settings?.departmentsConfig) return;
    const updatedList = settings.departmentsConfig[bucket].map((d) =>
      d.key === key ? { ...d, active: !d.active } : d
    );
    setSettings({
      ...settings,
      departmentsConfig: {
        ...settings.departmentsConfig,
        [bucket]: updatedList,
      },
    });
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim() || !newPassword.trim() || creatingStaff) return;
    setCreatingStaff(true);
    try {
      await adminDisputesApi.createStaff({
        name: newName.trim(),
        email: newEmail.trim(),
        password: newPassword,
        role: newRole,
        supportDepartments: newRole === 'SupportAgent' ? newDepts : [],
        refundApprovalLimit: newRole === 'SupportLead' && newLimit ? Number(newLimit) : null,
      });
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      toast.success('Yeni Support əməkdaşı yaradıldı.');
      const st = await adminDisputesApi.listStaff(false);
      setStaff(st);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'İşçi yaradılarkən xəta baş verdi.'));
    } finally {
      setCreatingStaff(false);
    }
  };

  const startEditStaff = (member: SupportStaffMember) => {
    setEditingStaffId(member.id);
    setEditRole(member.role);
    setEditDepts(member.supportDepartmentsList || []);
    setEditLimit(member.refundApprovalLimit != null ? String(member.refundApprovalLimit) : '250');
  };

  const handleSaveStaffEdit = async (id: string) => {
    setSavingStaff(true);
    try {
      await adminDisputesApi.updateStaff(id, {
        role: editRole,
        supportDepartments: editRole === 'SupportAgent' ? editDepts : [],
        refundApprovalLimit: editRole === 'SupportLead' && editLimit ? Number(editLimit) : null,
      });
      setEditingStaffId(null);
      toast.success('Əməkdaş səlahiyyətləri yeniləndi.');
      const st = await adminDisputesApi.listStaff(false);
      setStaff(st);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Yenilənmə baş tutmadı.'));
    } finally {
      setSavingStaff(false);
    }
  };

  const handleToggleStaffStatus = async (member: SupportStaffMember) => {
    const nextStatus = member.status === 'Active' ? 'Suspended' : 'Active';
    try {
      await adminDisputesApi.updateStaff(member.id, { status: nextStatus });
      toast.success(`Hesab statusu: ${nextStatus}`);
      const st = await adminDisputesApi.listStaff(false);
      setStaff(st);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Status dəyişdirilə bilmədi.'));
    }
  };

  const handleAddCanned = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cannedTitle.trim() || !cannedContent.trim() || savingCanned) return;
    setSavingCanned(true);
    try {
      await adminDisputesApi.createCannedResponse({
        title: cannedTitle.trim(),
        shortcut: cannedShortcut.trim() || undefined,
        content: cannedContent.trim(),
      });
      setCannedTitle('');
      setCannedShortcut('');
      setCannedContent('');
      const cn = await adminDisputesApi.listCannedResponses();
      setCanned(cn);
      toast.success('Hazır cavab şablonu əlavə edildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Şablon əlavə edilmədi.'));
    } finally {
      setSavingCanned(false);
    }
  };

  const handleDeleteCanned = async (id: string) => {
    try {
      await adminDisputesApi.deleteCannedResponse(id);
      setCanned((prev) => prev.filter((item) => item.id !== id));
      toast.success('Şablon silindi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Şablon silinmədi.'));
    }
  };

  if (loading || !settings) {
    return (
      <div className="disputes-loading-box">
        <Spinner size="lg" />
        <span>Support ayarları yüklənir...</span>
      </div>
    );
  }

  return (
    <div className="support-settings-grid">
      {/* 1. SLA Müddətləri və Şöbələr */}
      <form onSubmit={handleSaveSettings} className="disputes-table-card support-settings-card">
        <div className="support-panel-card-header">
          <Clock size={16} color="#2563eb" />
          <h3>SLA Cavab Müddətləri və Avto-Qaydalar</h3>
        </div>
        <div className="support-sla-inputs-grid">
          <div className="disputes-form-group">
            <label>Təcili (URGENT) — saat</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.urgentSlaHours}
              onChange={(e) => setSettings({ ...settings, urgentSlaHours: Number(e.target.value) })}
            />
          </div>
          <div className="disputes-form-group">
            <label>Yüksək (HIGH) — saat</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.highSlaHours}
              onChange={(e) => setSettings({ ...settings, highSlaHours: Number(e.target.value) })}
            />
          </div>
          <div className="disputes-form-group">
            <label>Orta (MEDIUM) — saat</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.mediumSlaHours}
              onChange={(e) => setSettings({ ...settings, mediumSlaHours: Number(e.target.value) })}
            />
          </div>
          <div className="disputes-form-group">
            <label>Aşağı (LOW) — saat</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.lowSlaHours}
              onChange={(e) => setSettings({ ...settings, lowSlaHours: Number(e.target.value) })}
            />
          </div>
          <div className="disputes-form-group">
            <label>Avto-Xəbərdarlıq (Cavabsız gün)</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.autoWarnDays}
              onChange={(e) => setSettings({ ...settings, autoWarnDays: Number(e.target.value) })}
            />
          </div>
          <div className="disputes-form-group">
            <label>Xəbərdarlıqdan sonra Avto-Bağlanma (gün)</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.autoCloseDays}
              onChange={(e) => setSettings({ ...settings, autoCloseDays: Number(e.target.value) })}
            />
          </div>
          <div className="disputes-form-group">
            <label>Səfərə neçə saat qalmış Avto-"Təcili"</label>
            <input
              type="number"
              min={1}
              className="disputes-form-control"
              value={settings.autoUrgentBeforeDepartureHours}
              onChange={(e) =>
                setSettings({ ...settings, autoUrgentBeforeDepartureHours: Number(e.target.value) })
              }
            />
          </div>
        </div>

        {/* Şöbələr aktivliyi */}
        {settings.departmentsConfig && (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 700, fontSize: '0.84rem', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Layers size={15} color="#475569" />
              <span>Şöbələr (Müştəri və Agentlik)</span>
            </div>
            <div className="support-dept-toggles-wrap">
              <div>
                <div className="support-sublabel">Müştəri şöbələri:</div>
                {settings.departmentsConfig.customer.map((d) => (
                  <label key={`c-${d.key}`} className="support-check-pill">
                    <input
                      type="checkbox"
                      checked={d.active}
                      onChange={() => toggleDeptActive('customer', d.key)}
                    />
                    <span>{d.label}</span>
                  </label>
                ))}
              </div>
              <div>
                <div className="support-sublabel">Agentlik şöbələri:</div>
                {settings.departmentsConfig.agency.map((d) => (
                  <label key={`a-${d.key}`} className="support-check-pill">
                    <input
                      type="checkbox"
                      checked={d.active}
                      onChange={() => toggleDeptActive('agency', d.key)}
                    />
                    <span>{d.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        )}

        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'flex-end' }}>
          <Button type="submit" variant="primary" size="sm" isLoading={savingSla}>
            <Save size={14} /> Ayarları Yadda Saxla
          </Button>
        </div>
      </form>

      {/* 2. Support İşçiləri & Limitlər */}
      <div className="disputes-table-card support-settings-card">
        <div className="support-panel-card-header">
          <Users size={16} color="#2563eb" />
          <h3>Support İşçiləri, Şöbə Təyinatı və Təsdiq Limitləri</h3>
        </div>

        <form onSubmit={handleCreateStaff} className="support-staff-create-box">
          <div className="support-sla-inputs-grid">
            <input
              type="text"
              placeholder="Ad və Soyad *"
              className="disputes-form-control"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <input
              type="email"
              placeholder="E-poçt *"
              className="disputes-form-control"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
            <input
              type="password"
              placeholder="Şifrə (min. 6 simvol) *"
              className="disputes-form-control"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <select
              className="disputes-form-control"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as any)}
            >
              <option value="SupportAgent">Support İşçisi (Öz şöbəsi)</option>
              <option value="SupportLead">Support Rəhbəri (Limitli təsdiq)</option>
              <option value="SuperAdmin">SuperAdmin (Tam səlahiyyət)</option>
            </select>
            {newRole === 'SupportLead' && (
              <input
                type="number"
                min={0}
                placeholder="Geri ödəniş təsdiq limiti (AZN)"
                className="disputes-form-control"
                value={newLimit}
                onChange={(e) => setNewLimit(e.target.value)}
              />
            )}
          </div>

          {newRole === 'SupportAgent' && (
            <div style={{ marginTop: 10 }}>
              <div className="support-sublabel">İşçinin baxdığı şöbələr:</div>
              <div className="support-depts-checks">
                {ALL_UNIQUE_DEPARTMENTS.map((d) => (
                  <label key={d.key} className="support-check-pill">
                    <input
                      type="checkbox"
                      checked={newDepts.includes(d.key)}
                      onChange={() => toggleDeptCheckbox(newDepts, setNewDepts, d.key)}
                    />
                    <span>{d.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div style={{ marginTop: 10 }}>
            <Button type="submit" variant="primary" size="sm" isLoading={creatingStaff}>
              <Plus size={14} /> İşçi Əlavə Et
            </Button>
          </div>
        </form>

        <div className="disputes-table-scroll" style={{ marginTop: 12 }}>
          <table className="disputes-table">
            <thead>
              <tr>
                <th>İşçi</th>
                <th>Rol</th>
                <th>Şöbələr / Limit</th>
                <th>Status</th>
                <th>Əməliyyat</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((m) => (
                <tr key={m.id}>
                  <td>
                    <div className="disputes-cell-main">{m.name || '—'}</div>
                    <div className="disputes-cell-sub">{m.email}</div>
                  </td>
                  <td>
                    {editingStaffId === m.id ? (
                      <select
                        className="disputes-form-control"
                        value={editRole}
                        onChange={(e) => setEditRole(e.target.value)}
                      >
                        <option value="SupportAgent">Support İşçisi</option>
                        <option value="SupportLead">Support Rəhbəri</option>
                        <option value="SuperAdmin">SuperAdmin</option>
                      </select>
                    ) : (
                      <span className="support-role-badge">{m.role}</span>
                    )}
                  </td>
                  <td>
                    {editingStaffId === m.id ? (
                      editRole === 'SupportAgent' ? (
                        <div className="support-depts-checks">
                          {ALL_UNIQUE_DEPARTMENTS.map((d) => (
                            <label key={d.key} className="support-check-pill">
                              <input
                                type="checkbox"
                                checked={editDepts.includes(d.key)}
                                onChange={() => toggleDeptCheckbox(editDepts, setEditDepts, d.key)}
                              />
                              <span>{d.label}</span>
                            </label>
                          ))}
                        </div>
                      ) : editRole === 'SupportLead' ? (
                        <input
                          type="number"
                          className="disputes-form-control"
                          value={editLimit}
                          onChange={(e) => setEditLimit(e.target.value)}
                          placeholder="Limit AZN"
                        />
                      ) : (
                        <span>Limitsiz (SuperAdmin)</span>
                      )
                    ) : m.role === 'SupportAgent' ? (
                      <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                        {m.supportDepartmentsList?.length ? m.supportDepartmentsList.join(', ') : 'Şöbə təyin edilməyib'}
                      </span>
                    ) : m.role === 'SupportLead' ? (
                      <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#1d4ed8' }}>
                        Limit: {m.refundApprovalLimit ?? 0} AZN
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: '#15803d', fontWeight: 700 }}>Limitsiz</span>
                    )}
                  </td>
                  <td>
                    <span className={`support-staff-status ${m.status.toLowerCase()}`}>{m.status}</span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {editingStaffId === m.id ? (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            isLoading={savingStaff}
                            onClick={() => handleSaveStaffEdit(m.id)}
                          >
                            <Check size={13} /> Saxla
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => setEditingStaffId(null)}>
                            Ləğv
                          </Button>
                        </>
                      ) : (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => startEditStaff(m)}>
                            Redaktə
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => handleToggleStaffStatus(m)}>
                            {m.status === 'Active' ? 'Dayandır' : 'Aktivləşdir'}
                          </Button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Hazır Cavablar (Canned Responses) */}
      <div className="disputes-table-card support-settings-card">
        <div className="support-panel-card-header">
          <MessageSquare size={16} color="#2563eb" />
          <h3>Platforma Support Hazır Cavab Şablonları</h3>
        </div>

        <form onSubmit={handleAddCanned} className="support-staff-create-box">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 160px', gap: 10, marginBottom: 8 }}>
            <input
              type="text"
              placeholder="Şablon başlığı (məs. Geri ödəniş təsdiqi) *"
              className="disputes-form-control"
              value={cannedTitle}
              onChange={(e) => setCannedTitle(e.target.value)}
            />
            <input
              type="text"
              placeholder="Qısa kod (/refund)"
              className="disputes-form-control"
              value={cannedShortcut}
              onChange={(e) => setCannedShortcut(e.target.value)}
            />
          </div>
          <textarea
            rows={2}
            placeholder="Hazır cavab mətni *"
            className="disputes-form-control"
            value={cannedContent}
            onChange={(e) => setCannedContent(e.target.value)}
          />
          <div style={{ marginTop: 8 }}>
            <Button type="submit" variant="primary" size="sm" isLoading={savingCanned}>
              <Plus size={14} /> Şablon Əlavə Et
            </Button>
          </div>
        </form>

        <div className="support-canned-list">
          {canned.length === 0 ? (
            <div style={{ padding: 16, color: '#94a3b8', fontSize: '0.85rem' }}>Hələ hazır cavab şablonu əlavə edilməyib.</div>
          ) : (
            canned.map((c) => (
              <div key={c.id} className="support-canned-item">
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                    {c.title} {c.shortcut ? <span style={{ color: '#2563eb' }}>({c.shortcut})</span> : null}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#475569', marginTop: 2 }}>{c.content}</div>
                </div>
                <Button variant="secondary" size="sm" onClick={() => handleDeleteCanned(c.id)}>
                  <Trash2 size={13} color="#dc2626" />
                </Button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
