'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useSearchParams } from '@/shared/navigation';
import {
  ArrowLeft,
  Send,
  AlertCircle,
  Loader2,
  Info,
  Package,
  RotateCcw,
  CreditCard,
  ShieldAlert,
  Sparkles,
  Wrench,
  HelpCircle,
  Paperclip,
  X,
  FileText,
  Clock,
} from 'lucide-react';
import { AccountLayout } from '@/modules/account/components/AccountLayout/AccountLayout';
import { ticketApi, UploadedAttachment } from '../api/ticketApi';
import {
  CUSTOMER_DEPARTMENTS,
  CUSTOMER_PRIORITIES,
  getTicketCategoryLabel,
  getTicketStatusInfo,
} from '../utils/ticketLabels';
import { accountApi } from '../../account/api/accountApi';
import { SupportTicket, TicketDepartment, Booking } from '@toursales/types';
import { useAuth } from '@/shared/context/AuthContext';
import { useToast } from '../../../shared/context/ToastContext';
import { parseApiError } from '@/shared/api/errorHandler';
import './CustomerTicketsPage.css';

const getDepartmentIcon = (key: string) => {
  switch (key) {
    case 'ORDER_TOUR':
      return <Package size={20} />;
    case 'CANCELLATION_REFUND':
      return <RotateCcw size={20} />;
    case 'PAYMENT_CARD':
      return <CreditCard size={20} />;
    case 'AGENCY_COMPLAINT':
      return <ShieldAlert size={20} />;
    case 'CUSTOM_TOUR_TENDER':
      return <Sparkles size={20} />;
    case 'ACCOUNT_TECHNICAL':
      return <Wrench size={20} />;
    default:
      return <HelpCircle size={20} />;
  }
};

export const CreateTicketPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { success, error: toastError } = useToast();

  const parentTicketIdParam = searchParams.get('parentTicketId') || '';
  const sourceConversationIdParam = searchParams.get('conversationId') || '';
  const companyIdParam = searchParams.get('companyId') || '';
  const tourIdParam = searchParams.get('tourId') || '';
  const initialDeptRaw = searchParams.get('department') || searchParams.get('category') || 'ORDER_TOUR';
  const normalizedInitialDept = CUSTOMER_DEPARTMENTS.some((d) => d.key === initialDeptRaw.toUpperCase())
    ? initialDeptRaw.toUpperCase()
    : 'ORDER_TOUR';

  const [department, setDepartment] = useState<TicketDepartment | string>(normalizedInitialDept);
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [subject, setSubject] = useState(searchParams.get('subject') || '');
  const [description, setDescription] = useState('');
  const [bookingId, setBookingId] = useState(searchParams.get('bookingId') || '');
  const [requestedRefund, setRequestedRefund] = useState<string>('');
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [uploadingFile, setUploadingFile] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [parentTicket, setParentTicket] = useState<SupportTicket | null>(null);
  const [recentTickets, setRecentTickets] = useState<SupportTicket[]>([]);
  const [userBookings, setUserBookings] = useState<Booking[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [tourRes, myTicketsRes] = await Promise.all([
          accountApi.getMyBookings({ limit: 50 }).catch(() => []),
          ticketApi.getMyTickets().catch(() => []),
        ]);
        const bookingList = (tourRes as any)?.data ?? (Array.isArray(tourRes) ? tourRes : []);
        if (Array.isArray(bookingList)) {
          setUserBookings(bookingList);
          const preselectedId = searchParams.get('bookingId') || '';
          if (preselectedId && !subject) {
            const matchedBooking = bookingList.find((b: any) => b.id === preselectedId);
            if (matchedBooking?.tour?.title) {
              setSubject(`${matchedBooking.tour.title} — ${getTicketCategoryLabel(department)}`);
            }
          }
        }
        if (Array.isArray(myTicketsRes)) {
          setRecentTickets(myTicketsRes.slice(0, 5));
        }
      } catch {
        // silent
      }
    };
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (!parentTicketIdParam) {
      setParentTicket(null);
      return;
    }
    ticketApi
      .getTicketDetails(parentTicketIdParam)
      .then((prev) => {
        if (prev) {
          setParentTicket(prev);
          const prevDept = (prev.department || prev.category || '').toUpperCase();
          if (CUSTOMER_DEPARTMENTS.some((d) => d.key === prevDept)) {
            setDepartment(prevDept);
          }
          if (prev.bookingId && !searchParams.get('bookingId')) {
            setBookingId(prev.bookingId);
          }
          if (prev.subject && !searchParams.get('subject')) {
            setSubject(`Davam: ${prev.subject}`);
          }
        }
      })
      .catch(() => {
        // ignore if unavailable
      });
  }, [parentTicketIdParam, searchParams]);

  const handleBookingSelect = (bId: string) => {
    setBookingId(bId);
    if (!bId) return;

    const selectedTour = userBookings.find((b) => b.id === bId);
    if (selectedTour) {
      const startDate = selectedTour.tour?.startDate ? new Date(selectedTour.tour.startDate) : null;
      const totalAmt = Number(selectedTour.paidAmount ?? selectedTour.totalAmount ?? 0);

      if (department === 'CANCELLATION_REFUND' && totalAmt > 0) {
        if (startDate) {
          const hoursLeft = Math.max(0, (startDate.getTime() - Date.now()) / (1000 * 60 * 60));
          if (hoursLeft >= 72) {
            setRequestedRefund(totalAmt.toString());
          } else if (hoursLeft >= 24) {
            setRequestedRefund(Math.round(totalAmt * 0.7).toString());
          } else {
            setRequestedRefund(Math.round(totalAmt * 0.3).toString());
          }
        } else {
          setRequestedRefund(totalAmt.toString());
        }
      }

      if (!subject) {
        setSubject(`${selectedTour.tour?.title || 'Tur'} — ${getTicketCategoryLabel(department)}`);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setUploadingFile(true);
    try {
      for (const f of files) {
        const uploaded = await ticketApi.uploadAttachment(f);
        setAttachments((prev) => [...prev, uploaded]);
      }
    } catch (err: unknown) {
      toastError(parseApiError(err, 'Fayl yüklənərkən xəta baş verdi.'));
    } finally {
      setUploadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      setError('Mövzu və müraciət mətni daxil edilməlidir.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const ticket = await ticketApi.createTicket({
        requesterType: 'CUSTOMER',
        department,
        category: department,
        priority,
        subject: subject.trim(),
        description: description.trim(),
        bookingId: bookingId || undefined,
        companyId: companyIdParam || undefined,
        tourId: tourIdParam || undefined,
        sourceConversationId: sourceConversationIdParam || undefined,
        requestedRefund:
          department === 'CANCELLATION_REFUND' && requestedRefund ? Number(requestedRefund) : undefined,
        attachments:
          attachments.length > 0
            ? attachments.map((a) => ({ url: a.url, name: a.name, size: a.size, type: a.type }))
            : undefined,
        parentTicketId: parentTicket?.id || (parentTicketIdParam || undefined),
      });

      success('Yeni biletiniz Support komandasına göndərildi!');
      navigate(`/account/tickets/${ticket.id}`);
    } catch (err: unknown) {
      const errMsg = parseApiError(err, 'Müraciət göndərilərkən xəta baş verdi.');
      setError(errMsg);
      toastError(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AccountLayout>
      <div className="web-tickets-page">
        <div className="web-ticket-details-top-nav">
          <Link to="/account/tickets" className="web-ticket-btn-secondary">
            <ArrowLeft size={16} />
            <span>Biletlərimə Qayıt</span>
          </Link>
        </div>

        <div className="web-tickets-header" style={{ marginBottom: 20 }}>
          <div className="web-tickets-title-wrap">
            <h1>Yeni Bilet</h1>
            <p>Şöbəni seçin, sifariş və ya fayl əlavə edin — Support komandası tezliklə cavab verəcək</p>
          </div>
        </div>

        {parentTicket && (
          <div className="web-ticket-parent-banner" style={{ marginBottom: 16 }}>
            <Info size={18} />
            <div style={{ flex: 1 }}>
              <strong>Köhnə bağlı bilet əsasında yeni müraciət:</strong>{' '}
              <span>{parentTicket.ticketNumber} — {parentTicket.subject}</span>
            </div>
            <Link to={`/account/tickets/${parentTicket.id}`} className="web-ticket-parent-link">
              Köhnə biletə keçid
            </Link>
          </div>
        )}

        {error && (
          <div className="web-ticket-alert-error" style={{ marginBottom: 16 }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        <div className="web-create-ticket-grid">
          <form onSubmit={handleSubmit} className="web-ticket-form-card">
            {/* 1. Şöbə kartları */}
            <div className="web-ticket-field">
              <label>1. Şöbə Seçin *</label>
              <div className="web-dept-cards-grid">
                {CUSTOMER_DEPARTMENTS.map((dept) => {
                  const selected = department === dept.key;
                  return (
                    <button
                      key={dept.key}
                      type="button"
                      onClick={() => setDepartment(dept.key)}
                      className={`web-dept-card ${selected ? 'selected' : ''}`}
                    >
                      <div className="web-dept-card-icon">{getDepartmentIcon(dept.key)}</div>
                      <div className="web-dept-card-body">
                        <div className="web-dept-card-title">{dept.label}</div>
                        <div className="web-dept-card-desc">{dept.description}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Refund policy callout */}
            {department === 'CANCELLATION_REFUND' && (
              <div className="web-ticket-policy-callout">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, marginBottom: 4 }}>
                  <Info size={16} />
                  <span>Rəsmi Standart Qaytarılma Siyasəti:</span>
                </div>
                <p>• Başlanğıca 72 saat və daha çox qalmış: <strong>100% tam geri qaytarılma</strong>.</p>
                <p>• Başlanğıca 24–72 saat qalmış: <strong>70% qaytarılma</strong> (30% cərimə tutulur).</p>
                <p>• Başlanğıca 24 saatdan az qalmış: <strong>30% qaytarılma</strong>.</p>
              </div>
            )}

            {/* 2. Ad və Email (avtomatik dolur) */}
            <div className="web-ticket-auto-user-grid">
              <div className="web-ticket-field">
                <label>Ad və Soyad</label>
                <input
                  type="text"
                  value={user?.name || 'Müştəri'}
                  readOnly
                  className="web-ticket-readonly-input"
                />
              </div>
              <div className="web-ticket-field">
                <label>E-poçt ünvanı</label>
                <input
                  type="email"
                  value={user?.email || ''}
                  readOnly
                  className="web-ticket-readonly-input"
                />
              </div>
            </div>

            {/* 3. Əlaqəli sifarişi yalnız öz siyahısından seçir */}
            <div className="web-ticket-field">
              <label>Əlaqəli Sifariş (Yalnız öz sifarişlərinizdən seçin)</label>
              <select
                value={bookingId}
                onChange={(e) => handleBookingSelect(e.target.value)}
              >
                <option value="">-- Xüsusi sifarişə aid deyil --</option>
                {userBookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bookingNumber || b.id} — {b.tour?.title || 'Tur sifarişi'} ({b.totalAmount} AZN)
                  </option>
                ))}
              </select>
              {userBookings.length === 0 && (
                <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  Hesabınızda aktiv və ya keçmiş tur sifarişi tapılmadı.
                </span>
              )}
            </div>

            {department === 'CANCELLATION_REFUND' && (
              <div className="web-ticket-field">
                <label>Tələb Olunan Geri Ödəniş Məbləği (AZN)</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="Məs: 110"
                  value={requestedRefund}
                  onChange={(e) => setRequestedRefund(e.target.value)}
                />
              </div>
            )}

            {/* 4. Prioritet (Aşağı, Orta, Yüksək) */}
            <div className="web-ticket-field">
              <label>Prioritet *</label>
              <div className="web-priority-pills">
                {CUSTOMER_PRIORITIES.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => setPriority(p.key)}
                    className={`web-priority-pill ${p.key.toLowerCase()} ${priority === p.key ? 'active' : ''}`}
                  >
                    <strong>{p.label}</strong>
                    <span>{p.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Mövzu */}
            <div className="web-ticket-field">
              <label>Mövzu *</label>
              <input
                type="text"
                required
                placeholder="Məs: Turun ləğvi və ödənişin qaytarılması"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>

            {/* Mesaj */}
            <div className="web-ticket-field">
              <label>Mesaj *</label>
              <textarea
                rows={5}
                required
                placeholder="Problemi, tələbinizi və ya sualınızı ətraflı yazın..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            {/* Fayl əlavə et */}
            <div className="web-ticket-field">
              <label>Fayl / Qəbz Əlavə Et (İxtiyari)</label>
              <input
                type="file"
                ref={fileInputRef}
                multiple
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
              <div className="web-ticket-upload-row">
                <button
                  type="button"
                  className="web-ticket-btn-secondary"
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
                <div className="web-ticket-attachments-bar">
                  {attachments.map((att, idx) => (
                    <div key={`${att.url}-${idx}`} className="web-ticket-attachment-chip">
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
              className="web-ticket-btn-primary"
              style={{ alignSelf: 'flex-start', padding: '14px 32px' }}
            >
              {submitting ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  <span>Göndərilir...</span>
                </>
              ) : (
                <>
                  <Send size={18} />
                  <span>Bileti Göndər</span>
                </>
              )}
            </button>
          </form>

          {/* 5. Sağ Yan Panel: Son 5 bilet */}
          <aside className="web-create-ticket-aside">
            <div className="web-recent-tickets-card">
              <div className="web-recent-tickets-header">
                <h3>Son 5 Biletiniz</h3>
                <Link to="/account/tickets">Hamısı</Link>
              </div>

              {recentTickets.length === 0 ? (
                <div className="web-recent-tickets-empty">
                  <Clock size={24} color="#94a3b8" />
                  <p>Hələ açılmış bilet yoxdur.</p>
                </div>
              ) : (
                <div className="web-recent-tickets-list">
                  {recentTickets.map((rt) => {
                    const statusMeta = getTicketStatusInfo(rt.status, rt.requesterType);
                    const isUnread = Boolean(rt.unreadByRequester || rt.hasUnreadReply);
                    return (
                      <Link key={rt.id} to={`/account/tickets/${rt.id}`} className="web-recent-ticket-item">
                        <div className="web-recent-ticket-top">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            {isUnread && <span className="web-ticket-unread-dot" />}
                            <strong>{rt.ticketNumber}</strong>
                          </span>
                          <span className={`web-ticket-badge-status ${statusMeta.badgeClass}`}>
                            {statusMeta.label}
                          </span>
                        </div>
                        <div className="web-recent-ticket-subj">{rt.subject}</div>
                        <div className="web-recent-ticket-meta">
                          <span>{getTicketCategoryLabel(rt.department || rt.category)}</span>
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
    </AccountLayout>
  );
};
