import React, { useState } from 'react';
import { Button } from '@toursales/ui';
import { Building2, ShieldCheck, ArrowLeft } from 'lucide-react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useVendorAuth } from '../../../../shared/context/VendorAuthContext';
import './LoginPage.css';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, verify2FA } = useVendorAuth();
  const [email, setEmail] = useState(() => searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [twoFactorTempToken, setTwoFactorTempToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const navigateByRole = (loggedUser: any) => {
    const agencyRole = String(loggedUser?.agencyRole || '').toUpperCase();
    if (agencyRole === 'GUIDE') {
      navigate('/guide', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    try {
      setLoading(true);
      setError(null);
      const result = await login({ email, password });
      if (result.twoFactorRequired) {
        setTwoFactorTempToken(result.tempToken);
        setTwoFactorCode('');
        return;
      }
      navigateByRole(result.user);
    } catch (err: any) {
      setError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          err?.message ||
          'E-poçt və ya şifrə yanlışdır'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorTempToken || !twoFactorCode.trim()) return;

    try {
      setLoading(true);
      setError(null);
      const loggedUser = await verify2FA(twoFactorTempToken, twoFactorCode);
      navigateByRole(loggedUser);
    } catch (err: any) {
      setError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          err?.message ||
          '2FA kodu yanlışdır və ya vaxtı bitib'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vendor-auth-container">
      <div className="vendor-auth-card">
        <div className="vendor-auth-header">
          <div className="vendor-auth-brand">
            <span className="vendor-auth-brand-icon">
              <Building2 size={22} strokeWidth={1.75} />
            </span>
            <span>TOURSALES</span>
            <span className="vendor-auth-brand-badge">PARTNER</span>
          </div>
          <h1 className="vendor-auth-title">
            {twoFactorTempToken ? 'İki Mərhələli Doğrulama (2FA)' : 'Tərəfdaş Girişi'}
          </h1>
          <p className="vendor-auth-subtitle">
            {twoFactorTempToken
              ? 'Google Authenticator tətbiqindən 6 rəqəmli təsdiq kodunu daxil edin'
              : 'Turizm agentliyi idarəetmə panelinə daxil olun'}
          </p>
        </div>

        {error && <div className="vendor-auth-error">{error}</div>}

        {twoFactorTempToken ? (
          <form onSubmit={handleVerify2FA} className="vendor-auth-form">
            <div className="vendor-auth-2fa-banner">
              <ShieldCheck size={18} strokeWidth={1.75} />
              <span>Hesabınız 2FA ilə qorunur. Girişi tamamlamaq üçün kodu yazın.</span>
            </div>

            <div className="vendor-auth-field">
              <label htmlFor="vendor-2fa-code">6 Rəqəmli Təsdiq Kodu</label>
              <input
                id="vendor-2fa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                className="vendor-auth-code-input"
                value={twoFactorCode}
                onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>

            <Button
              variant="primary"
              size="lg"
              type="submit"
              isLoading={loading}
              className="vendor-auth-submit-btn"
            >
              Təsdiqlə və Daxil Ol
            </Button>

            <button
              type="button"
              className="vendor-auth-back-link"
              onClick={() => {
                setTwoFactorTempToken(null);
                setTwoFactorCode('');
                setError(null);
              }}
            >
              <ArrowLeft size={15} strokeWidth={1.75} />
              <span>Giriş məlumatlarına qayıt</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="vendor-auth-form">
            <div className="vendor-auth-field">
              <label htmlFor="vendor-login-email">E-poçt Ünvanı</label>
              <input
                id="vendor-login-email"
                type="email"
                placeholder="agent@toursales.az"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="vendor-auth-field">
              <label htmlFor="vendor-login-password">Şifrə</label>
              <input
                id="vendor-login-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              variant="primary"
              size="lg"
              type="submit"
              isLoading={loading}
              className="vendor-auth-submit-btn"
            >
              Daxil Ol
            </Button>
          </form>
        )}

        <div className="vendor-auth-footer">
          Hələ tərəfdaş deyilsiniz?{' '}
          <Link to="/register">Agentlik Qeydiyyatı</Link>
        </div>
      </div>
    </div>
  );
};
