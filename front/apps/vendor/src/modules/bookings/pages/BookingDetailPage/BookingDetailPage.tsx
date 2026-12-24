import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bus,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  FileText,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Printer,
  QrCode,
  Send,
  ShieldCheck,
  User,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, Modal, Spinner } from '@toursales/ui';
import {
  Booking,
  BookingCancelPreview,
  BookingDocumentItem,
  BookingTransactionItem,
  PassengerInfo,
  resolveVehicleSpec,
  formatVehicleDisplayName,
} from '@toursales/types';
import { useVendorAuth } from '@/shared/context/VendorAuthContext';
import { useVendorToast } from '@/shared/context/VendorToastContext';
import { vendorSocketService } from '@/shared/services/vendorSocketService';
import { tourManageApi } from '@/modules/tour-manage/api/tourManageApi';
import { vendorBookingApi } from '../../api/vendorBookingApi';
import './BookingDetailPage.css';

const FORBIDDEN_PLACEHOLDERS = ['99-XX-000', 'Təyin olunub'];

const sanitizeOperationalValue = (value?: string | null): string => {
  const trimmed = (value || '').trim();
  if (!trimmed || FORBIDDEN_PLACEHOLDERS.includes(trimmed)) {
    return 'Təyin edilməyib';
  }
  return trimmed;
};

const formatDateAz = (value?: string | null, withTime = false): string => {
  if (!value) return 'Təyin edilməyib';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Təyin edilməyib';
  if (withTime) {
    return d.toLocaleString('az-AZ', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return d.toLocaleDateString('az-AZ', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
};

const formatWhatsAppNumber = (phone?: string | null): string => {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `994${digits.slice(1)}`;
  }
  if (digits.length === 9) {
    return `994${digits}`;
  }
  return digits;
};

const getBookingStatusMeta = (
  status?: string
): { label: string; variant: 'success' | 'warning' | 'error' | 'info' | 'neutral' } => {
  switch (status) {
    case 'CONFIRMED':
      return { label: 'Təsdiqlənib', variant: 'success' };
    case 'PENDING':
      return { label: 'Ödəniş Gözləyən', variant: 'warning' };
    case 'PARTIALLY_PAID':
      return { label: 'Qismən Ödənilib', variant: 'warning' };
    case 'CANCELLED':
      return { label: 'Ləğv Edilib', variant: 'error' };
    case 'REFUNDED':
      return { label: 'Geri Qaytarılıb', variant: 'neutral' };
    case 'COMPLETED':
      return { label: 'Tamamlanıb', variant: 'info' };
    case 'CHECKED_IN':
      return { label: 'Minikdən Keçib', variant: 'success' };
    default:
      return { label: status || '—', variant: 'neutral' };
  }
};

const getPaymentStatusInfo = (status?: string) => {
  switch (status) {
    case 'PAID':
    case 'COMPLETED':
      return { label: 'Ödənilib', variant: 'success' as const };
    case 'PARTIALLY_PAID':
      return { label: 'Qismən Ödənilib', variant: 'warning' as const };
    case 'PENDING':
      return { label: 'Ödəniş Gözləyən', variant: 'warning' as const };
    case 'OVERDUE':
      return { label: 'Gecikmiş', variant: 'error' as const };
    case 'FAILED':
      return { label: 'Uğursuz', variant: 'error' as const };
    case 'REFUNDED':
      return { label: 'Geri Qaytarılıb', variant: 'neutral' as const };
    default:
      return { label: status || '—', variant: 'neutral' as const };
  }
};

const getPaymentTypeLabel = (b: Booking): string => {
  if (b.paymentType === 'DEPOSIT') return 'Depozit (30%)';
  if (b.paymentType === 'INSTALLMENT') {
    return `Taksit${b.installmentMonths ? ` (${b.installmentMonths} ay)` : ''}`;
  }
  if (b.paymentType === 'BALANCE') return 'Qalıq Ödənişi';
  return '100% Tam Ödəniş';
};

const getTransactionTypeLabel = (tx: BookingTransactionItem): string => {
  if (tx.description) return tx.description;
  switch (tx.type) {
    case 'DEPOSIT':
      return 'Depozit ödənişi';
    case 'BALANCE':
      return 'Qalıq ödənişi';
    case 'FULL':
      return 'Tam ödəniş';
    case 'INSTALLMENT':
      return 'Taksit ödənişi';
    case 'REFUND':
      return 'Geri ödəniş';
    default:
      return tx.type || 'Ödəniş';
  }
};

const normalizeDocumentItems = (booking: Booking): BookingDocumentItem[] => {
  if (Array.isArray(booking.documentItems) && booking.documentItems.length > 0) {
    return booking.documentItems;
  }
  if (Array.isArray(booking.documents)) {
    return booking.documents.map((doc: any) => {
      if (typeof doc === 'string') {
        const fileId = doc.split(/[\\/]/).pop() || doc;
        return {
          fileId,
          fileName: fileId,
          downloadUrl: `/api/v1/bookings/${booking.id}/documents/${fileId}`,
        };
      }
      return doc;
    });
  }
  if (typeof booking.documents === 'string' && booking.documents.trim()) {
    try {
      const parsed = JSON.parse(booking.documents);
      if (Array.isArray(parsed)) {
        return parsed.map((doc: any) => {
          const raw = typeof doc === 'string' ? doc : doc?.fileName || doc?.fileId || '';
          const fileId = raw.split(/[\\/]/).pop() || raw;
          return {
            fileId,
            fileName: doc?.fileName || fileId,
            downloadUrl: doc?.downloadUrl || `/api/v1/bookings/${booking.id}/documents/${fileId}`,
          };
        });
      }
    } catch {
      // Ignore malformed JSON string
    }
  }
  return [];
};

const extractDocumentFileId = (rawUrl: string): string => {
  const cleanUrl = rawUrl.split('?')[0];
  const segments = cleanUrl.split(/[\\/]/).filter(Boolean);
  return segments[segments.length - 1] || rawUrl;
};

export const BookingDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useVendorToast();
  const { activeAgencyRole } = useVendorAuth();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [seatMatrixMeta, setSeatMatrixMeta] = useState<{
    busCapacity?: number;
    sellableCapacity?: number;
    vendorHoldCount?: number;
    busType?: string;
    transportType?: string;
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Document download state
  const [downloadingFileId, setDownloadingFileId] = useState<string | null>(null);

  // Balance link & WhatsApp reminder state
  const [copiedBalanceLink, setCopiedBalanceLink] = useState<boolean>(false);
  const [sendingReminder, setSendingReminder] = useState<boolean>(false);
  const [reminderSuccess, setReminderSuccess] = useState<boolean>(false);

  // Cancellation modal & server preview state
  const [cancelModalOpen, setCancelModalOpen] = useState<boolean>(false);
  const [cancelPreview, setCancelPreview] = useState<BookingCancelPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelling, setCancelling] = useState<boolean>(false);
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);

  const isGuide = activeAgencyRole === 'GUIDE' || Boolean(booking?.isFinancialMasked);
  const canOpenDirectChat = ['OWNER', 'MANAGER'].includes(activeAgencyRole);
  const canSeeEmergencyAndNotes = ['OWNER', 'MANAGER', 'GUIDE'].includes(activeAgencyRole);
  const canSeePassportsAndDocs = ['OWNER', 'MANAGER'].includes(activeAgencyRole);
  const canSeeFullFinancials =
    ['OWNER', 'MANAGER', 'ACCOUNTANT'].includes(activeAgencyRole) &&
    !booking?.isFinancialMasked;
  const canCancelBooking =
    ['OWNER', 'MANAGER'].includes(activeAgencyRole) &&
    Boolean(booking) &&
    !['CANCELLED', 'REFUNDED'].includes(booking?.status || '');

  const fetchDetail = useCallback(async () => {
    if (!id) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const res = await vendorBookingApi.getBookingById(id);
      setBooking(res.data || null);
    } catch (err: any) {
      console.error('Sifariş detalı yüklənmədi:', err);
      setErrorMsg(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Sifariş tapılmadı və ya bu səhifəyə giriş icazəniz yoxdur.'
      );
      setBooking(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail, activeAgencyRole]);

  useEffect(() => {
    const tourId = booking?.tourId;
    const isForeign = (booking?.tourType || booking?.tour?.type) === 'FOREIGN';
    if (!tourId || isForeign) {
      setSeatMatrixMeta(null);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;

    const loadSeatMeta = async () => {
      try {
        const data = await tourManageApi.getSeatMatrix(tourId);
        if (cancelled) return;
        const matrixItems = data.matrix || data.seats || [];
        const holdCount =
          data.vendorHoldCount ??
          matrixItems.filter((s) => s.status === 'LOCKED' && s.isVendorHold).length;
        const busCap = data.busCapacity || data.totalSeats;
        const sellable =
          data.sellableCapacity ??
          data.maxParticipants ??
          (busCap !== undefined ? Math.max(0, busCap - holdCount) : undefined);

        setSeatMatrixMeta({
          busCapacity: busCap,
          sellableCapacity: sellable,
          vendorHoldCount: holdCount,
          busType: data.busType,
          transportType: data.transportType,
        });
      } catch {
        // Non-blocking fallback to booking payload fields
      }
    };

    loadSeatMeta();
    vendorSocketService.joinTour(tourId);

    const scheduleRefresh = () => {
      if (timerId) window.clearTimeout(timerId);
      timerId = window.setTimeout(() => {
        timerId = null;
        loadSeatMeta();
      }, 160);
    };

    const unsubLocked = vendorSocketService.onSeatsLocked((payload: any) => {
      if (payload?.tourId === tourId) scheduleRefresh();
    });
    const unsubReleased = vendorSocketService.onSeatsReleased((payload: any) => {
      if (payload?.tourId === tourId) scheduleRefresh();
    });

    return () => {
      cancelled = true;
      if (timerId) window.clearTimeout(timerId);
      vendorSocketService.leaveTour(tourId);
      unsubLocked();
      unsubReleased();
    };
  }, [booking?.tourId, booking?.tourType, booking?.tour?.type]);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadDocument = async (fileId: string, fileName?: string) => {
    if (!booking || !canSeePassportsAndDocs) return;
    try {
      setDownloadingFileId(fileId);
      await vendorBookingApi.downloadDocumentBlob(booking.id, fileId, fileName || fileId);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Sənəd endirilərkən xəta baş verdi.'
      );
    } finally {
      setDownloadingFileId(null);
    }
  };

  const handleOpenCancelModal = async () => {
    if (!booking || !canCancelBooking) return;
    setCancelMsg(null);
    setCancelReason('');
    setPreviewError(null);
    setCancelPreview(booking.cancelPreview || null);
    setCancelModalOpen(true);

    try {
      setLoadingPreview(true);
      const res = await vendorBookingApi.getCancelPreview(booking.id);
      if (res.data) {
        setCancelPreview(res.data);
      }
    } catch (err: any) {
      if (!booking.cancelPreview) {
        setPreviewError(
          err?.response?.data?.msg ||
            err?.response?.data?.message ||
            'Ləğvetmə qaytarılma hesabı alına bilmədi.'
        );
      }
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!booking || !cancelPreview?.canCancel) return;
    try {
      setCancelling(true);
      const res = await vendorBookingApi.cancelBooking(booking.id, cancelReason.trim() || undefined);
      const msg =
        (res as any).msg ||
        res.message ||
        'Rezervasiya uğurla ləğv edildi.';
      setCancelMsg(msg);
      toast.success(msg);
      window.setTimeout(() => {
        setCancelModalOpen(false);
        fetchDetail();
      }, 1200);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Ləğv edilərkən xəta baş verdi.'
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleSendBalanceReminder = async () => {
    if (!booking || !canSeeFullFinancials) return;
    try {
      setSendingReminder(true);
      await vendorBookingApi.sendBalanceReminderWhatsApp(booking.id);
      setReminderSuccess(true);
      toast.success('Qalıq ödəniş linki WhatsApp ilə göndərildi.');
      window.setTimeout(() => setReminderSuccess(false), 3500);
    } catch (err: any) {
      toast.error(
        err?.response?.data?.msg ||
          err?.response?.data?.message ||
          'Qalıq bildirişi göndərilə bilmədi.'
      );
    } finally {
      setSendingReminder(false);
    }
  };

  const balanceLink = useMemo(() => {
    if (!booking || !canSeeFullFinancials) return '';
    if (booking.balancePaymentUrl) return booking.balancePaymentUrl;
    if (booking.balanceToken) {
      const webOrigin = import.meta.env.VITE_WEB_URL || window.location.origin;
      return `${webOrigin}/pay/balance/${booking.id}?token=${booking.balanceToken}`;
    }
    return '';
  }, [booking, canSeeFullFinancials]);

  const handleCopyBalanceLink = async () => {
    if (!balanceLink) return;
    try {
      await navigator.clipboard.writeText(balanceLink);
      setCopiedBalanceLink(true);
      toast.success('Qalıq ödəniş linki kopyalandı.');
      window.setTimeout(() => setCopiedBalanceLink(false), 2500);
    } catch {
      toast.error('Link kopyalana bilmədi.');
    }
  };

  const passengers: PassengerInfo[] = useMemo(() => {
    if (!booking) return [];
    if (Array.isArray(booking.passengers) && booking.passengers.length > 0) {
      return booking.passengers;
    }
    const fallbackName =
      `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() || 'Sərnişin';
    return [
      {
        seatNumber: Number(booking.busSeatNumber) || 1,
        fullName: fallbackName,
        phone: booking.contactNumber || '',
        finCode: booking.passengerPassport || '',
        isCheckedIn: Boolean(booking.isCheckedIn),
        checkedInAt: booking.checkedInAt || null,
      },
    ];
  }, [booking]);

  const documentItems = useMemo(
    () => (booking && canSeePassportsAndDocs ? normalizeDocumentItems(booking) : []),
    [booking, canSeePassportsAndDocs]
  );

  const isForeignTourOrHasPassport = useMemo(() => {
    if (!booking) return false;
    return (
      booking.tourType === 'FOREIGN' ||
      booking.tour?.type === 'FOREIGN' ||
      passengers.some((p) => Boolean(p.passportNumber || p.birthDate || p.gender || p.passportUrl))
    );
  }, [booking, passengers]);

  const totalAmount = booking ? Number(booking.totalAmount || booking.totalPrice || 0) : 0;
  const paidAmount = booking ? Number(booking.paidAmount || 0) : 0;
  const remainingAmount = booking
    ? Number(
        booking.remainingAmount !== undefined && booking.remainingAmount !== null
          ? booking.remainingAmount
          : Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100)
      )
    : 0;
  const currency = booking?.currency || 'AZN';
  const transactions: BookingTransactionItem[] = Array.isArray(booking?.transactions)
    ? booking.transactions
    : [];

  const checkedInPassengersCount = passengers.filter((p) => p.isCheckedIn).length;
  const boardingBadge = useMemo(() => {
    if (!booking) return { label: '—', variant: 'neutral' as const };
    if (
      (passengers.length > 0 && checkedInPassengersCount === passengers.length) ||
      booking.isCheckedIn
    ) {
      return { label: 'Minikdən Keçib', variant: 'success' as const };
    }
    if (checkedInPassengersCount > 0) {
      return {
        label: `Qismən Minib (${checkedInPassengersCount}/${passengers.length})`,
        variant: 'warning' as const,
      };
    }
    return { label: 'Minik Gözləyir', variant: 'neutral' as const };
  }, [booking, passengers.length, checkedInPassengersCount]);

  const customerName = booking
    ? `${booking.passengerName || ''} ${booking.passengerSurname || ''}`.trim() ||
      passengers[0]?.fullName ||
      'Müştəri'
    : '';
  const customerPhone = booking?.contactNumber || passengers[0]?.phone || '';
  const whatsappDigits = formatWhatsAppNumber(customerPhone);

  const meetingPoint = sanitizeOperationalValue(
    booking?.meetingPointAddress || booking?.tour?.meetingPointAddress || booking?.tour?.meetingPoint
  );
  const busPlate = sanitizeOperationalValue(
    booking?.busPlateNumber || booking?.tour?.busPlateNumber
  );
  const isForeignBooking = (booking?.tourType || booking?.tour?.type) === 'FOREIGN';
  const rawBusCapacity =
    seatMatrixMeta?.busCapacity ??
    booking?.busCapacity ??
    booking?.tour?.busCapacity;
  const vendorHoldCount =
    seatMatrixMeta?.vendorHoldCount ??
    (booking as any)?.vendorHoldCount ??
    booking?.tour?.vendorHoldCount ??
    (Array.isArray(booking?.tour?.vendorHoldSeats)
      ? booking.tour.vendorHoldSeats.length
      : 0);
  const sellableCapacity =
    seatMatrixMeta?.sellableCapacity ??
    (booking as any)?.sellableCapacity ??
    booking?.tour?.sellableCapacity ??
    booking?.tour?.maxParticipants ??
    (rawBusCapacity !== undefined && rawBusCapacity !== null
      ? Math.max(0, Number(rawBusCapacity) - Number(vendorHoldCount || 0))
      : undefined);
  const rawTransport = String(
    seatMatrixMeta?.transportType ||
      seatMatrixMeta?.busType ||
      booking?.transportType ||
      booking?.tour?.transportType ||
      booking?.tour?.busType ||
      ''
  ).trim();
  const vehicleHint =
    rawTransport && rawTransport.toLowerCase() !== 'bus' ? rawTransport : undefined;
  const resolvedVehicleSpec =
    !isForeignBooking && (rawBusCapacity || vehicleHint)
      ? resolveVehicleSpec(vehicleHint, rawBusCapacity ?? sellableCapacity)
      : null;
  const vehicleDisplayName = resolvedVehicleSpec
    ? formatVehicleDisplayName(
        resolvedVehicleSpec,
        sellableCapacity ?? rawBusCapacity ?? undefined
      )
    : null;
  const driverName = sanitizeOperationalValue(booking?.driverName || booking?.tour?.driverName);
  const driverPhone = (booking?.driverPhone || booking?.tour?.driverPhone || '').trim();
  const guideName = sanitizeOperationalValue(booking?.guideName || booking?.tour?.guide?.name);
  const guidePhone = (booking?.guidePhone || booking?.tour?.guide?.phoneNumber || '').trim();

  const bookingStatusMeta = getBookingStatusMeta(booking?.status);
  const paymentStatusMeta = getPaymentStatusInfo(booking?.paymentStatus);

  return (
    <div className="vendor-booking-detail-page">
      <div className="vendor-page-header">
        <div>
          <h1 className="vendor-page-title">Sifariş Detalı</h1>
          <p className="vendor-page-subtitle">
            {booking ? `Bilet №${booking.bookingNumber} • ${booking.tourTitle || 'Tur'}` : 'Sifariş məlumatları'}
          </p>
        </div>

        {booking && (
          <div className="vendor-badge-group">
            {booking.packageName && (
              <Badge variant="primary" pill>
                Paket: {booking.packageName}
              </Badge>
            )}
            <Badge variant={bookingStatusMeta.variant} pill>
              {bookingStatusMeta.label}
            </Badge>
            <Badge variant={boardingBadge.variant} pill>
              {boardingBadge.label}
            </Badge>
          </div>
        )}
      </div>

      <div className="vendor-detail-top-bar no-print">
        <Link to="/bookings" className="vendor-back-link">
          <ArrowLeft size={16} />
          <span>Sifarişlərə Qayıt</span>
        </Link>

        <div className="vendor-detail-actions">
          {canCancelBooking && (
            <Button variant="danger" size="sm" onClick={handleOpenCancelModal}>
              <XCircle size={15} />
              <span>Rezervasiyanı Ləğv Et</span>
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={handlePrint}>
            <Printer size={15} />
            <span>Çap Et</span>
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="vendor-detail-loading">
          <Spinner size="lg" />
          <p>Sifariş məlumatları yüklənir...</p>
        </div>
      ) : !booking ? (
        <Card variant="default" className="vendor-detail-error-card">
          <AlertTriangle size={36} className="vbd-error-icon" />
          <h3>Sifariş tapılmadı</h3>
          <p>{errorMsg || 'Bu rezervasiya mövcud deyil və ya giriş icazəniz yoxdur.'}</p>
          <Button variant="secondary" size="sm" onClick={() => navigate('/bookings')}>
            Sifarişlərə Qayıt
          </Button>
        </Card>
      ) : (
        <div className="vendor-detail-grid">
          {/* Main Left Column: 4 Structured Cards */}
          <div className="vendor-detail-left-col">
            <div className="vbd-top-cards-row">
              {/* 1. Müştəri */}
              <Card variant="default" className="vendor-detail-card">
                <div className="vbd-card-header">
                  <div className="vbd-card-title-wrap">
                    <span className="vbd-card-index">1</span>
                    <User size={17} />
                    <h2 className="vbd-card-title">Müştəri</h2>
                  </div>
                </div>

                <div className="vbd-info-list">
                  <div className="vbd-info-row">
                    <span className="vbd-label">Ad, Soyad</span>
                    <strong className="vbd-value">{customerName}</strong>
                  </div>

                  <div className="vbd-info-row">
                    <span className="vbd-label">Telefon</span>
                    {customerPhone ? (
                      <a href={`tel:${customerPhone}`} className="vbd-contact-link">
                        <Phone size={14} />
                        <span>{customerPhone} (Zəng et)</span>
                      </a>
                    ) : (
                      <span className="vbd-muted">Təyin edilməyib</span>
                    )}
                  </div>

                  <div className="vbd-info-row">
                    <span className="vbd-label">E-poçt</span>
                    {booking.contactEmail ? (
                      <a href={`mailto:${booking.contactEmail}`} className="vbd-contact-link">
                        <Mail size={14} />
                        <span>{booking.contactEmail}</span>
                      </a>
                    ) : (
                      <span className="vbd-muted">Təyin edilməyib</span>
                    )}
                  </div>
                </div>

                <div className="vbd-customer-actions no-print">
                  {whatsappDigits && (
                    <a
                      href={`https://wa.me/${whatsappDigits}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="vbd-whatsapp-link-btn"
                    >
                      <MessageCircle size={15} />
                      <span>WhatsApp</span>
                    </a>
                  )}

                  {canOpenDirectChat && booking.chatConversationId && (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => navigate(`/chat?conversationId=${booking.chatConversationId}`)}
                    >
                      <MessageSquare size={15} />
                      <span>Çat</span>
                    </Button>
                  )}
                </div>
              </Card>

              {/* 2. Səfər */}
              <Card variant="default" className="vendor-detail-card">
                <div className="vbd-card-header">
                  <div className="vbd-card-title-wrap">
                    <span className="vbd-card-index">2</span>
                    <Bus size={17} />
                    <h2 className="vbd-card-title">Səfər</h2>
                  </div>
                  {(booking.tourType || booking.tour?.type) && (
                    <Badge variant="info" pill>
                      {(booking.tourType || booking.tour?.type) === 'FOREIGN' ? 'Xarici Tur' : 'Daxili Tur'}
                    </Badge>
                  )}
                </div>

                <div className="vbd-trip-title">{booking.tourTitle || booking.tour?.title || 'Tur'}</div>

                <div className="vbd-info-list">
                  <div className="vbd-info-row">
                    <span className="vbd-label">
                      <Calendar size={13} /> Başlama / Bitmə
                    </span>
                    <strong className="vbd-value">
                      {formatDateAz(booking.tourStartDate || booking.tour?.startDate)}
                      {booking.tourEndDate || booking.tour?.endDate
                        ? ` — ${formatDateAz(booking.tourEndDate || booking.tour?.endDate)}`
                        : ''}
                    </strong>
                  </div>

                  <div className="vbd-info-row">
                    <span className="vbd-label">
                      <MapPin size={13} /> Görüş yeri
                    </span>
                    <strong className={`vbd-value ${meetingPoint === 'Təyin edilməyib' ? 'vbd-muted' : ''}`}>
                      {meetingPoint}
                    </strong>
                  </div>

                  <div className="vbd-info-row">
                    <span className="vbd-label">Avtobus</span>
                    <strong
                      className={`vbd-value ${
                        busPlate === 'Təyin edilməyib' && !vehicleDisplayName ? 'vbd-muted' : ''
                      }`}
                    >
                      {busPlate}
                      {vehicleDisplayName
                        ? ` • ${vehicleDisplayName}`
                        : sellableCapacity
                        ? ` • ${sellableCapacity} yer`
                        : ''}
                      {!vehicleDisplayName && rawTransport ? ` (${rawTransport})` : ''}
                      {!isForeignBooking &&
                      rawBusCapacity &&
                      sellableCapacity !== undefined &&
                      sellableCapacity < rawBusCapacity
                        ? ` (${sellableCapacity} satış · ${rawBusCapacity} fiziki)`
                        : ''}
                    </strong>
                  </div>

                  <div className="vbd-info-row">
                    <span className="vbd-label">Sürücü</span>
                    <div className="vbd-person-inline">
                      <strong className={driverName === 'Təyin edilməyib' ? 'vbd-muted' : ''}>
                        {driverName}
                      </strong>
                      {driverPhone && (
                        <a href={`tel:${driverPhone}`} className="vbd-inline-tel">
                          ({driverPhone})
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="vbd-info-row">
                    <span className="vbd-label">Bələdçi</span>
                    <div className="vbd-person-inline">
                      <strong className={guideName === 'Təyin edilməyib' ? 'vbd-muted' : ''}>
                        {guideName}
                      </strong>
                      {guidePhone && (
                        <a href={`tel:${guidePhone}`} className="vbd-inline-tel">
                          ({guidePhone})
                        </a>
                      )}
                    </div>
                  </div>

                  {booking.packageName && (
                    <div className="vbd-info-row">
                      <span className="vbd-label">Seçilmiş Paket</span>
                      <div className="vbd-package-row">
                        <Badge variant="primary" pill>
                          Paket: {booking.packageName}
                        </Badge>
                        {!isGuide &&
                          booking.packageUnitPrice !== null &&
                          booking.packageUnitPrice !== undefined && (
                            <span className="vbd-package-unit-price">
                              ({Number(booking.packageUnitPrice)} {currency} / nəfər)
                            </span>
                          )}
                      </div>
                      {Array.isArray(booking.packageInclusions) &&
                        booking.packageInclusions.length > 0 && (
                          <ul className="vbd-package-inclusions-list">
                            {booking.packageInclusions.map((inc, idx) => (
                              <li key={idx}>{inc}</li>
                            ))}
                          </ul>
                        )}
                    </div>
                  )}
                </div>
              </Card>
            </div>

            {/* 3. Sərnişinlər və Sənədlər */}
            <Card variant="default" className="vendor-detail-card">
              <div className="vbd-card-header">
                <div className="vbd-card-title-wrap">
                  <span className="vbd-card-index">3</span>
                  <Users size={17} />
                  <h2 className="vbd-card-title">
                    Sərnişinlər {canSeePassportsAndDocs ? 'və Sənədlər' : ''} ({passengers.length})
                  </h2>
                </div>
                <span className="vbd-boarding-summary">
                  <UserCheck size={14} />
                  {checkedInPassengersCount} / {passengers.length} minib
                </span>
              </div>

              <div className="vendor-passengers-table-wrap">
                <table className="vendor-passengers-table">
                  <thead>
                    <tr>
                      <th>Yer №</th>
                      <th>Ad, Soyad</th>
                      <th>Telefon</th>
                      <th>FİN Kod</th>
                      <th>Minik Statusu</th>
                      {canSeeEmergencyAndNotes && <th>Təcili Əlaqə & Qeyd</th>}
                      {canSeePassportsAndDocs && isForeignTourOrHasPassport && (
                        <th>Pasport Məlumatları</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {passengers.map((p, idx) => {
                      const finDisplay = p.finCode || p.idNumber || '—';
                      const checkedTime = p.checkedInAt || (p.isCheckedIn ? booking.checkedInAt : null);

                      return (
                        <tr key={`${p.seatNumber}-${idx}`}>
                          <td>
                            <span className="vendor-roster-seat">№{p.seatNumber}</span>
                          </td>
                          <td>
                            <strong>{p.fullName}</strong>
                          </td>
                          <td>
                            {p.phone || booking.contactNumber ? (
                              <a
                                href={`tel:${p.phone || booking.contactNumber}`}
                                className="vbd-table-tel"
                              >
                                {p.phone || booking.contactNumber}
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>
                            <span className="vendor-roster-fin">{finDisplay}</span>
                          </td>
                          <td>
                            <div className="vbd-boarding-cell">
                              <Badge variant={p.isCheckedIn ? 'success' : 'neutral'} pill>
                                {p.isCheckedIn ? 'Minib' : 'Gözləyir'}
                              </Badge>
                              {p.isCheckedIn && checkedTime && (
                                <span className="vbd-boarding-time">
                                  {formatDateAz(checkedTime, true)}
                                </span>
                              )}
                            </div>
                          </td>

                          {canSeeEmergencyAndNotes && (
                            <td>
                              <div className="vbd-extra-notes-cell">
                                <div>
                                  <span className="vbd-mini-label">Təcili: </span>
                                  {p.emergencyPhone ? (
                                    <a href={`tel:${p.emergencyPhone}`} className="vbd-table-tel">
                                      {p.emergencyPhone}
                                    </a>
                                  ) : (
                                    <span className="vbd-muted">—</span>
                                  )}
                                </div>
                                {p.notes && (
                                  <div className="vbd-note-text" title={p.notes}>
                                    <span className="vbd-mini-label">Qeyd: </span>
                                    {p.notes}
                                  </div>
                                )}
                              </div>
                            </td>
                          )}

                          {canSeePassportsAndDocs && isForeignTourOrHasPassport && (
                            <td>
                              <div className="vbd-passport-cell">
                                <div>
                                  <span className="vbd-mini-label">Pasport: </span>
                                  <strong>{p.passportNumber || '—'}</strong>
                                </div>
                                <div className="vbd-passport-sub">
                                  <span>
                                    Doğum: {p.birthDate ? formatDateAz(p.birthDate) : '—'}
                                  </span>
                                  {p.gender && (
                                    <span>
                                      {' • '}
                                      {p.gender === 'MALE'
                                        ? 'Kişi'
                                        : p.gender === 'FEMALE'
                                        ? 'Qadın'
                                        : p.gender}
                                    </span>
                                  )}
                                </div>
                                {p.passportUrl && (
                                  <div className="vbd-passport-file-action">
                                    {p.passportUrl.startsWith('http') &&
                                    !p.passportUrl.includes('/documents/') ? (
                                      <a
                                        href={p.passportUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="vbd-doc-inline-link"
                                      >
                                        <Download size={12} />
                                        <span>Pasporta bax</span>
                                      </a>
                                    ) : (
                                      <button
                                        type="button"
                                        className="vbd-doc-inline-btn"
                                        disabled={
                                          downloadingFileId === extractDocumentFileId(p.passportUrl)
                                        }
                                        onClick={() => {
                                          const fId = extractDocumentFileId(p.passportUrl!);
                                          handleDownloadDocument(fId, fId);
                                        }}
                                      >
                                        <Download size={12} />
                                        <span>Pasportu endir</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canSeePassportsAndDocs && (
                <div className="vbd-documents-section">
                  <h3 className="vendor-detail-sub-title">
                    <FileText size={15} />
                    <span>Yüklənmiş Sənədlər ({documentItems.length})</span>
                  </h3>

                  {documentItems.length === 0 ? (
                    <p className="vbd-muted-note">Bu sifariş üzrə yüklənmiş əlavə sənəd yoxdur.</p>
                  ) : (
                    <div className="vbd-documents-list">
                      {documentItems.map((doc) => (
                        <Button
                          key={doc.fileId}
                          variant="outline"
                          size="sm"
                          isLoading={downloadingFileId === doc.fileId}
                          onClick={() => handleDownloadDocument(doc.fileId, doc.fileName)}
                        >
                          <Download size={14} />
                          <span>{doc.fileName || doc.fileId}</span>
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* 4. Ödəniş və İdarəetmə */}
            <Card variant="default" className="vendor-detail-card">
              <div className="vbd-card-header">
                <div className="vbd-card-title-wrap">
                  <span className="vbd-card-index">4</span>
                  <CreditCard size={17} />
                  <h2 className="vbd-card-title">Ödəniş və İdarəetmə</h2>
                </div>
                {!isGuide && (
                  <Badge variant={paymentStatusMeta.variant} pill>
                    {paymentStatusMeta.label}
                  </Badge>
                )}
              </div>

              {isGuide ? (
                <div
                  className={`vbd-guide-debt-box ${remainingAmount > 0 ? 'has-debt' : 'clear'}`}
                >
                  <div>
                    <span className="vbd-guide-debt-label">Qalıq Borc Statusu</span>
                    <p className="vbd-guide-debt-desc">
                      Bələdçi olaraq yalnız sərnişinin turun başlanğıcında ödəməli olduğu qalıq borcu görürsünüz.
                    </p>
                  </div>
                  <strong className="vbd-guide-debt-value">
                    {remainingAmount > 0 ? `${remainingAmount} ${currency} borc` : 'Borc yoxdur'}
                  </strong>
                </div>
              ) : (
                <>
                  <div className="vendor-detail-info-grid">
                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Ümumi Məbləğ</span>
                      <strong className="vbd-amount-lg">
                        {totalAmount} {currency}
                      </strong>
                    </div>

                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Ödənilmiş Məbləğ</span>
                      <strong className="vbd-amount-lg text-success">
                        {paidAmount} {currency}
                      </strong>
                    </div>

                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Qalıq Borc</span>
                      <strong
                        className={`vbd-amount-lg ${
                          remainingAmount > 0 ? 'text-warning' : 'text-success'
                        }`}
                      >
                        {remainingAmount} {currency}
                      </strong>
                    </div>

                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Ödəniş Növü</span>
                      <strong>{getPaymentTypeLabel(booking)}</strong>
                    </div>

                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Ödəniş Metodu</span>
                      <strong>{booking.paymentMethod || 'Onlayn Kart'}</strong>
                    </div>

                    <div className="vendor-info-box">
                      <span className="vendor-info-label">Son Ödəniş Tarixi</span>
                      <strong>
                        {booking.depositDueDate ? formatDateAz(booking.depositDueDate) : '—'}
                      </strong>
                    </div>
                  </div>

                  {remainingAmount > 0 && !['CANCELLED', 'REFUNDED'].includes(booking.status) && (
                    <div className="vendor-detail-balance-reminder no-print">
                      <div className="vendor-detail-balance-text">
                        <AlertTriangle size={16} />
                        <span>
                          Müştərinin <strong>{remainingAmount} {currency}</strong> qalıq borcu var.
                        </span>
                      </div>

                      <div className="vbd-balance-actions">
                        {balanceLink && (
                          <Button variant="secondary" size="sm" onClick={handleCopyBalanceLink}>
                            {copiedBalanceLink ? <Check size={14} /> : <Copy size={14} />}
                            <span>{copiedBalanceLink ? 'Kopyalandı' : 'Qalıq Linkini Kopyala'}</span>
                          </Button>
                        )}

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleSendBalanceReminder}
                          isLoading={sendingReminder}
                          className="vendor-whatsapp-reminder-btn"
                        >
                          <Send size={14} />
                          <span>
                            {reminderSuccess ? 'Göndərildi!' : 'WhatsApp ilə Qalıq Linki Göndər'}
                          </span>
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="vendor-detail-transactions">
                    <h4 className="vendor-detail-sub-title">
                      <CreditCard size={15} />
                      <span>Ödəniş Tarixçəsi ({transactions.length})</span>
                    </h4>

                    {transactions.length === 0 ? (
                      <p className="vbd-muted-note">Hələlik əməliyyat tarixçəsi yoxdur.</p>
                    ) : (
                      <div className="vendor-transactions-list">
                        {transactions.map((tx, idx) => {
                          const txMeta = getPaymentStatusInfo(tx.status);
                          return (
                            <div key={tx.id || idx} className="vendor-transaction-row">
                              <div className="vendor-tx-left">
                                <strong>
                                  {tx.amount} {currency}
                                </strong>
                                <span className="vendor-tx-meta">
                                  {getTransactionTypeLabel(tx)}
                                  {tx.createdAt ? ` · ${formatDateAz(tx.createdAt, true)}` : ''}
                                </span>
                              </div>
                              <Badge variant={txMeta.variant} pill>
                                {txMeta.label}
                              </Badge>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {canCancelBooking && (
                    <div className="vbd-danger-zone no-print">
                      <div>
                        <strong>Rezervasiyanın Ləğvi</strong>
                        <p>
                          Geri qaytarılma məbləği server tərəfindən ödənilmiş məbləğ və tura qalan vaxta əsasən hesablanır.
                        </p>
                      </div>
                      <Button variant="danger" size="sm" onClick={handleOpenCancelModal}>
                        <XCircle size={15} />
                        <span>Rezervasiyanı Ləğv Et</span>
                      </Button>
                    </div>
                  )}
                </>
              )}
            </Card>
          </div>

          {/* Right Summary & QR Card */}
          <div className="vendor-detail-right-col">
            <Card variant="default" className="vendor-qr-card-box">
              <h4>Rəsmi Bilet QR Kodu</h4>
              <div className="vendor-qr-img-frame">
                <div className="vdm-qr-local-box">
                  <QrCode size={76} strokeWidth={1.5} />
                  <span className="vdm-qr-local-code">
                    {booking.qrToken || booking.bookingNumber}
                  </span>
                </div>
              </div>
              <span className="vendor-qr-token font-mono">{booking.bookingNumber}</span>
              <p className="vendor-qr-desc">
                Minik zamanı skanerlə oxudularaq sərnişinlər seçilib təsdiqlənir.
              </p>

              <div className="vendor-ticket-meta">
                <div className="vendor-meta-row">
                  <span>Sifariş Tarixi:</span>
                  <strong>{formatDateAz(booking.createdAt)}</strong>
                </div>
                {booking.packageName && (
                  <div className="vendor-meta-row">
                    <span>Paket:</span>
                    <Badge variant="primary" pill>
                      Paket: {booking.packageName}
                    </Badge>
                  </div>
                )}
                {booking.tourType !== 'FOREIGN' && (
                  <div className="vendor-meta-row">
                    <span>Oturacaqlar:</span>
                    <strong>
                      {passengers.length > 0
                        ? passengers.map((p) => `№${p.seatNumber}`).join(', ')
                        : booking.busSeatNumber || '—'}
                    </strong>
                  </div>
                )}
                <div className="vendor-meta-row">
                  <span>Sərnişin Sayı:</span>
                  <strong>{passengers.length} nəfər</strong>
                </div>
                <div className="vendor-meta-row">
                  <span>Kanal:</span>
                  <strong>{booking.bookingChannel || 'PLATFORM'}</strong>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Server-Computed Cancellation Preview Modal */}
      {canCancelBooking && (
        <Modal
          isOpen={cancelModalOpen}
          onClose={() => {
            if (!cancelling) setCancelModalOpen(false);
          }}
          title="Rezervasiyanın Ləğv Edilməsi"
          size="md"
        >
          <div className="vendor-cancel-modal-content">
            <AlertTriangle size={44} className="vendor-cancel-warn-icon" />
            <h3>Bu rezervasiyanı ləğv etmək istədiyinizdən əminsiniz?</h3>

            {loadingPreview && !cancelPreview ? (
              <div className="vbd-preview-loading">
                <Spinner size="sm" />
                <span>Serverdə ləğv qaydası və geri qaytarılma məbləği hesablanır...</span>
              </div>
            ) : previewError && !cancelPreview ? (
              <div className="vendor-cancel-policy-card is-blocked">
                <h4>Xəta</h4>
                <p>{previewError}</p>
              </div>
            ) : cancelPreview ? (
              <div
                className={`vendor-cancel-policy-card ${
                  cancelPreview.canCancel ? '' : 'is-blocked'
                }`}
              >
                <h4>
                  <ShieldCheck size={15} />
                  <span>Rəsmi Ləğvetmə və Qaytarılma Hesablaması</span>
                </h4>

                {cancelPreview.policyRule && (
                  <p className="vbd-policy-rule">{cancelPreview.policyRule}</p>
                )}

                <div className="vbd-preview-breakdown">
                  <div className="vbd-preview-row">
                    <span>Ödənilmiş məbləğ:</span>
                    <strong>
                      {cancelPreview.paidAmount} {currency}
                    </strong>
                  </div>
                  <div className="vbd-preview-row">
                    <span>Geri qaytarılma faizi:</span>
                    <strong>{cancelPreview.refundPercent}%</strong>
                  </div>
                  <div className="vbd-preview-row">
                    <span>Müştəriyə qaytarılacaq:</span>
                    <strong className="text-success">
                      {cancelPreview.refundAmount} {currency}
                    </strong>
                  </div>
                  <div className="vbd-preview-row">
                    <span>Tutulan məbləğ (cərimə):</span>
                    <strong className="text-danger">
                      {cancelPreview.retainedAmount} {currency}
                    </strong>
                  </div>
                </div>

                {!cancelPreview.canCancel && (
                  <div className="vbd-cancel-blocked-msg">
                    <XCircle size={15} />
                    <span>
                      {cancelPreview.reason ||
                        'Bu rezervasiya mövcud qaydalara əsasən ləğv edilə bilməz.'}
                    </span>
                  </div>
                )}
              </div>
            ) : null}

            {cancelPreview?.canCancel && !cancelMsg && (
              <div className="vbd-cancel-reason-field">
                <label htmlFor="cancel-reason-input">Ləğv səbəbi (ixtiyari):</label>
                <input
                  id="cancel-reason-input"
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Məsələn: Müştərinin müraciəti əsasında..."
                  className="vbd-cancel-reason-input"
                />
              </div>
            )}

            {cancelMsg ? (
              <div className="vendor-cancel-success-msg text-success">
                <CheckCircle2 size={20} />
                <span>{cancelMsg}</span>
              </div>
            ) : (
              <div className="vendor-cancel-actions">
                <Button
                  variant="ghost"
                  onClick={() => setCancelModalOpen(false)}
                  disabled={cancelling}
                >
                  Geri Qayıt
                </Button>
                <Button
                  variant="danger"
                  onClick={handleConfirmCancel}
                  isLoading={cancelling}
                  disabled={loadingPreview || !cancelPreview?.canCancel}
                >
                  Ləğvi Təsdiqlə
                </Button>
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
};
