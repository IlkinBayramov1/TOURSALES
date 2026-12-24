import React, { useState } from 'react';
import { Button } from '@toursales/ui';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, KeyRound, ArrowLeft } from 'lucide-react';
import { useAdminAuth } from '../../../../shared/context/AdminAuthContext';
import { getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import './AdminLoginPage.css';

export const AdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login, verify2FA } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorStep, setTwoFactorStep] = useState(false);
  const [tempToken, setTempToken] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;

    try {
      setLoading(true);
      setError(null);
      const result = await login({ email: email.trim(), password });
      if (result.twoFactorRequired && result.tempToken) {
        setTempToken(result.tempToken);
        setTwoFactorStep(true);
        return;
      }
      navigate('/');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, 'E-poçt və ya şifrə yanlışdır'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!twoFactorCode.trim() || !tempToken) return;

    try {
      setLoading(true);
      setError(null);
      await verify2FA(tempToken, twoFactorCode.trim());
      navigate('/disputes');
    } catch (err: unknown) {
      setError(getApiErrorMessage(err, '2FA kodu yanlışdır'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-login-container">
      <div className="admin-login-card">
        <div className="admin-login-header">
          <div className="admin-login-brand">
            <div className="admin-login-logo-box">
              <ShieldCheck size={24} strokeWidth={1.75} />
            </div>
            <span>TOURSALES</span>
          </div>
          <h1 className="admin-login-title">
            {twoFactorStep ? 'İki Mərhələli Doğrulama (2FA)' : 'Admin & Support Girişi'}
          </h1>
          <p className="admin-login-subtitle">
            {twoFactorStep
              ? 'Google Authenticator tətbiqindəki 6 rəqəmli kodu daxil edin'
              : 'Platforma mərkəzi idarəetmə sisteminə daxil olun'}
          </p>
        </div>

        {error && <div className="admin-login-error">{error}</div>}

        {!twoFactorStep ? (
          <form onSubmit={handleSubmit} className="admin-login-form">
            <div className="admin-login-field">
              <label htmlFor="admin-email">Administrator E-poçtu</label>
              <div className="admin-login-input-wrap">
                <Mail size={16} strokeWidth={1.75} className="admin-login-input-icon" />
                <input
                  id="admin-email"
                  type="email"
                  placeholder="name@toursales.az"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="admin-login-field">
              <label htmlFor="admin-password">Şifrə</label>
              <div className="admin-login-input-wrap">
                <Lock size={16} strokeWidth={1.75} className="admin-login-input-icon" />
                <input
                  id="admin-password"
                  type="password"
                  placeholder="Şifrənizi daxil edin"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              type="submit"
              isLoading={loading}
              className="admin-login-submit"
            >
              Sistemə Daxil Ol
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerify2FA} className="admin-login-form">
            <div className="admin-login-field">
              <label htmlFor="admin-2fa-code">Doğrulama Kodu</label>
              <div className="admin-login-input-wrap">
                <KeyRound size={16} strokeWidth={1.75} className="admin-login-input-icon" />
                <input
                  id="admin-2fa-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="000000"
                  value={twoFactorCode}
                  onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                  autoFocus
                  required
                />
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              type="submit"
              isLoading={loading}
              className="admin-login-submit"
            >
              Kodu Təsdiqlə
            </Button>

            <Button
              variant="ghost"
              size="md"
              type="button"
              onClick={() => {
                setTwoFactorStep(false);
                setTempToken('');
                setTwoFactorCode('');
                setError(null);
              }}
            >
              <ArrowLeft size={16} strokeWidth={1.75} />
              Girişə qayıt
            </Button>
          </form>
        )}
      </div>
    </div>
  );
};
