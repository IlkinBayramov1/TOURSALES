import React, { useEffect, useState } from 'react';
import { Button, Badge, ConfirmModal } from '@toursales/ui';
import { DataTable } from '@/shared/components';
import { AgencyMember, TeamKpis, teamApi } from '../../teamApi';
import { vendorFinanceApi, CurrentSubscriptionInfo } from '../../../finance/vendorFinanceApi';
import { TeamKpiCards } from '../../components/TeamKpiCards/TeamKpiCards';
import { RolePermissionsMatrix } from '../../components/RolePermissionsMatrix/RolePermissionsMatrix';
import { TeamActivityLogTable } from '../../components/TeamActivityLogTable/TeamActivityLogTable';
import { InviteMemberModal } from '../../components/InviteMemberModal/InviteMemberModal';
import { EditMemberModal } from '../../components/EditMemberModal/EditMemberModal';
import { ResetPasswordModal } from '../../components/ResetPasswordModal/ResetPasswordModal';
import { 
  Users, 
  ShieldCheck, 
  History, 
  UserPlus, 
  Edit2, 
  Trash2, 
  Eye, 
  Sparkles,
  Phone,
  Mail,
  CheckCircle2,
  KeyRound,
  AlertCircle
} from 'lucide-react';
import { useVendorAuth, AgencyRole } from '@/shared/context/VendorAuthContext';
import { useVendorToast } from '@/shared/context/VendorToastContext';
import './TeamPage.css';

export const TeamPage: React.FC = () => {
  const { realAgencyRole, simulationRole, setSimulationRole } = useVendorAuth();
  const toast = useVendorToast();
  const [pendingAction, setPendingAction] = useState<
    | { type: 'remove'; id: string; name: string }
    | { type: 'toggle'; member: AgencyMember }
    | null
  >(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [members, setMembers] = useState<AgencyMember[]>([]);
  const [kpis, setKpis] = useState<TeamKpis>({ total: 0, managers: 0, accountants: 0, guides: 0 });
  const [subInfo, setSubInfo] = useState<CurrentSubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'MEMBERS' | 'MATRIX' | 'AUDIT'>('MEMBERS');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');

  // Modals state
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<AgencyMember | null>(null);
  const [resettingMember, setResettingMember] = useState<AgencyMember | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [teamRes, subRes] = await Promise.allSettled([
        teamApi.getMembers(),
        vendorFinanceApi.getCurrentSubscription(),
      ]);

      if (teamRes.status === 'fulfilled') {
        setMembers(teamRes.value.members || []);
        setKpis(teamRes.value.kpis || { total: 0, managers: 0, accountants: 0, guides: 0 });
      }

      if (subRes.status === 'fulfilled') {
        setSubInfo(subRes.value);
      }
    } catch (err) {
      console.error('Komanda məlumatları yüklənmədi:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRemove = (id: string, name: string) => {
    setPendingAction({ type: 'remove', id, name });
  };

  const handleToggleStatus = (member: AgencyMember) => {
    if (member.role === 'OWNER') return;
    setPendingAction({ type: 'toggle', member });
  };

  const confirmPendingAction = async () => {
    if (!pendingAction) return;
    try {
      setActionLoading(true);
      if (pendingAction.type === 'remove') {
        await teamApi.removeMember(pendingAction.id);
        toast.success('Əməkdaş komandadan silindi.');
      } else {
        await teamApi.toggleStatus(pendingAction.member.id);
        toast.success('Əməkdaşın statusu yeniləndi.');
      }
      setPendingAction(null);
      loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.msg || err?.message || 'Əməliyyat zamanı xəta baş verdi.');
    } finally {
      setActionLoading(false);
    }
  };

  const getRoleBadgeVariant = (role: string) => {
    switch (role?.toUpperCase()) {
      case 'OWNER': return 'primary';
      case 'MANAGER': return 'info';
      case 'ACCOUNTANT': return 'gold';
      case 'GUIDE': return 'success';
      default: return 'neutral';
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role?.toUpperCase()) {
      case 'OWNER': return 'Şirkət Rəhbəri';
      case 'MANAGER': return 'Menecer';
      case 'ACCOUNTANT': return 'Mühasib';
      case 'GUIDE': return 'Bələdçi';
      default: return role;
    }
  };

  const filteredMembers = members.filter((m) => {
    if (roleFilter === 'ALL') return true;
    return m.role === roleFilter;
  });

  return (
    <div className="team-page">
      {/* Header */}
      <div className="team-header">
        <div>
          <div className="team-header-badge">
            <Sparkles size={14} />
            <span>Heyət və İcazələr İdarəetməsi</span>
          </div>
          <h1>Komanda & Giriş İcazələri (RBAC)</h1>
          <p>
            Şirkətinizin əməkdaşlarını, onların rol və səlahiyyətlərini təyin edin, fəaliyyət jurnalını izləyin
          </p>
        </div>

        <div className="team-header-actions">
          {/* Role Simulation Switcher — Strictly OWNER only */}
          {realAgencyRole === 'OWNER' && (
            <div className="team-simulation-box" title="Portalı seçilmiş rolun gözü ilə test edin">
              <Eye size={15} />
              <span>Görünüş:</span>
              <select
                value={simulationRole || 'OWNER'}
                onChange={(e) => setSimulationRole(e.target.value === 'OWNER' ? null : (e.target.value as AgencyRole))}
                className="team-simulation-select"
              >
                <option value="OWNER">Rəhbər (Tam Menyu)</option>
                <option value="MANAGER">Menecer Rejimi</option>
                <option value="ACCOUNTANT">Mühasib Rejimi</option>
                <option value="GUIDE">Bələdçi Rejimi</option>
              </select>
            </div>
          )}

          <Button variant="primary" onClick={() => setIsInviteOpen(true)}>
            <UserPlus size={16} />
            <span>+ Yeni Əməkdaş Əlavə Et</span>
          </Button>
        </div>
      </div>

      {/* 4 Dynamic KPI Cards */}
      <TeamKpiCards kpis={kpis} />

      {/* Navigation Tabs */}
      <div className="team-tabs-container">
        <div className="team-tabs">
          <button
            type="button"
            className={`team-tab-btn ${activeTab === 'MEMBERS' ? 'active' : ''}`}
            onClick={() => setActiveTab('MEMBERS')}
          >
            <Users size={16} />
            <span>Əməkdaşlar Siyahısı ({members.length})</span>
          </button>
          <button
            type="button"
            className={`team-tab-btn ${activeTab === 'MATRIX' ? 'active' : ''}`}
            onClick={() => setActiveTab('MATRIX')}
          >
            <ShieldCheck size={16} />
            <span>Rollar & İcazələr Matrisi</span>
          </button>
          <button
            type="button"
            className={`team-tab-btn ${activeTab === 'AUDIT' ? 'active' : ''}`}
            onClick={() => setActiveTab('AUDIT')}
          >
            <History size={16} />
            <span>Fəaliyyət Jurnalı (Audit Log)</span>
          </button>
        </div>
      </div>

      {/* TAB 1: Members Directory */}
      {activeTab === 'MEMBERS' && (
        <div className="team-tab-content">
          <div className="team-table-card">
            <div className="team-table-header-row">
              <div>
                <h3>Şirkət Əməkdaşları</h3>
                <p>Giriş hüququ olan aktiv işçilər və onların məsuliyyət sahələri</p>
              </div>

              {/* Role Filters */}
              <div className="team-filter-pills">
                <button
                  type="button"
                  className={`team-pill ${roleFilter === 'ALL' ? 'active' : ''}`}
                  onClick={() => setRoleFilter('ALL')}
                >
                  Hamısı ({members.length})
                </button>
                <button
                  type="button"
                  className={`team-pill ${roleFilter === 'MANAGER' ? 'active' : ''}`}
                  onClick={() => setRoleFilter('MANAGER')}
                >
                  Menecerlər ({kpis.managers})
                </button>
                <button
                  type="button"
                  className={`team-pill ${roleFilter === 'ACCOUNTANT' ? 'active' : ''}`}
                  onClick={() => setRoleFilter('ACCOUNTANT')}
                >
                  Mühasiblər ({kpis.accountants})
                </button>
                <button
                  type="button"
                  className={`team-pill ${roleFilter === 'GUIDE' ? 'active' : ''}`}
                  onClick={() => setRoleFilter('GUIDE')}
                >
                  Bələdçilər ({kpis.guides})
                </button>
              </div>
            </div>

            <DataTable<AgencyMember>
              data={filteredMembers}
              isLoading={loading}
              columns={[
                {
                  header: 'Əməkdaş',
                  render: (m: AgencyMember) => {
                    const initials = m.name
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                      .toUpperCase();
                    return (
                      <div className="member-avatar-cell">
                        <div className={`member-avatar ${m.role.toLowerCase()}`}>
                          {initials}
                        </div>
                        <div>
                          <div className="member-name">{m.name}</div>
                          <div className="member-email flex items-center gap-1">
                            <Mail size={12} />
                            <span>{m.email}</span>
                          </div>
                          {m.role === 'GUIDE' && (
                            <div className="guide-tour-badge">
                              <span>{m.assignedToursCount ?? 0} aktiv tura təhkimdir</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  },
                },
                {
                  header: 'Əlaqə Telefonu',
                  render: (m: AgencyMember) => (
                    <div className="member-phone-cell">
                      <Phone size={13} className="text-secondary" />
                      <span>{m.phoneNumber || '—'}</span>
                    </div>
                  ),
                },
                {
                  header: 'Sistem Rolu',
                  render: (m: AgencyMember) => (
                    <Badge variant={getRoleBadgeVariant(m.role)} pill>
                      {getRoleLabel(m.role)}
                    </Badge>
                  ),
                },
                {
                  header: 'Status',
                  render: (m: AgencyMember) => (
                    <button
                      type="button"
                      className={`status-pill-toggle ${m.status === 'Active' ? 'active' : 'suspended'}`}
                      disabled={m.role === 'OWNER'}
                      onClick={() => handleToggleStatus(m)}
                      title={m.role === 'OWNER' ? 'Şirkət rəhbərinin statusu dondurula bilməz' : 'Statusu dəyişmək üçün klikləyin'}
                    >
                      <span className="status-dot" />
                      <span>{m.status === 'Active' ? 'Aktiv' : 'Dondurulub'}</span>
                    </button>
                  ),
                },
                {
                  header: 'Son Giriş',
                  render: (m: AgencyMember) => (
                    <span className="text-secondary text-sm">
                      {m.lastLoginAt
                        ? new Date(m.lastLoginAt).toLocaleDateString('az-AZ', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'Daxil olmayıb'}
                    </span>
                  ),
                },
                {
                  header: 'Əməliyyatlar',
                  render: (m: AgencyMember) => (
                    <div className="member-actions-row">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setEditingMember(m)}
                        title="Redaktə et"
                      >
                        <Edit2 size={13} />
                        <span>Dəyiş</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setResettingMember(m)}
                        title="Giriş şifrəsini sıfırla"
                        className="btn-pass-action"
                      >
                        <KeyRound size={13} />
                        <span>Şifrə</span>
                      </Button>
                      {m.role !== 'OWNER' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          style={{ color: '#ef4444' }}
                          onClick={() => handleRemove(m.id, m.name)}
                          title="Əməkdaşı sil"
                        >
                          <Trash2 size={13} />
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]}
              emptyMessage="Bu filtr üzrə əməkdaş tapılmadı."
            />
          </div>
        </div>
      )}

      {/* TAB 2: Roles Matrix */}
      {activeTab === 'MATRIX' && (
        <div className="team-tab-content">
          <RolePermissionsMatrix />
        </div>
      )}

      {/* TAB 3: Audit Logs */}
      {activeTab === 'AUDIT' && (
        <div className="team-tab-content">
          <TeamActivityLogTable />
        </div>
      )}

      {/* Modals */}
      <InviteMemberModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        onSuccess={loadData}
        currentMembersCount={kpis.total}
        maxMembers={subInfo?.maxMembers ?? -1}
      />

      <EditMemberModal
        isOpen={!!editingMember}
        member={editingMember}
        onClose={() => setEditingMember(null)}
        onSuccess={loadData}
        onOpenResetPassword={(mem) => setResettingMember(mem)}
      />

      <ResetPasswordModal
        isOpen={!!resettingMember}
        member={resettingMember}
        onClose={() => setResettingMember(null)}
        onSuccess={loadData}
      />

      <ConfirmModal
        isOpen={!!pendingAction}
        title={pendingAction?.type === 'remove' ? 'Əməkdaşı Sil' : 'Giriş Hüququnu Dəyiş'}
        message={
          pendingAction?.type === 'remove'
            ? `"${pendingAction.name}" adlı əməkdaşı komandadan silmək istədiyinizə əminsiniz?`
            : pendingAction?.type === 'toggle'
            ? `"${pendingAction.member.name}" adlı əməkdaşın giriş hüququnu ${pendingAction.member.status === 'Active' ? 'dondurmaq' : 'aktivləşdirmək'} istədiyinizə əminsiniz?`
            : ''
        }
        confirmText={pendingAction?.type === 'remove' ? 'Sil' : 'Təsdiq et'}
        cancelText="Ləğv et"
        variant={pendingAction?.type === 'remove' ? 'danger' : 'warning'}
        isLoading={actionLoading}
        onConfirm={confirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};

