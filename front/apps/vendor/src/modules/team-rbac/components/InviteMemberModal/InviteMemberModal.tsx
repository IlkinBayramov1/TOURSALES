import React, { useEffect, useState } from 'react';
import { Button } from '@toursales/ui';
import { teamApi, CompanyInviteItem } from '../../teamApi';
import {
  AlertCircle,
  ExternalLink,
  Link2,
  Copy,
  Check,
  CheckCircle2,
  Mail,
  Send,
  Info,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import './InviteMemberModal.css';

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  activeMembersCount?: number;
  pendingInvitesCount?: number;
  maxMembers?: number;
  rbacRestricted?: boolean;
  planName?: string;
}

export const InviteMemberModal: React.FC<InviteMemberModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  activeMembersCount = 0,
  pendingInvitesCount = 0,
  maxMembers = -1,
  rbacRestricted = false,
  planName = 'Hazırkı',
}) => {
  const { realAgencyRole } = useVendorAuth();
  const canInviteManager = realAgencyRole === 'OWNER';

  const [email, setEmail] = useState('');
  const [invitedName, setInvitedName] = useState('');
  const [note, setNote] = useState('');
  const [role, setRole] = useState<'GUIDE' | 'ACCOUNTANT' | 'MANAGER'>(
    canInviteManager ? 'MANAGER' : 'GUIDE'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 2 state (generated invite link)
  const [createdInvite, setCreatedInvite] = useState<{
    invite?: CompanyInviteItem;
    inviteUrl: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);

  useEffect(() => {
    if (!canInviteManager && role === 'MANAGER') {
      setRole('GUIDE');
    }
  }, [canInviteManager, role]);

  if (!isOpen) return null;

  const usedSlots = activeMembersCount + pendingInvitesCount;
  const isQuotaFull = maxMembers !== -1 && usedSlots >= maxMembers;
  const isBlocked = rbacRestricted || isQuotaFull;

  const resetAndClose = () => {
    setEmail('');
    setInvitedName('');
    setNote('');
    setRole(canInviteManager ? 'MANAGER' : 'GUIDE');
    setError(null);
    setCreatedInvite(null);
    setCopiedLink(false);
    setCopiedMsg(false);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBlocked) return;

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Zəhmət olmasa əməkdaşın e-poçt ünvanını daxil edin.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await teamApi.inviteMember({
        email: cleanEmail,
        invitedName: invitedName.trim() || undefined,
        note: note.trim() || undefined,
        role,
        mode: 'INVITE_LINK',
      });

      const resolvedUrl =
        res.inviteUrl || '';

      setCreatedInvite({
        invite: res.invite,
        inviteUrl: resolvedUrl,
      });
      onSuccess();
    } catch (err: any) {
      setError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Dəvət linki yaradılarkən xəta baş verdi.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!createdInvite?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(createdInvite.inviteUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback: user can manually select the read-only input
    }
  };

  const handleCopyWhatsappMessage = async () => {
    if (!createdInvite?.inviteUrl) return;
    const roleLabel =
      role === 'MANAGER' ? 'Menecer' : role === 'ACCOUNTANT' ? 'Mühasib' : 'Bələdçi';
    const msgText = `Salam${invitedName.trim() ? ` ${invitedName.trim()}` : ''}! Sizi TOURSALES Tərəfdaş Portalına "${roleLabel}" kimi dəvət etdik. Profilinizi tamamlayıb qoşulmaq üçün bu linkə daxil olun (72 saat etibarlıdır):\n${createdInvite.inviteUrl}`;
    try {
      await navigator.clipboard.writeText(msgText);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleInviteAnother = () => {
    setEmail('');
    setInvitedName('');
    setNote('');
    setError(null);
    setCreatedInvite(null);
    setCopiedLink(false);
    setCopiedMsg(false);
  };

  return (
    <div className="invite-modal-overlay" onClick={resetAndClose}>
      <div className="invite-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="invite-modal-header">
          <div>
            <div className="invite-header-badge-row">
              <span className="invite-badge">Eurotech Link Dəvəti</span>
              <span className="invite-quota-tag">
                Kvota: <strong>{usedSlots}</strong> / {maxMembers === -1 ? 'Limitsiz' : maxMembers}
                {pendingInvitesCount > 0 ? ` (${pendingInvitesCount} gözləyən)` : ''}
              </span>
            </div>
            <h3>{createdInvite ? 'Dəvət Linki Hazırdır' : 'Yeni Əməkdaş Dəvət Et'}</h3>
          </div>
          <button type="button" className="invite-close-btn" onClick={resetAndClose}>
            ×
          </button>
        </div>

        {/* Step 2: Generated Invite Link Screen */}
        {createdInvite ? (
          <div className="invite-success-stage">
            <div className="invite-success-banner">
              <CheckCircle2 size={20} className="shrink-0" />
              <div>
                <strong>{createdInvite.invite?.email || email} ünvanı üçün dəvət yaradıldı</strong>
                <p>
                  Dəvət məktubu e-poçta göndərildi (SMTP aktivdirsə) və aşağıdakı linki birbaşa WhatsApp və ya mesajla paylaşa bilərsiniz.
                </p>
              </div>
            </div>

            <div className="invite-link-box">
              <label>
                <Link2 size={13} />
                <span>Əməkdaş Qoşulma Linki (72 saat etibarlıdır)</span>
              </label>
              <div className="invite-link-input-row">
                <input
                  type="text"
                  readOnly
                  value={createdInvite.inviteUrl}
                  onFocus={(e) => e.target.select()}
                />
                <Button
                  type="button"
                  variant={copiedLink ? 'primary' : 'outline'}
                  size="sm"
                  onClick={handleCopyLink}
                >
                  {copiedLink ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedLink ? 'Kopyalandı' : 'Kopyala'}</span>
                </Button>
              </div>
            </div>

            <div className="invite-share-actions">
              <button
                type="button"
                className="invite-wa-copy-btn"
                onClick={handleCopyWhatsappMessage}
              >
                {copiedMsg ? <Check size={14} /> : <Send size={14} />}
                <span>{copiedMsg ? 'Hazır Mesaj Kopyalandı' : 'Hazır Dəvət Mesajını Kopyala (WhatsApp)'}</span>
              </button>
            </div>

            <div className="invite-actions">
              {!isBlocked && (
                <Button type="button" variant="outline" onClick={handleInviteAnother}>
                  Başqa Dəvət Yarat
                </Button>
              )}
              <Button type="button" variant="primary" onClick={resetAndClose}>
                Hazırdır
              </Button>
            </div>
          </div>
        ) : (
          <>
            {/* RBAC Plan Restricted Warning */}
            {rbacRestricted && (
              <div className="invite-quota-warning-banner">
                <AlertCircle size={18} className="shrink-0" />
                <div>
                  <strong>'{planName}' planı komanda dəvətini dəstəkləmir</strong>
                  <p>Yeni əməkdaş dəvət etmək və RBAC rolları təyin etmək üçün abunəlik planınızı yüksəldin.</p>
                  <Link to="/subscription" className="invite-upgrade-link" onClick={resetAndClose}>
                    Planı Yüksəlt <ExternalLink size={12} />
                  </Link>
                </div>
              </div>
            )}

            {/* Quota Full Warning */}
            {!rbacRestricted && isQuotaFull && (
              <div className="invite-quota-warning-banner">
                <AlertCircle size={18} className="shrink-0" />
                <div>
                  <strong>
                    Komanda limiti dolmuşdur ({usedSlots}/{maxMembers} yer)
                  </strong>
                  <p>
                    Aktiv üzvlər ({activeMembersCount}) və gözləyən dəvətlər ({pendingInvitesCount}) maksimum limitə çatıb. Gözləyən dəvəti ləğv edə və ya planı yüksəldə bilərsiniz.
                  </p>
                  <Link to="/subscription" className="invite-upgrade-link" onClick={resetAndClose}>
                    Planı Yüksəlt <ExternalLink size={12} />
                  </Link>
                </div>
              </div>
            )}

            {!isBlocked && (
              <div className="invite-concept-banner">
                <Info size={16} className="shrink-0" />
                <span>
                  Siz yalnız <strong>e-poçt və rolu</strong> seçirsiniz. Sistem əməkdaşa unikal link yaradır — əməkdaş linkə keçib öz <strong>ad-soyad, telefon və şifrəsini</strong> daxil edərək aktivləşir.
                </span>
              </div>
            )}

            {error && (
              <div className="invite-error-banner">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="invite-form-group">
                <label>Əməkdaşın E-poçt Ünvanı *</label>
                <div className="invite-input-icon-wrap">
                  <Mail size={15} className="invite-input-icon" />
                  <input
                    type="email"
                    placeholder="emekdas@agentlik.az"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    disabled={isBlocked}
                    className="with-icon"
                  />
                </div>
              </div>

              <div className="invite-form-group">
                <label>Sistem Rolu (RBAC Səlahiyyəti) *</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as any)}
                  disabled={isBlocked}
                >
                  {canInviteManager && (
                    <option value="MANAGER">Menecer (MANAGER) — Turlar, sifarişlər & komanda</option>
                  )}
                  <option value="ACCOUNTANT">Mühasib (ACCOUNTANT) — Maliyyə, çıxarış & hesabatlar</option>
                  <option value="GUIDE">Bələdçi (GUIDE) — QR skan & sərnişin manifesti</option>
                </select>
              </div>

              <div className="invite-form-group">
                <label>Ad Qeydi (Könüllü — xatırlatma üçün)</label>
                <input
                  type="text"
                  placeholder="Məsələn: Rəşad Quliyev (əməkdaş özü dəyişə bilər)"
                  value={invitedName}
                  onChange={(e) => setInvitedName(e.target.value)}
                  disabled={isBlocked}
                />
              </div>

              <div className="invite-form-group">
                <label>Daxili Qeyd / Təlimat (Könüllü)</label>
                <input
                  type="text"
                  placeholder="Məsələn: Yay mövsümü Qəbələ turları üzrə"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={isBlocked}
                />
              </div>

              <div className="invite-actions">
                <Button variant="secondary" type="button" onClick={resetAndClose} disabled={loading}>
                  Ləğv et
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  isLoading={loading}
                  disabled={isBlocked}
                >
                  <Link2 size={15} />
                  <span>Dəvət Linki Yarat</span>
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
