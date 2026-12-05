import React, { useState, useEffect } from 'react';
import {
  Laptop,
  Smartphone,
  Globe,
  Check,
  AlertTriangle,
  ShieldCheck,
  Eye,
  Lock,
  Circle,
  LogOut,
  KeyRound
} from 'lucide-react';
import { PasswordChangePayload, CompanySession } from '@toursales/types';
import { Button } from '@toursales/ui';
import { vendorProfileApi } from '../../vendorProfileApi';
import { vendorAxiosClient } from '@/shared/api/vendorAxiosClient';
import { VENDOR_ENDPOINTS } from '@/shared/api/vendorEndpoints';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import './SecurityTab.css';

interface SecurityTabProps {
  onPasswordChange: (payload: PasswordChangePayload) => Promise<void>;
  changing: boolean;
}

export const SecurityTab: React.FC<SecurityTabProps> = ({
  onPasswordChange,
  changing
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [notification, setNotification] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sessions state
  const [sessions, setSessions] = useState<CompanySession[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  const loadSessions = async () => {
    try {
      setLoadingSessions(true);
      const data = await vendorProfileApi.getSessions();
      setSessions(data);
    } catch (err) {
      console.error('Failed to load active sessions:', err);
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleRevokeOtherSessions = async () => {
    try {
      setRevokingSessions(true);
      const res = await vendorProfileApi.revokeOtherSessions();
      setNotification({
        type: 'success',
        text: res.message || 'Digər bütün aktiv sessiyalardan uğurla çıxış edildi!'
      });
      await loadSessions();
      setTimeout(() => setNotification(null), 5000);
    } catch (err: any) {
      console.error('Revoke sessions failed:', err);
      setNotification({
        type: 'error',
        text: 'Sessiyaları ləğv edərkən xəta baş verdi.'
      });
    } finally {
      setRevokingSessions(false);
    }
  };

  // Password strength calculation
  const hasMinLength = newPassword.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const passwordsMatch = newPassword === confirmPassword && newPassword.length > 0;

  const calculateStrength = () => {
    let score = 0;
    if (hasMinLength) score++;
    if (hasLetter) score++;
    if (hasNumber) score++;
    if (newPassword.length >= 12) score++;
    if (/[^a-zA-Z0-9]/.test(newPassword)) score++;
    return score;
  };

  const strength = calculateStrength();
  const strengthLabels = ['Çox Zəif', 'Zəif', 'Orta', 'Yaxşı', 'Çox Güclü'];
  const strengthColors = ['#ef4444', '#f97316', '#eab308', '#3b82f6', '#10b981'];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotification(null);

    if (!hasMinLength) {
      setNotification({ type: 'error', text: 'Yeni şifrə ən azı 8 simvoldan ibarət olmalıdır.' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setNotification({ type: 'error', text: 'Yeni şifrə və təkrarı bir-biri ilə eyni deyil!' });
      return;
    }

    try {
      await onPasswordChange({
        currentPassword,
        newPassword
      });

      setNotification({
        type: 'success',
        text: 'Şifrəniz uğurla yeniləndi! Növbəti daxilolmalarda yeni şifrədən istifadə edin.'
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => setNotification(null), 5000);
    } catch (err: any) {
      const errorMsg =
        err?.response?.data?.msg ||
        err?.response?.data?.message ||
        err?.message ||
        'Cari şifrə yanlışdır və ya xəta baş verdi.';
      setNotification({ type: 'error', text: errorMsg });
    }
  };

  const { user, refreshProfile } = useVendorAuth();
  const [twoFaEnabled, setTwoFaEnabled] = useState<boolean>(Boolean((user as any)?.twoFactorEnabled));
  const [twoFaSetupData, setTwoFaSetupData] = useState<{ qrCodeUrl?: string; secret?: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [twoFaLoading, setTwoFaLoading] = useState(false);

  const handleSetup2FA = async () => {
    try {
      setTwoFaLoading(true);
      const res = await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.SETUP_2FA);
      setTwoFaSetupData(res.data?.data || res.data);
    } catch (err: any) {
      setNotification({ type: 'error', text: err?.response?.data?.msg || '2FA quraşdırması başladılmadı.' });
    } finally {
      setTwoFaLoading(false);
    }
  };

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFaCode.trim()) return;
    try {
      setTwoFaLoading(true);
      await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.ENABLE_2FA, { code: twoFaCode.trim(), token: twoFaCode.trim() });
      setTwoFaEnabled(true);
      setTwoFaSetupData(null);
      setTwoFaCode('');
      await refreshProfile();
      setNotification({ type: 'success', text: '2FA iki mərhələli qoruma aktivləşdirildi!' });
    } catch (err: any) {
      setNotification({ type: 'error', text: err?.response?.data?.msg || '2FA kodu yanlışdır.' });
    } finally {
      setTwoFaLoading(false);
    }
  };

  const handleDisable2FA = async () => {
    try {
      setTwoFaLoading(true);
      await vendorAxiosClient.post(VENDOR_ENDPOINTS.AUTH.DISABLE_2FA);
      setTwoFaEnabled(false);
      await refreshProfile();
      setNotification({ type: 'success', text: '2FA iki mərhələli qoruma söndürüldü.' });
    } catch (err: any) {
      setNotification({ type: 'error', text: err?.response?.data?.msg || '2FA söndürülərkən xəta baş verdi.' });
    } finally {
      setTwoFaLoading(false);
    }
  };

  const getDeviceIcon = (deviceStr: string) => {
    if (deviceStr.includes('PC') || deviceStr.includes('Windows') || deviceStr.includes('MacBook') || deviceStr.includes('Macintosh')) {
      return <Laptop size={18} strokeWidth={1.75} />;
    }
    if (deviceStr.includes('iOS') || deviceStr.includes('iPhone') || deviceStr.includes('Android')) {
      return <Smartphone size={18} strokeWidth={1.75} />;
    }
    return <Globe size={18} strokeWidth={1.75} />;
  };

  return (
    <div className="tab-pane-content">
      {notification && (
        <div className={`tab-notification ${notification.type}`}>
          <div className="notification-icon">
            {notification.type === 'success' ? <Check size={16} strokeWidth={1.75} /> : <AlertTriangle size={16} strokeWidth={1.75} />}
          </div>
          <span>{notification.text}</span>
        </div>
      )}

      {/* Account Security Header Status Card */}
      <div className="security-status-card">
        <div className="security-status-icon"><ShieldCheck size={22} strokeWidth={1.75} /></div>
        <div className="security-status-info">
          <div className="status-header-line">
            <h4>Hesab Təhlükəsizliyi & Giriş Qoruması</h4>
            <span className="status-badge-active">Qorunur (BCrypt 256)</span>
          </div>
          <p>
            Hesabınızın təhlükəsizliyi üçün şifrənizi mütəmadi olaraq yeniləməyiniz və digər platformalarda istifadə olunmayan unikal şifrə təyin etməyiniz tövsiyə olunur.
          </p>
        </div>
      </div>

      {/* SECTION 1: CHANGE PASSWORD FORM */}
      <form onSubmit={handleSubmit} className="profile-edit-form">
        <div className="form-card-section">
          <div className="section-title-wrap">
            <h3 className="section-title">Şifrənin Dəyişdirilməsi</h3>
            <p className="section-desc">Cari şifrənizi təsdiqləyərək yeni güclü şifrə təyin edin</p>
          </div>

          <div className="form-field-group full-width">
            <label htmlFor="currentPassword">
              Cari Şifrə <span className="req-star">*</span>
            </label>
            <div className="password-input-wrap">
              <input
                id="currentPassword"
                type={showCurrent ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder="Cari şifrənizi daxil edin"
              />
              <button
                type="button"
                className="eye-toggle-btn"
                onClick={() => setShowCurrent(!showCurrent)}
                tabIndex={-1}
              >
                {showCurrent ? <Eye size={15} strokeWidth={1.75} /> : <Lock size={15} strokeWidth={1.75} />}
              </button>
            </div>
          </div>

          <div className="form-row-2">
            <div className="form-field-group">
              <label htmlFor="newPassword">
                Yeni Şifrə <span className="req-star">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="newPassword"
                  type={showNew ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                  placeholder="Minimum 8 simvol"
                />
                <button
                  type="button"
                  className="eye-toggle-btn"
                  onClick={() => setShowNew(!showNew)}
                  tabIndex={-1}
                >
                  {showNew ? <Eye size={15} strokeWidth={1.75} /> : <Lock size={15} strokeWidth={1.75} />}
                </button>
              </div>

              {newPassword.length > 0 && (
                <div className="password-strength-box">
                  <div className="strength-bar-track">
                    <div
                      className="strength-bar-fill"
                      style={{
                        width: `${Math.min(100, (strength / 5) * 100)}%`,
                        backgroundColor: strengthColors[Math.min(4, Math.max(0, strength - 1))]
                      }}
                    />
                  </div>
                  <span
                    className="strength-text"
                    style={{ color: strengthColors[Math.min(4, Math.max(0, strength - 1))] }}
                  >
                    Güc: {strengthLabels[Math.min(4, Math.max(0, strength - 1))]}
                  </span>
                </div>
              )}
            </div>

            <div className="form-field-group">
              <label htmlFor="confirmPassword">
                Yeni Şifrənin Təkrarı <span className="req-star">*</span>
              </label>
              <div className="password-input-wrap">
                <input
                  id="confirmPassword"
                  type={showConfirm ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  placeholder="Yeni şifrəni təkrar daxil edin"
                />
                <button
                  type="button"
                  className="eye-toggle-btn"
                  onClick={() => setShowConfirm(!showConfirm)}
                  tabIndex={-1}
                >
                  {showConfirm ? <Eye size={15} strokeWidth={1.75} /> : <Lock size={15} strokeWidth={1.75} />}
                </button>
              </div>
            </div>
          </div>

          {/* Validation Checklist */}
          <div className="security-checklist">
            <div className={`checklist-item ${hasMinLength ? 'valid' : ''}`}>
              <span className="chk-icon">{hasMinLength ? <Check size={13} strokeWidth={2} /> : <Circle size={12} strokeWidth={1.75} />}</span>
              <span>Ən azı 8 simvol</span>
            </div>
            <div className={`checklist-item ${hasLetter ? 'valid' : ''}`}>
              <span className="chk-icon">{hasLetter ? <Check size={13} strokeWidth={2} /> : <Circle size={12} strokeWidth={1.75} />}</span>
              <span>Ən azı bir hərf (a-z, A-Z)</span>
            </div>
            <div className={`checklist-item ${hasNumber ? 'valid' : ''}`}>
              <span className="chk-icon">{hasNumber ? <Check size={13} strokeWidth={2} /> : <Circle size={12} strokeWidth={1.75} />}</span>
              <span>Ən azı bir rəqəm (0-9)</span>
            </div>
            <div className={`checklist-item ${passwordsMatch ? 'valid' : ''}`}>
              <span className="chk-icon">{passwordsMatch ? <Check size={13} strokeWidth={2} /> : <Circle size={12} strokeWidth={1.75} />}</span>
              <span>Şifrələr bir-biri ilə eynidir</span>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="form-actions-bar">
          <Button
            variant="primary"
            type="submit"
            isLoading={changing}
            disabled={!currentPassword || !hasMinLength || !passwordsMatch}
          >
            Şifrəni Yenilə
          </Button>
        </div>
      </form>

      {/* SECTION 2: ACTIVE SESSIONS & DEVICE MANAGEMENT */}
      <div className="form-card-section sessions-card-section">
        <div className="section-title-wrap sessions-header-wrap">
          <div>
            <h3 className="section-title">Aktiv Daxilolma Sessiyaları və Cihazlar</h3>
            <p className="section-desc">Hesabınıza daxil olmuş aktiv brauzerlər və cihazların siyahısı</p>
          </div>
          <button
            type="button"
            className="revoke-others-btn"
            onClick={handleRevokeOtherSessions}
            disabled={revokingSessions || sessions.length <= 1}
            title="Cari brauzer xaricindəki bütün digər sessiyaları sonlandır"
          >
            <LogOut size={14} strokeWidth={1.75} style={{ marginRight: 6 }} />
            {revokingSessions ? 'Sonlandırılır...' : 'Digər Sessiyalardan Çıxış Et'}
          </button>
        </div>

        {loadingSessions ? (
          <div className="sessions-loading">Sessiyalar yoxlanılır...</div>
        ) : (
          <div className="sessions-list">
            {sessions.map((sess) => (
              <div key={sess.id} className={`session-item-row ${sess.isCurrent ? 'is-current' : ''}`}>
                <div className="session-device-icon">{getDeviceIcon(sess.device)}</div>
                <div className="session-info-col">
                  <div className="session-device-title-row">
                    <strong className="session-device-name">{sess.device}</strong>
                    {sess.isCurrent ? (
                      <span className="current-device-badge">Cari Cihaz</span>
                    ) : (
                      <span className="active-device-badge">Aktiv Sessiya</span>
                    )}
                  </div>
                  <div className="session-meta-row">
                    <span className="session-ip">IP: {sess.ipAddress}</span>
                    <span>•</span>
                    <span className="session-time">
                      Giriş: {new Date(sess.createdAt).toLocaleString('az-AZ', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* SECTION 3: TWO-FACTOR AUTH (2FA) */}
      <div className="form-card-section twofa-card-section">
        <div className="twofa-content-row">
          <div className="twofa-icon-col"><KeyRound size={22} strokeWidth={1.75} /></div>
          <div className="twofa-text-col">
            <div className="twofa-title-row">
              <h3 className="section-title">İki Mərhələli Təsdiqləmə (2FA)</h3>
              <span className={`coming-soon-badge ${twoFaEnabled ? 'active' : ''}`}>
                {twoFaEnabled ? 'Aktivdir' : 'Deaktivdir'}
              </span>
            </div>
            <p className="section-desc">
              Hesabınıza giriş zamanı Authenticator tətbiqi vasitəsilə 6 rəqəmli təhlükəsizlik kodu tələb edilir.
            </p>

            {twoFaEnabled ? (
              <div style={{ marginTop: 12 }}>
                <Button variant="danger" size="sm" onClick={handleDisable2FA} isLoading={twoFaLoading}>
                  2FA Qorumasını Söndür
                </Button>
              </div>
            ) : twoFaSetupData ? (
              <form onSubmit={handleEnable2FA} style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {twoFaSetupData.qrCodeUrl && (
                  <img src={twoFaSetupData.qrCodeUrl} alt="2FA QR" style={{ width: 140, height: 140, borderRadius: 8, border: '1px solid #e2e8f0' }} />
                )}
                {twoFaSetupData.secret && (
                  <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                    Gizli açar: <strong style={{ fontFamily: 'monospace' }}>{twoFaSetupData.secret}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="text"
                    placeholder="6 rəqəmli kod"
                    maxLength={6}
                    value={twoFaCode}
                    onChange={(e) => setTwoFaCode(e.target.value)}
                    style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #cbd5e1', width: 160 }}
                  />
                  <Button type="submit" variant="primary" size="sm" isLoading={twoFaLoading}>
                    Təsdiqlə və Aktiv Et
                  </Button>
                </div>
              </form>
            ) : (
              <div style={{ marginTop: 12 }}>
                <Button variant="primary" size="sm" onClick={handleSetup2FA} isLoading={twoFaLoading}>
                  2FA Quraşdırmasını Başlat
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
