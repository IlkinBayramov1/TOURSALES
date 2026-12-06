import React, { useRef, useState, useEffect } from 'react';
import { AlertTriangle, X, Star, Award, FileText, Compass, Camera } from 'lucide-react';
import { resolveMediaUrl } from '@toursales/ui';
import { Company, CompanyProfileStats } from '@toursales/types';
import './ProfileHeroBanner.css';

interface ProfileHeroBannerProps {
  company: Company;
  stats?: CompanyProfileStats | null;
  onLogoUpload: (file: File) => Promise<void>;
  onCoverUpload: (file: File) => Promise<void>;
  uploadingLogo: boolean;
  uploadingCover: boolean;
}

export const ProfileHeroBanner: React.FC<ProfileHeroBannerProps> = ({
  company,
  stats,
  onLogoUpload,
  onCoverUpload,
  uploadingLogo,
  uploadingCover
}) => {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const [previewLogo, setPreviewLogo] = useState<string | null>(null);
  const [previewCover, setPreviewCover] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    setPreviewLogo(null);
  }, [company.logoUrl]);

  useEffect(() => {
    setPreviewCover(null);
  }, [company.coverUrl]);

  const customCover = previewCover || (company.coverUrl ? resolveMediaUrl(company.coverUrl) : null);
  const defaultLogo =
    previewLogo ||
    resolveMediaUrl(
      company.logoUrl,
      'https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=300&auto=format&fit=crop&q=80'
    );

  const validateFile = (file: File): string | null => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      return 'Yalnız JPG, PNG və WEBP formatında şəkillər dəstəklənir.';
    }
    if (file.size > 5 * 1024 * 1024) {
      return 'Şəkil həcmi çox böyükdür (Maksimum 5 MB yüklənə bilər).';
    }
    return null;
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const error = validateFile(file);
      if (error) {
        setUploadError(error);
        setTimeout(() => setUploadError(null), 5000);
        return;
      }
      const localUrl = URL.createObjectURL(file);
      setPreviewLogo(localUrl);
      try {
        await onLogoUpload(file);
      } catch {
        setPreviewLogo(null);
        setUploadError('Loqo yüklənərkən xəta baş verdi. Yenidən cəhd edin.');
        setTimeout(() => setUploadError(null), 5000);
      } finally {
        URL.revokeObjectURL(localUrl);
      }
    }
  };

  const handleCoverChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      const error = validateFile(file);
      if (error) {
        setUploadError(error);
        setTimeout(() => setUploadError(null), 5000);
        return;
      }
      const localUrl = URL.createObjectURL(file);
      setPreviewCover(localUrl);
      try {
        await onCoverUpload(file);
      } catch {
        setPreviewCover(null);
        setUploadError('Örtük şəkli yüklənərkən xəta baş verdi. Yenidən cəhd edin.');
        setTimeout(() => setUploadError(null), 5000);
      } finally {
        URL.revokeObjectURL(localUrl);
      }
    }
  };

  const memberDate = company.createdAt
    ? new Date(company.createdAt).toLocaleDateString('az-AZ', {
        year: 'numeric',
        month: 'long'
      })
    : 'Sentyabr 2026';

  return (
    <div className="profile-hero-card">
      {/* Upload Error Banner */}
      {uploadError && (
        <div className="banner-upload-error-pill">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={14} strokeWidth={1.75} />
            {uploadError}
          </span>
          <button type="button" onClick={() => setUploadError(null)}><X size={14} strokeWidth={1.75} /></button>
        </div>
      )}

      {/* Cover Image */}
      <div
        className="profile-hero-cover"
        style={
          customCover
            ? { backgroundImage: `url(${customCover})` }
            : { background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' }
        }
      >
        <div className="profile-hero-cover-overlay" />
        <input
          type="file"
          ref={coverInputRef}
          style={{ display: 'none' }}
          accept="image/jpeg,image/png,image/webp"
          onChange={handleCoverChange}
        />
        <button
          type="button"
          className="cover-upload-btn"
          onClick={() => coverInputRef.current?.click()}
          disabled={uploadingCover}
        >
          {uploadingCover ? (
            'Yüklənir...'
          ) : (
            <>
              <Camera size={15} strokeWidth={1.75} />
              <span>Örtüyü Dəyiş</span>
            </>
          )}
        </button>
      </div>

      {/* Main Info Row */}
      <div className="profile-hero-body">
        <div className="profile-avatar-wrapper">
          <img
            src={defaultLogo}
            alt={company.name}
            className={`profile-avatar-img ${uploadingLogo ? 'is-uploading' : ''}`}
          />
          <input
            type="file"
            ref={logoInputRef}
            style={{ display: 'none' }}
            accept="image/jpeg,image/png,image/webp"
            onChange={handleLogoChange}
          />
          <button
            type="button"
            className="avatar-upload-badge"
            title="Loqonu yenilə (JPG, PNG, WEBP max 5MB)"
            onClick={() => logoInputRef.current?.click()}
            disabled={uploadingLogo}
          >
            {uploadingLogo ? (
              <span className="mini-spinner" />
            ) : (
              <Camera size={14} strokeWidth={1.75} />
            )}
          </button>
        </div>

        <div className="profile-title-col">
          <div className="profile-title-header">
            <h1 className="profile-company-name">{company.name}</h1>
            <span className="profile-verified-badge" title="Rəsmi qeydiyyatdan keçmiş lisenziyalı turizm tərəfdaşı">
              Rəsmi Tərəfdaş
            </span>
          </div>
          <div className="profile-company-sub">
            <span>{company.legalName || 'Turizm və Ekskursiya Xidmətləri'}</span>
            <span className="sub-divider">•</span>
            <span>Üzvlük: {memberDate}</span>
          </div>
        </div>
      </div>

      {/* 4 Mini Stat Pills */}
      <div className="profile-stats-grid">
        <div className="profile-stat-pill">
          <div className="stat-pill-top">
            <span className="stat-pill-lbl">Müştəri Reytinqi</span>
            <div className="stat-pill-icon"><Star size={14} strokeWidth={1.75} /></div>
          </div>
          <span className="stat-pill-val">{company.rating ? `${Number(company.rating).toFixed(1)} / 5.0` : '—'}</span>
        </div>

        <div className="profile-stat-pill">
          <div className="stat-pill-top">
            <span className="stat-pill-lbl">Aktiv Abunəlik</span>
            <div className="stat-pill-icon"><Award size={14} strokeWidth={1.75} /></div>
          </div>
          <span className="stat-pill-val">{company.plan?.name || stats?.planName || 'Standart'}</span>
        </div>

        <div className="profile-stat-pill">
          <div className="stat-pill-top">
            <span className="stat-pill-lbl">Rəsmi VÖEN</span>
            <div className="stat-pill-icon"><FileText size={14} strokeWidth={1.75} /></div>
          </div>
          <span className="stat-pill-val">{company.voen || '—'}</span>
        </div>

        <div className="profile-stat-pill">
          <div className="stat-pill-top">
            <span className="stat-pill-lbl">Canlı Satışda</span>
            <div className="stat-pill-icon"><Compass size={14} strokeWidth={1.75} /></div>
          </div>
          <span className="stat-pill-val">{stats?.activeTours ?? 0} Tur</span>
        </div>
      </div>
    </div>
  );
};
