import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  AlertCircle,
  Loader2,
  Paperclip,
  X,
  FileText,
  Wallet,
  Compass,
  CreditCard,
  Users,
  Settings,
  HelpCircle,
  Clock,
  Link2,
  Lock,
} from 'lucide-react';
import { SupportTicket, TicketSummaryRef, VendorTicketContext } from '@toursales/types';
import { vendorSupportApi } from '../../api/vendorSupportApi';
import { useVendorAuth } from '../../../../shared/context/VendorAuthContext';
import {
  AGENCY_DEPARTMENTS,
  VENDOR_PRIORITIES,
  getVendorDepartmentLabel,
  getVendorTicketStatusInfo,
  isAccountantFinanceDepartment,
} from '../../utils/vendorTicketLabels';
import './VendorTicketsPage.css';

type RelatedObjectType = 'NONE' | 'TOUR' | 'BOOKING' | 'TENDER' | 'PAYOUT';

const getDepartmentIcon = (key: string) => {
  switch (key) {
    case 'FINANCE_PAYOUT':
      return <Wallet size={17} />;
    case 'TOUR_APPROVAL':
      return <Compass size={17} />;
    case 'SUBSCRIPTION_PLAN':
      return <CreditCard size={17} />;
    case 'ORDER_CUSTOMER_ISSUE':
      return <Users size={17} />;
    case 'ACCOUNT_TECHNICAL':
      return <Settings size={17} />;
    default:
      return <HelpCircle size={17} />;
  }
};

export const VendorCreateTicketPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, company, activeAgencyRole } = useVendorAuth();
  const isAccountant = activeAgencyRole === 'ACCOUNTANT';

  const parentTicketIdParam = searchParams.get('parentTicketId') || '';

  const [department, setDepartment] = useState<string>('FINANCE_PAYOUT');
  const [relatedType, setRelatedType] = useState<RelatedObjectType>('NONE');
  const [selectedObjectId, setSelectedObjectId] = useState<string>('');
  const [priority, setPriority] = useState<string>('MEDIUM');
  const [subject, setSubject] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [attachments, setAttachments] = useState<
    Array<{ url: string; name: string; size?: number; type?: string }>
  >([]);

  const [contextData, setContextData] = useState<VendorTicketContext>({
    tours: [],
    bookings: [],
    tenders: [],
    payouts: [],
  });
  const [recentTickets, setRecentTickets] = useState<SupportTicket[]>([]);
  const [parentTicket, setParentTicket] = useState<TicketSummaryRef | SupportTicket | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Accountant yalnız Maliyyə və Çıxarış seçə bilər
  useEffect(() => {
    if (isAccountant) {
      setDepartment('FINANCE_PAYOUT');
      if (relatedType === 'TOUR' || relatedType === 'TENDER') {
        setRelatedType('NONE');
        setSelectedObjectId('');
      }
    }
  }, [isAccountant, relatedType]);

  // Şirkətin öz obyektlərini və son 5 bileti yüklə
  useEffect(() => {
    Promise.allSettled([
      vendorSupportApi.getContext(),
      vendorSupportApi.getTickets(),
    ]).then(([ctxRes, ticketsRes]) => {
      if (ctxRes.status === 'fulfilled' && ctxRes.value) {
        setContextData({
          tours: Array.isArray(ctxRes.value.tours) ? ctxRes.value.tours : [],
          bookings: Array.isArray(ctxRes.value.bookings) ? ctxRes.value.bookings : [],
          tenders: Array.isArray(ctxRes.value.tenders) ? ctxRes.value.tenders : [],
          payouts: Array.isArray(ctxRes.value.payouts) ? ctxRes.value.payouts : [],
        });
      }
      if (ticketsRes.status === 'fulfilled') {
        const list = Array.isArray(ticketsRes.value?.tickets) ? ticketsRes.value.tickets : [];
        const scoped = list.filter((t) => {
          if (t.requesterType && t.requesterType !== 'AGENCY') return false;
          if (isAccountant && !isAccountantFinanceDepartment(t.department || t.category)) return false;
          return true;
        });
        setRecentTickets(scoped.slice(0, 5));
      }
    });
  }, [isAccountant]);

  // Bağlı biletə istinadla yeni bilet açıldıqda məlumatları götür
  useEffect(() => {
    if (!parentTicketIdParam) return;
    vendorSupportApi
      .getTicket(parentTicketIdParam)
      .then((pt) => {
        setParentTicket(pt);
        const deptKey = (pt.department || pt.category || 'FINANCE_PAYOUT').toUpperCase();
        const isDeptAvailable = AGENCY_DEPARTMENTS.some((d) => d.key === deptKey);
        if (isAccountant) {
          if (isAccountantFinanceDepartment(deptKey)) {
            setDepartment('FINANCE_PAYOUT');
          }
        } else if (isDeptAvailable) {
          setDepartment(deptKey);
        } else if (deptKey === 'TENDER_DESK') {
          setDepartment('OTHER');
        }
        if (pt.subject) setSubject(`Davam: ${pt.subject}`);
        if (pt.payoutId) {
          setRelatedType('PAYOUT');
          setSelectedObjectId(pt.payoutId);
        } else if (pt.bookingId) {
          setRelatedType('BOOKING');
          setSelectedObjectId(pt.bookingId);
        } else if (!isAccountant && pt.tourId) {
          setRelatedType('TOUR');
          setSelectedObjectId(pt.tourId);
        } else if (!isAccountant && pt.customTourRequestId) {
          setRelatedType('TENDER');
          setSelectedObjectId(pt.customTourRequestId);
        }
      })
      .catch(() => {});
  }, [parentTicketIdParam, isAccountant]);

  const handleSelectRelatedType = (nextType: RelatedObjectType) => {
    if (isAccountant && (nextType === 'TOUR' || nextType === 'TENDER')) return;
    setRelatedType(nextType);
    setSelectedObjectId('');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    setError(null);
    try {
      const uploaded = await vendorSupportApi.uploadFile(file);
      setAttachments((prev) => [
        ...prev,
        {
          url: uploaded.url,
          name: uploaded.originalName || uploaded.filename || file.name,
          size: uploaded.size,
          type: uploaded.mimetype,
        },
      ]);
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Fayl yüklənə bilmədi.');
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!subject.trim() || !description.trim()) {
      setError('Zəhmət olmasa mövzu və müraciət mətnini daxil edin.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await vendorSupportApi.createTicket({
        requesterType: 'AGENCY',
        department,
        category: department,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        tourId: relatedType === 'TOUR' && selectedObjectId ? selectedObjectId : undefined,
        bookingId: relatedType === 'BOOKING' && selectedObjectId ? selectedObjectId : undefined,
        customTourRequestId: relatedType === 'TENDER' && selectedObjectId ? selectedObjectId : undefined,
        payoutId: relatedType === 'PAYOUT' && selectedObjectId ? selectedObjectId : undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        parentTicketId: parentTicketIdParam || undefined,
      });

      navigate(`/tickets/${created.id}`);
    } catch (err: any) {
      setError(err?.response?.data?.msg || err?.response?.data?.message || 'Bilet yaradılarkən xəta baş verdi.');
      setSubmitting(false);
    }
  };

  const safeTours = Array.isArray(contextData.tours) ? contextData.tours : [];
  const safeBookings = Array.isArray(contextData.bookings) ? contextData.bookings : [];
  const safeTenders = Array.isArray(contextData.tenders) ? contextData.tenders : [];
  const safePayouts = Array.isArray(contextData.payouts) ? contextData.payouts : [];

  const objectTypeOptions: Array<{ key: RelatedObjectType; label: string; accountantHidden?: boolean }> = [
    { key: 'NONE', label: 'Əlaqəsiz (Ümumi)' },
    { key: 'PAYOUT', label: `Çıxarış (${safePayouts.length})` },
    { key: 'BOOKING', label: `Sifariş (${safeBookings.length})` },
    { key: 'TOUR', label: `Tur (${safeTours.length})`, accountantHidden: true },
    ...(safeTenders.length > 0 || relatedType === 'TENDER'
      ? [{ key: 'TENDER' as const, label: `Tender (${safeTenders.length})`, accountantHidden: true }]
      : []),
  ];

  return (
    <div className="vendor-tickets-page">
      <div className="vendor-ticket-details-top-nav">
        <Link to="/tickets" className="vendor-ticket-btn-secondary">
          <ArrowLeft size={16} />
          <span>Biletlərə Qayıt</span>
        </Link>
      </div>

      <div className="vendor-tickets-header">
        <div className="vendor-tickets-title-wrap">
          <h1>Yeni Agentlik Dəstək Bileti</h1>
          <p>Uyğun şöbəni seçin və Platforma Support komandasına müraciət göndərin</p>
        </div>
      </div>

      {parentTicket && (
        <div className="vendor-ticket-parent-banner">
          <Link2 size={16} color="#2563eb" />
          <span>
            <strong>Köhnə bağlı biletə istinadla açılır:</strong> {parentTicket.ticketNumber} — {parentTicket.subject}
          </span>
          <Link to={`/tickets/${parentTicket.id}`} className="vendor-ticket-parent-link">
            Köhnə biletə bax →
          </Link>
        </div>
      )}

      {error && (
        <div className="vendor-ticket-alert-error">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="vendor-create-ticket-grid">
        <form onSubmit={handleSubmit} className="vendor-ticket-form-card">
          {/* 1. Şöbə kartları */}
          <div className="vendor-ticket-field">
            <label>1. Şöbə Seçin *</label>
            <div className="vendor-dept-cards-grid">
              {AGENCY_DEPARTMENTS.map((dept) => {
                const locked = isAccountant && !dept.accountantAllowed;
                const selected = department === dept.key;
                return (
                  <button
                    key={dept.key}
                    type="button"
                    disabled={locked}
                    onClick={() => !locked && setDepartment(dept.key)}
                    className={`vendor-dept-card ${selected ? 'selected' : ''} ${locked ? 'locked' : ''}`}
                  >
                    <div className="vendor-dept-card-icon">{getDepartmentIcon(dept.key)}</div>
                    <div className="vendor-dept-card-body">
                      <div className="vendor-dept-card-title">
                        <span>{dept.label}</span>
                        {locked && <Lock size={12} color="#94a3b8" />}
                      </div>
                      <div className="vendor-dept-card-desc">
                        {locked ? 'Yalnız OWNER / MANAGER üçün' : dept.description}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Avtomatik dolan məlumatlar */}
          <div className="vendor-ticket-auto-user-grid">
            <div className="vendor-ticket-field">
              <label>Əməkdaş (Ad və Soyad)</label>
              <input
                type="text"
                value={user?.name || 'Əməkdaş'}
                readOnly
                className="vendor-ticket-readonly-input"
              />
            </div>
            <div className="vendor-ticket-field">
              <label>E-poçt / Şirkət</label>
              <input
                type="text"
                value={`${user?.email || ''} (${company?.name || 'Agentlik'})`}
                readOnly
                className="vendor-ticket-readonly-input"
              />
            </div>
          </div>

          {/* 3. Əlaqəli obyekt (öz turu, sifarişi, tenderi və ya çıxarışı) */}
          <div className="vendor-ticket-field">
            <label>Əlaqəli Obyekt (Yalnız şirkətinizin öz siyahısından)</label>
            <div className="vendor-object-type-pills">
              {objectTypeOptions
                .filter((opt) => !(isAccountant && opt.accountantHidden))
                .map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`vendor-object-type-pill ${relatedType === opt.key ? 'active' : ''}`}
                    onClick={() => handleSelectRelatedType(opt.key)}
                  >
                    {opt.label}
                  </button>
                ))}
            </div>

            {relatedType === 'PAYOUT' && (
              <select
                value={selectedObjectId}
                onChange={(e) => setSelectedObjectId(e.target.value)}
                style={{ marginTop: 8 }}
              >
                <option value="">-- Çıxarış sorğusu seçin --</option>
                {safePayouts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} — {p.amount} AZN ({p.status}) • {new Date(p.payoutDate).toLocaleDateString('az-AZ')}
                  </option>
                ))}
              </select>
            )}

            {relatedType === 'BOOKING' && (
              <select
                value={selectedObjectId}
                onChange={(e) => setSelectedObjectId(e.target.value)}
                style={{ marginTop: 8 }}
              >
                <option value="">-- Sifariş seçin --</option>
                {safeBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} — {b.tourTitle} ({b.totalAmount} AZN • {b.status})
                  </option>
                ))}
              </select>
            )}

            {relatedType === 'TOUR' && (
              <select
                value={selectedObjectId}
                onChange={(e) => setSelectedObjectId(e.target.value)}
                style={{ marginTop: 8 }}
              >
                <option value="">-- Şirkət turu seçin --</option>
                {safeTours.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.id} — {t.title} ({t.status})
                  </option>
                ))}
              </select>
            )}

            {relatedType === 'TENDER' && (
              <select
                value={selectedObjectId}
                onChange={(e) => setSelectedObjectId(e.target.value)}
                style={{ marginTop: 8 }}
              >
                <option value="">-- İştirak etdiyiniz tenderi seçin --</option>
                {safeTenders.map((td) => (
                  <option key={td.requestId} value={td.requestId}>
                    {td.requestNumber || td.requestId} — {td.title} (Təklif: {td.bidNumber || '—'} / {td.offeredPrice ?? 0} AZN)
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* 4. Prioritet */}
          <div className="vendor-ticket-field">
            <label>Prioritet *</label>
            <div className="vendor-priority-pills">
              {VENDOR_PRIORITIES.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPriority(p.key)}
                  className={`vendor-priority-pill ${p.key.toLowerCase()} ${priority === p.key ? 'active' : ''}`}
                >
                  <strong>{p.label}</strong>
                  <span>{p.hint}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Mövzu */}
          <div className="vendor-ticket-field">
            <label>Mövzu *</label>
            <input
              type="text"
              required
              placeholder="Məs: Çıxarış sorğusunun icra statusu haqqında"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          {/* Mətn */}
          <div className="vendor-ticket-field">
            <label>Müraciətin Təfərrüatları *</label>
            <textarea
              required
              rows={5}
              placeholder="Support komandasına aydın şəkildə vəziyyəti izah edin..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Fayl əlavəsi */}
          <div className="vendor-ticket-field">
            <label>Sənəd / Ekran Görüntüsü (İxtiyari)</label>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
            <div className="vendor-ticket-upload-row">
              <button
                type="button"
                className="vendor-ticket-btn-secondary"
                disabled={uploadingFile}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingFile ? <Loader2 size={15} className="animate-spin" /> : <Paperclip size={15} />}
                <span>{uploadingFile ? 'Yüklənir...' : 'Fayl / Şəkil Seç'}</span>
              </button>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                JPG, PNG, PDF, DOCX, XLSX (maks. 5MB)
              </span>
            </div>

            {attachments.length > 0 && (
              <div className="vendor-ticket-attachments-bar">
                {attachments.map((att, idx) => (
                  <div key={`${att.url}-${idx}`} className="vendor-ticket-attachment-chip">
                    <FileText size={13} />
                    <span>{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Faylı sil"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting || uploadingFile}
            className="vendor-ticket-btn-primary"
            style={{ alignSelf: 'flex-start', padding: '12px 28px' }}
          >
            {submitting ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                <span>Göndərilir...</span>
              </>
            ) : (
              <>
                <Send size={17} />
                <span>Bileti Göndər</span>
              </>
            )}
          </button>
        </form>

        {/* Sağ yan panel: Son 5 bilet */}
        <aside className="vendor-create-ticket-aside">
          <div className="vendor-recent-tickets-card">
            <div className="vendor-recent-tickets-header">
              <h3>Son 5 Bilet</h3>
              <Link to="/tickets">Hamısı</Link>
            </div>

            {recentTickets.length === 0 ? (
              <div className="vendor-recent-tickets-empty">
                <Clock size={24} color="#94a3b8" />
                <p>Hələ açılmış agentlik bileti yoxdur.</p>
              </div>
            ) : (
              <div className="vendor-recent-tickets-list">
                {recentTickets.map((rt) => {
                  const statusMeta = getVendorTicketStatusInfo(rt.status);
                  const isUnread = Boolean(rt.unreadByRequester || rt.hasUnreadReply);
                  return (
                    <Link key={rt.id} to={`/tickets/${rt.id}`} className="vendor-recent-ticket-item">
                      <div className="vendor-recent-ticket-top">
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          {isUnread && <span className="vendor-ticket-unread-dot" />}
                          <strong>{rt.ticketNumber}</strong>
                        </span>
                        <span className={`vendor-ticket-badge-status ${statusMeta.badgeClass}`}>
                          {statusMeta.label}
                        </span>
                      </div>
                      <div className="vendor-recent-ticket-subj">{rt.subject}</div>
                      <div className="vendor-recent-ticket-meta">
                        <span>{getVendorDepartmentLabel(rt.department || rt.category)}</span>
                        <span>{new Date(rt.updatedAt).toLocaleDateString('az-AZ')}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
