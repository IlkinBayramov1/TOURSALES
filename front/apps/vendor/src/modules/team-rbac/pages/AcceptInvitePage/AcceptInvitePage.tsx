import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@toursales/ui';
import {
  Building2,
  CheckCircle2,
  AlertCircle,
  Lock,
  User as UserIcon,
  Phone,
  Mail,
  ShieldCheck,
  Eye,
  EyeOff,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { teamApi, InviteVerifyResult } from '../../teamApi';
import '../../../auth/pages/LoginPage/LoginPage.css';
import './AcceptInvitePage.css';

const ROLE_DESCRIPTIONS: Record<string, { label: string; desc: string }> = {
  OWNER: {
    label: 'Şirkət Rəhbəri (OWNER)',
    desc: 'Agentliyin bütün bölmələrinə, maliyyə və komandaya tam nəzarət.',
  },
  MANAGER: {
    label: 'Menecer (MANAGER)',
    desc: 'Turlar, sifarişlər, müştəri çatı və bələdçi/mühasib idarəetməsi.',
  },
  ACCOUNTANT: {
    label: 'Mühasib (ACCOUNTANT)',
    desc: 'Maliyyə balansı, çıxarış sorğuları, e-Qaimə və hesabatlar.',
  },
  GUIDE: {
    label: 'Bələdçi (GUIDE)',
    desc: 'Təhkim olunmuş turlar üzrə sərnişin manifesti və QR bilet minik yoxlaması.',
  },
};

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = (searchParams.get('token') || '').trim();

  const [verifying, setVerifying] = useState(true);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [inviteInfo, setInviteInfo] = useState<InviteVerifyResult | null>(null);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!token) {
      setVerifyError('Dəvət linki etibarsızdır və ya token çatışmır.');
      setVerifying(false);
      return;
    }

    let cancelled = false;
    setVerifying(true);
    setVerifyError(null);

    teamApi
      .verifyInvite(token)
      .then((res) => {
        if (cancelled) return;
        setInviteInfo(res);
        if (res.invitedName) {
          setName(res.invitedName);
        }
      })
      .catch((err: any) => {
        if (cancelled) return;
        setVerifyError(
          err?.response?.data?.msg ||
            err?.response?.data?.message ||
            'Dəvət linki etibarsızdır və ya müddəti bitib.'
        );
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteInfo || submitting) return;

    if (name.trim().length < 2) {
      setSubmitError('Ad və soyad minimum 2 simvol olmalıdır.');
      return;
    }
    if (password.length < 8) {
      setSubmitError('Şifrə ən azı 8 simvoldan ibarət olmalıdır.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Daxil edilən şifrələr uyğun gəlmir.');
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);
      await teamApi.acceptInvite({
        token,
        name: name.trim(),
        phone: phone.trim() || undefined,
        password,
      });
      setCompleted(true);
    } catch (err: any) {
      setSubmitError(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Qeydiyyat tamamlanarkən xəta baş verdi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const roleMeta = ROLE_DESCRIPTIONS[inviteInfo?.role || 'GUIDE'] || ROLE_DESCRIPTIONS.GUIDE;

  return (
    <div className="vendor-auth-container">
      <div className="vendor-auth-card join-invite-card">
        <div className="vendor-auth-header">
          <div className="vendor-auth-brand">
            <span className="vendor-auth-brand-icon">
              <Building2 size={22} strokeWidth={1.75} />
            </span>
            <span>TOURSALES</span>
            <span className="vendor-auth-brand-badge">KOMANDA DƏVƏTİ</span>
          </div>
        </div>

        {verifying ? (
          <div className="join-state-box">
            <Loader2 size={32} className="join-spinner" />
            <h2>Dəvət linki yoxlanılır...</h2>
            <p>Zəhmət olmasa bir neçə saniyə gözləyin.</p>
          </div>
        ) : verifyError || !inviteInfo ? (
          <div className="join-state-box error">
            <div className="join-state-icon error">
              <AlertCircle size={28} />
            </div>
            <h2>Dəvət Linki Etibarsızdır</h2>
            <p>{verifyError || 'Dəvət linki tapılmadı və ya müddəti bitib.'}</p>
            <div className="join-state-actions">
              <Button variant="primary" onClick={() => navigate('/login')}>
                <span>Tərəfdaş Girişinə Keç</span>
                <ArrowRight size={15} />
              </Button>
            </div>
          </div>
        ) : completed ? (
          <div className="join-state-box success">
            <div className="join-state-icon success">
              <CheckCircle2 size={30} />
            </div>
            <h2>Hesabınız Aktivləşdirildi!</h2>
            <p>
              <strong>{inviteInfo.companyName}</strong> komandasına{' '}
              <strong>{roleMeta.label}</strong> olaraq qoşuldunuz. İndi təyin etdiyiniz şifrə ilə portala daxil ola bilərsiniz.
            </p>
            <div className="join-state-actions">
              <Button
                variant="primary"
                onClick={() => navigate(`/login?email=${encodeURIComponent(inviteInfo.email)}`)}
              >
                <span>İndi Giriş Et</span>
                <ArrowRight size={15} />
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="join-agency-summary">
              <div className="join-agency-top">
                <div className="join-agency-avatar">
                  {inviteInfo.companyLogo ? (
                    <img src={inviteInfo.companyLogo} alt={inviteInfo.companyName} />
                  ) : (
                    <Building2 size={20} />
                  )}
                </div>
                <div>
                  <span className="join-invited-by">
                    {inviteInfo.invitedByName || 'Agentlik Rəhbəri'} sizi dəvət etdi
                  </span>
                  <h2>{inviteInfo.companyName}</h2>
                </div>
              </div>

              <div className="join-role-pill-box">
                <div className="join-role-pill-head">
                  <ShieldCheck size={15} />
                  <span>{roleMeta.label}</span>
                </div>
                <p>{roleMeta.desc}</p>
              </div>

              {inviteInfo.note && (
                <div className="join-note-box">
                  <strong>Dəvət qeydi:</strong> {inviteInfo.note}
                </div>
              )}
            </div>

            {submitError && <div className="vendor-auth-error">{submitError}</div>}

            <form onSubmit={handleSubmit} className="vendor-auth-form">
              <div className="vendor-auth-field">
                <label>E-poçt Ünvanı (Təsdiqlənmiş)</label>
                <div className="join-input-wrap">
                  <Mail size={15} className="join-input-icon" />
                  <input
                    type="email"
                    value={inviteInfo.email}
                    readOnly
                    disabled
                    className="join-readonly-input"
                  />
                </div>
              </div>

              <div className="vendor-auth-field">
                <label>Ad və Soyadınız *</label>
                <div className="join-input-wrap">
                  <UserIcon size={15} className="join-input-icon" />
                  <input
                    type="text"
                    placeholder="Məsələn: Rəşad Quliyev"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    minLength={2}
                  />
                </div>
              </div>

              <div className="vendor-auth-field">
                <label>Əlaqə Telefonu</label>
                <div className="join-input-wrap">
                  <Phone size={15} className="join-input-icon" />
                  <input
                    type="tel"
                    placeholder="+994 50 000 00 00"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="vendor-auth-field">
                <label>Giriş Şifrənizi Təyin Edin *</label>
                <div className="join-input-wrap">
                  <Lock size={15} className="join-input-icon" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Minimum 8 simvol"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    className="has-toggle"
                  />
                  <button
                    type="button"
                    className="join-eye-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    tabIndex={-1}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div className="vendor-auth-field">
                <label>Şifrəni Təsdiqləyin *</label>
                <div className="join-input-wrap">
                  <Lock size={15} className="join-input-icon" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Şifrəni yenidən yazın"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                  />
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                isLoading={submitting}
                className="vendor-auth-submit-btn"
              >
                <span>Profili Tamamla və Komandaya Qoşul</span>
              </Button>
            </form>

            <div className="vendor-auth-footer">
              Artıq hesabınız var? <Link to="/login">Giriş Səhifəsi</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
