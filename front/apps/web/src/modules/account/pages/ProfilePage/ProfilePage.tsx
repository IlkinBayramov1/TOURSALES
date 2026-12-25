'use client';

import React, { useState, useEffect } from 'react';
import { Link } from '@/shared/navigation';
import { User, Lock, Shield, Check, Compass, ShieldCheck, KeyRound } from 'lucide-react';
import { Card, Button, Input, Badge } from '@toursales/ui';
import { useAuth } from '@/shared/hooks/useAuth';
import { useToast } from '@/shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import { AccountLayout } from '../../components/AccountLayout/AccountLayout';
import { accountApi } from '../../api/accountApi';
import './ProfilePage.css';

export const ProfilePage: React.FC = () => {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || (user as any)?.phoneNumber || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || (user as any).phoneNumber || '');
    }
  }, [user]);

  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // 2FA state
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean>(
    Boolean((user as any)?.twoFactorEnabled || (user as any)?.isTwoFactorEnabled)
  );
  const [twoFactorSetupData, setTwoFactorSetupData] = useState<{
    secret: string;
    qrCodeUrl?: string;
    otpauthUrl?: string;
  } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [disablePassword, setDisablePassword] = useState('');
  const [isProcessing2FA, setIsProcessing2FA] = useState(false);

  useEffect(() => {
    if (user) {
      setTwoFactorEnabled(
        Boolean((user as any).twoFactorEnabled || (user as any).isTwoFactorEnabled)
      );
    }
  }, [user]);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsSavingProfile(true);
      await accountApi.updateProfile({ name: name.trim(), phone: phone.trim() });
      addToast({ type: 'success', message: 'Şəxsi məlumatlarınız uğurla yeniləndi!' });
      if (refreshUser) await refreshUser();
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Məlumatları yeniləyərkən xəta baş verdi.'),
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      addToast({ type: 'error', message: 'Yeni şifrələr bir-biri ilə uyğun gəlmir!' });
      return;
    }
    if (newPassword.length < 6) {
      addToast({ type: 'error', message: 'Şifrə minimum 6 simvoldan ibarət olmalıdır.' });
      return;
    }

    try {
      setIsChangingPassword(true);
      await accountApi.changePassword({ oldPassword, newPassword });
      addToast({ type: 'success', message: 'Şifrəniz uğurla dəyişdirildi!' });
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Şifrə dəyişdirilərkən xəta baş verdi.'),
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSetup2FA = async () => {
    try {
      setIsProcessing2FA(true);
      const res = await accountApi.setup2FA();
      const data = res.data || (res as any);
      setTwoFactorSetupData({
        secret: data.secret,
        qrCodeUrl: data.qrCode || data.qrCodeUrl,
        otpauthUrl: data.otpauth || data.otpauthUrl,
      });
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, '2FA quraşdırılması başladılarkən xəta baş verdi.'),
      });
    } finally {
      setIsProcessing2FA(false);
    }
  };

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorCode.trim()) return;
    try {
      setIsProcessing2FA(true);
      await accountApi.enable2FA(twoFactorCode.trim());
      setTwoFactorEnabled(true);
      setTwoFactorSetupData(null);
      setTwoFactorCode('');
      addToast({ type: 'success', message: 'İki faktorlu təsdiqləmə (2FA) aktivləşdirildi.' });
      if (refreshUser) await refreshUser();
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, 'Təsdiq kodu yanlışdır və ya vaxtı bitib.'),
      });
    } finally {
      setIsProcessing2FA(false);
    }
  };

  const handleDisable2FA = async () => {
    if (!disablePassword.trim()) {
      addToast({ type: 'error', message: 'Zəhmət olmasa cari şifrənizi daxil edin.' });
      return;
    }
    try {
      setIsProcessing2FA(true);
      await accountApi.disable2FA(disablePassword);
      setTwoFactorEnabled(false);
      setDisablePassword('');
      addToast({ type: 'success', message: 'İki faktorlu təsdiqləmə (2FA) deaktiv edildi.' });
      if (refreshUser) await refreshUser();
    } catch (err: unknown) {
      addToast({
        type: 'error',
        message: parseApiError(err, '2FA deaktiv edilərkən xəta baş verdi.'),
      });
    } finally {
      setIsProcessing2FA(false);
    }
  };

  const isVerified = (user as any)?.isVerified !== false;

  return (
    <AccountLayout>
      <div className="web-account-page-header">
        <h1>Şəxsi Məlumatlar</h1>
        <p>Profil və təhlükəsizlik parametrlərinizi buradan idarə edin.</p>
      </div>

      {/* Quick Account Command Center Stats */}
      <div className="web-profile-stats-grid">
        <Link to="/account/loyalty" className="web-profile-stat-box loyalty">
          <div className="web-stat-box-icon">
            <Shield size={20} strokeWidth={1.75} className="web-stat-icon-loyalty" />
          </div>
          <div className="web-stat-box-content">
            <span className="web-stat-box-label">Loyallıq Balı</span>
            <strong className="web-stat-box-val">{user?.loyaltyPoints || 0} Xal</strong>
          </div>
        </Link>

        <Link to="/account/bookings" className="web-profile-stat-box bookings">
          <div className="web-stat-box-icon">
            <Check size={20} strokeWidth={1.75} className="web-stat-icon-bookings" />
          </div>
          <div className="web-stat-box-content">
            <span className="web-stat-box-label">Sifarişlərim</span>
            <strong className="web-stat-box-val">Rezervasiyalar</strong>
          </div>
        </Link>

        <Link to="/account/custom-tours" className="web-profile-stat-box custom-tours">
          <div className="web-stat-box-icon">
            <Compass size={20} strokeWidth={1.75} className="web-stat-icon-tours" />
          </div>
          <div className="web-stat-box-content">
            <span className="web-stat-box-label">Fərdi Turlar</span>
            <strong className="web-stat-box-val">B2B Tenderlər</strong>
          </div>
        </Link>
      </div>

      <Card variant="default" className="web-profile-card">
        <div className="web-card-section-title">
          <User size={20} strokeWidth={1.75} />
          <h3>Əsas Məlumatlar</h3>
        </div>

        <form onSubmit={handleUpdateProfile} className="web-profile-form">
          <div className="web-form-grid">
            <Input
              label="Ad və Soyad"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ad Soyad"
              required
            />

            <Input
              label="Əlaqə Nömrəsi"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+994 50 000 00 00"
            />

            <Input
              label="E-poçt Ünvanı"
              value={user?.email || ''}
              disabled
              helperText="E-poçt ünvanı dəyişdirilə bilməz"
            />

            <div className="web-profile-role-box">
              <label className="web-role-label">Hesab Növü</label>
              <div className="web-role-badge-row">
                <Badge variant="primary" pill>
                  {(user?.role as string) === 'CUSTOMER' || (user?.role as string) === 'User'
                    ? 'Müştəri (B2C)'
                    : user?.role || 'Müştəri'}
                </Badge>
                {isVerified && (
                  <span className="web-verified-text">
                    <Shield size={14} strokeWidth={1.75} /> Təsdiqlənmiş İstifadəçi
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="web-form-actions">
            <Button type="submit" variant="primary" isLoading={isSavingProfile}>
              Dəyişiklikləri Yadda Saxla
            </Button>
          </div>
        </form>
      </Card>

      <Card variant="default" className="web-profile-card">
        <div className="web-card-section-title">
          <Lock size={20} strokeWidth={1.75} />
          <h3>Şifrə və Təhlükəsizlik</h3>
        </div>

        <form onSubmit={handleChangePassword} className="web-password-form">
          <div className="web-form-grid">
            <Input
              label="Cari Şifrə"
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              placeholder="••••••••"
              required
            />

            <Input
              label="Yeni Şifrə"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              helperText="Minimum 6 simvol"
              required
            />

            <Input
              label="Yeni Şifrənin Təkrarı"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <div className="web-form-actions">
            <Button type="submit" variant="secondary" isLoading={isChangingPassword}>
              Şifrəni Yenilə
            </Button>
          </div>
        </form>
      </Card>

      <Card variant="default" className="web-profile-card">
        <div className="web-card-section-title">
          <ShieldCheck size={20} strokeWidth={1.75} />
          <h3>2FA Təhlükəsizlik</h3>
        </div>

        <div className="web-2fa-panel">
          <div className="web-2fa-status-row">
            <div>
              <strong>İki Faktorlu Təsdiqləmə (Authenticator App)</strong>
              <p className="web-2fa-desc">
                Hesabınıza əlavə qoruma qatı əlavə etmək üçün Google Authenticator və ya Authy tətbiqindən istifadə edin.
              </p>
            </div>
            <Badge variant={twoFactorEnabled ? 'success' : 'neutral'} pill>
              {twoFactorEnabled ? 'Aktivdir' : 'Deaktivdir'}
            </Badge>
          </div>

          {!twoFactorEnabled && !twoFactorSetupData && (
            <div className="web-form-actions">
              <Button
                type="button"
                variant="primary"
                isLoading={isProcessing2FA}
                onClick={handleSetup2FA}
                leftIcon={<KeyRound size={16} strokeWidth={1.75} />}
              >
                2FA Quraşdırmasını Başlat
              </Button>
            </div>
          )}

          {!twoFactorEnabled && twoFactorSetupData && (
            <form onSubmit={handleEnable2FA} className="web-2fa-setup-box">
              {twoFactorSetupData.qrCodeUrl && (
                <img
                  src={twoFactorSetupData.qrCodeUrl}
                  alt="2FA QR Code"
                  className="web-2fa-qr"
                />
              )}
              <div className="web-2fa-secret-row">
                <span>Gizli açar:</span>
                <code className="web-2fa-secret">{twoFactorSetupData.secret}</code>
              </div>
              <div className="web-2fa-verify-row">
                <Input
                  label="Təsdiq Kodu (6 rəqəmli)"
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value)}
                  placeholder="000000"
                  required
                />
                <div className="web-2fa-btn-group">
                  <Button type="submit" variant="primary" isLoading={isProcessing2FA}>
                    Aktivləşdir
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setTwoFactorSetupData(null);
                      setTwoFactorCode('');
                    }}
                  >
                    Ləğv Et
                  </Button>
                </div>
              </div>
            </form>
          )}

          {twoFactorEnabled && (
            <div className="web-2fa-disable-box">
              <Input
                label="Hesab Şifrəniz"
                type="password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                placeholder="Cari şifrənizi daxil edin"
                required
              />
              <Button
                type="button"
                variant="danger"
                isLoading={isProcessing2FA}
                onClick={handleDisable2FA}
              >
                2FA Deaktiv Et
              </Button>
            </div>
          )}
        </div>
      </Card>
    </AccountLayout>
  );
};
