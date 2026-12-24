import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Button, Badge, Spinner, resolveMediaUrl } from '@toursales/ui';
import {
  Scale,
  X,
  UserCheck,
  Clock,
  Lock,
  CheckCircle2,
  Link2,
  Star,
  MessageSquare,
  Send,
  AlertTriangle,
  Building2,
  User as UserIcon,
  Calendar,
  CreditCard,
  GitMerge,
  Snowflake,
  Upload,
  FileText,
  Sparkles,
  History,
  HelpCircle,
  Eye,
} from 'lucide-react';
import {
  SupportTicket,
  SupportStaffMember,
  SupportCannedResponseItem,
} from '@toursales/types';
import { adminDisputesApi } from '../../api/adminDisputesApi';
import { useAdminAuth } from '../../../../shared/context/AdminAuthContext';
import { useAdminToast } from '../../../../shared/context/AdminToastContext';
import { formatAzDateTime, getApiErrorMessage } from '../../../../shared/utils/errorUtils';
import {
  CUSTOMER_DEPARTMENTS,
  AGENCY_DEPARTMENTS,
  ALL_DEPARTMENTS_MAP,
  isClosedStatus,
  getStatusVariant,
  getStatusLabel,
  getTurnMeta,
  getPriorityMeta,
} from '../../utils/supportCenterConstants';

interface SupportTicketModalProps {
  ticket: SupportTicket | null;
  loading: boolean;
  allTickets: SupportTicket[];
  onClose: () => void;
  onOpenTicket: (id: string) => void;
  onRefreshList: () => void;
  onTicketUpdated: (updated: SupportTicket) => void;
}

export const SupportTicketModal: React.FC<SupportTicketModalProps> = ({
  ticket,
  loading,
  allTickets,
  onClose,
  onOpenTicket,
  onRefreshList,
  onTicketUpdated,
}) => {
  const toast = useAdminToast();
  const { isSuperAdmin, isSupportLead, refundApprovalLimit } = useAdminAuth();
  const canLeadOrSuper = isSuperAdmin || isSupportLead;

  const [staffForAssign, setStaffForAssign] = useState<SupportStaffMember[]>([]);
  const [cannedList, setCannedList] = useState<SupportCannedResponseItem[]>([]);
  const [showCannedMenu, setShowCannedMenu] = useState(false);

  // Actions
  const [claiming, setClaiming] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [changingDept, setChangingDept] = useState(false);
  const [changingPriority, setChangingPriority] = useState(false);

  // Reply
  const [replyText, setReplyText] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  // Ask Agency ("Agentlikdən soruş")
  const [showAskAgencyBox, setShowAskAgencyBox] = useState(false);
  const [agencyQuestion, setAgencyQuestion] = useState('');
  const [askingAgency, setAskingAgency] = useState(false);

  // Merge ("Birləşdir")
  const [showMergeBox, setShowMergeBox] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState('');
  const [merging, setMerging] = useState(false);

  // Refund Workflow
  const [proposeAmt, setProposeAmt] = useState('');
  const [proposeNote, setProposeNote] = useState('');
  const [proposing, setProposing] = useState(false);

  const [approveAmt, setApproveAmt] = useState('');
  const [approveReason, setApproveReason] = useState('');
  const [approving, setApproving] = useState(false);

  const [proofUrl, setProofUrl] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [recordingTransfer, setRecordingTransfer] = useState(false);
  const proofInputRef = useRef<HTMLInputElement>(null);

  // Freeze Company Funds (SuperAdmin only)
  const [showFreezeBox, setShowFreezeBox] = useState(false);
  const [freezeAmt, setFreezeAmt] = useState('');
  const [freezeReason, setFreezeReason] = useState('');
  const [freezing, setFreezing] = useState(false);

  // Close ticket
  const [closeReason, setCloseReason] = useState('');
  const [closingTicket, setClosingTicket] = useState(false);

  // Linked Customer-Agency Chat (Read-Only Audit + Block)
  const [showLinkedChat, setShowLinkedChat] = useState(false);
  const [linkedChatMessages, setLinkedChatMessages] = useState<any[]>([]);
  const [loadingLinkedChat, setLoadingLinkedChat] = useState(false);
  const [togglingChatBlock, setTogglingChatBlock] = useState(false);

  useEffect(() => {
    adminDisputesApi.listCannedResponses().then(setCannedList).catch(() => {});
    if (canLeadOrSuper) {
      adminDisputesApi.listStaff(true).then(setStaffForAssign).catch(() => {});
    }
  }, [canLeadOrSuper]);

  useEffect(() => {
    if (!ticket) return;
    setReplyText('');
    setIsInternalNote(false);
    setShowAskAgencyBox(false);
    setAgencyQuestion('');
    setShowMergeBox(false);
    setMergeTargetId('');
    setProposeAmt(
      ticket.proposedRefund != null
        ? String(ticket.proposedRefund)
        : ticket.cancellationPolicyAnalysis?.recommendedAmount != null
          ? String(ticket.cancellationPolicyAnalysis.recommendedAmount)
          : ticket.requestedRefund != null
            ? String(ticket.requestedRefund)
            : ''
    );
    setProposeNote('');
    setApproveAmt(
      ticket.approvedRefund != null
        ? String(ticket.approvedRefund)
        : ticket.proposedRefund != null
          ? String(ticket.proposedRefund)
          : ticket.requestedRefund != null
            ? String(ticket.requestedRefund)
            : ''
    );
    setApproveReason(ticket.resolutionReason || '');
    setProofUrl(ticket.refundProofUrl || '');
    setProofNote(ticket.refundProofNote || '');
    setCloseReason(ticket.resolutionReason || '');
    setShowLinkedChat(false);
    setLinkedChatMessages([]);
  }, [ticket?.id, ticket?.proposedRefund, ticket?.approvedRefund]);

  if (!ticket && !loading) return null;

  const syncAfterUpdate = (updated: SupportTicket) => {
    onTicketUpdated(updated);
    onRefreshList();
  };

  const handleClaim = async () => {
    if (!ticket || claiming) return;
    setClaiming(true);
    try {
      const updated = await adminDisputesApi.claimTicket(ticket.id);
      syncAfterUpdate(updated);
      toast.success('Bilet icraya götürüldü.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bilet götürülə bilmədi.'));
    } finally {
      setClaiming(false);
    }
  };

  const handleAssign = async (assigneeId: string) => {
    if (!ticket || !assigneeId || assigning) return;
    setAssigning(true);
    try {
      const updated = await adminDisputesApi.assignTicket(ticket.id, assigneeId);
      syncAfterUpdate(updated);
      toast.success('Bilet seçilmiş işçiyə təyin edildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Təyin etmə xətası.'));
    } finally {
      setAssigning(false);
    }
  };

  const handleDepartmentChange = async (dept: string) => {
    if (!ticket || !dept || changingDept) return;
    setChangingDept(true);
    try {
      const updated = await adminDisputesApi.changeDepartment(ticket.id, dept);
      syncAfterUpdate(updated);
      toast.success('Biletin şöbəsi dəyişdirildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Şöbə dəyişdirilə bilmədi.'));
    } finally {
      setChangingDept(false);
    }
  };

  const handlePriorityChange = async (pri: string) => {
    if (!ticket || !pri || changingPriority) return;
    setChangingPriority(true);
    try {
      const updated = await adminDisputesApi.changePriority(ticket.id, pri);
      syncAfterUpdate(updated);
      toast.success('Prioritet və SLA vaxtı yeniləndi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Prioritet dəyişdirilə bilmədi.'));
    } finally {
      setChangingPriority(false);
    }
  };

  const handleAskAgency = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !agencyQuestion.trim() || askingAgency) return;
    setAskingAgency(true);
    try {
      const createdAgencyTicket = await adminDisputesApi.askAgency(ticket.id, {
        question: agencyQuestion.trim(),
        priority: ticket.priority === 'URGENT' ? 'URGENT' : 'HIGH',
      });
      setShowAskAgencyBox(false);
      setAgencyQuestion('');
      const refreshed = await adminDisputesApi.getTicket(ticket.id);
      syncAfterUpdate(refreshed);
      toast.success(`Agentliyə ayrıca sorğu bileti açıldı: #${createdAgencyTicket.ticketNumber}`);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Agentliyə sorğu açılarkən xəta baş verdi.'));
    } finally {
      setAskingAgency(false);
    }
  };

  const handleMerge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !mergeTargetId || merging) return;
    setMerging(true);
    try {
      await adminDisputesApi.mergeTickets(ticket.id, mergeTargetId);
      setShowMergeBox(false);
      toast.success('Biletlər birləşdirildi.');
      onRefreshList();
      onOpenTicket(mergeTargetId);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Birləşdirmə alınmadı.'));
    } finally {
      setMerging(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !replyText.trim() || sendingReply) return;
    setSendingReply(true);
    try {
      await adminDisputesApi.replyTicket(ticket.id, {
        message: replyText.trim(),
        isInternalNote,
        visibility: isInternalNote ? 'INTERNAL_NOTE' : 'PUBLIC',
      });
      setReplyText('');
      const refreshed = await adminDisputesApi.getTicket(ticket.id);
      syncAfterUpdate(refreshed);
      toast.success(isInternalNote ? 'Daxili qeyd əlavə edildi.' : 'Cavab göndərildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Cavab göndərilmədi.'));
    } finally {
      setSendingReply(false);
    }
  };

  const handleProposeRefund = async () => {
    if (!ticket || !proposeAmt || proposing) return;
    setProposing(true);
    try {
      const updated = await adminDisputesApi.proposeRefund(ticket.id, {
        amount: Number(proposeAmt),
        note: proposeNote.trim(),
      });
      syncAfterUpdate(updated);
      toast.success('Geri ödəniş məbləği təklif edildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Təklif qeydə alınmadı.'));
    } finally {
      setProposing(false);
    }
  };

  const handleApproveRefund = async (decision: 'APPROVE' | 'REJECT') => {
    if (!ticket || approving) return;
    setApproving(true);
    try {
      const updated = await adminDisputesApi.approveRefund(ticket.id, {
        decision,
        approvedAmount: decision === 'APPROVE' && approveAmt ? Number(approveAmt) : 0,
        reason: approveReason.trim(),
      });
      syncAfterUpdate(updated);
      toast.success(decision === 'APPROVE' ? 'Geri ödəniş təsdiqləndi.' : 'Geri ödəniş rədd edildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Təsdiq əməliyyatı alınmadı.'));
    } finally {
      setApproving(false);
    }
  };

  const handleProofFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const uploaded = await adminDisputesApi.uploadFile(file);
      setProofUrl(uploaded.url);
      toast.success(`Sübut faylı yükləndi: ${uploaded.originalName}`);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Fayl yüklənmədi.'));
    } finally {
      setUploadingProof(false);
      if (proofInputRef.current) proofInputRef.current.value = '';
    }
  };

  const handleRecordTransferProof = async () => {
    if (!ticket || !proofUrl.trim() || recordingTransfer) return;
    setRecordingTransfer(true);
    try {
      const updated = await adminDisputesApi.transferRefundProof(ticket.id, {
        proofUrl: proofUrl.trim(),
        proofNote: proofNote.trim(),
        reason: approveReason.trim(),
      });
      syncAfterUpdate(updated);
      toast.success('Bank köçürməsi sübutla qeyd edildi və agentliyin balansından çıxıldı.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Balans əməliyyatı alınmadı.'));
    } finally {
      setRecordingTransfer(false);
    }
  };

  const handleFreezeOrUnfreeze = async (mode: 'freeze' | 'unfreeze') => {
    if (!ticket?.companyId || !freezeAmt || freezing) return;
    setFreezing(true);
    try {
      if (mode === 'freeze') {
        await adminDisputesApi.freezeCompanyFunds(ticket.companyId, {
          amount: Number(freezeAmt),
          reason: freezeReason.trim(),
          ticketId: ticket.id,
        });
        toast.success('Agentliyin balansı donduruldu.');
      } else {
        await adminDisputesApi.unfreezeCompanyFunds(ticket.companyId, {
          amount: Number(freezeAmt),
          reason: freezeReason.trim(),
          ticketId: ticket.id,
        });
        toast.success('Dondurulmuş vəsait azad edildi.');
      }
      setFreezeAmt('');
      setFreezeReason('');
      setShowFreezeBox(false);
      const refreshed = await adminDisputesApi.getTicket(ticket.id);
      syncAfterUpdate(refreshed);
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Balans əməliyyatı uğursuz oldu.'));
    } finally {
      setFreezing(false);
    }
  };

  const handleCloseTicket = async () => {
    if (!ticket || closingTicket) return;
    setClosingTicket(true);
    try {
      const updated = await adminDisputesApi.updateTicketRuling(ticket.id, {
        status: 'CLOSED',
        resolutionReason: closeReason.trim(),
      });
      syncAfterUpdate(updated);
      toast.success('Bilet bağlandı.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bilet bağlanmadı.'));
    } finally {
      setClosingTicket(false);
    }
  };

  const handleToggleLinkedChat = async () => {
    if (!ticket?.linkedConversation?.id) return;
    if (showLinkedChat) {
      setShowLinkedChat(false);
      return;
    }
    setShowLinkedChat(true);
    setLoadingLinkedChat(true);
    try {
      const msgs = await adminDisputesApi.getLinkedConversationMessages(
        ticket.linkedConversation.id,
        ticket.id
      );
      setLinkedChatMessages(msgs);
      toast.info('Söhbət auditi jurnala qeyd edildi.');
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Bağlı söhbət yüklənmədi.'));
    } finally {
      setLoadingLinkedChat(false);
    }
  };

  const handleToggleChatBlock = async () => {
    if (!ticket?.linkedConversation?.id || togglingChatBlock) return;
    const nextStatus = ticket.linkedConversation.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
    setTogglingChatBlock(true);
    try {
      await adminDisputesApi.updateConversationStatus(
        ticket.linkedConversation.id,
        nextStatus,
        `Bilet #${ticket.ticketNumber} araşdırması`
      );
      syncAfterUpdate({
        ...ticket,
        linkedConversation: {
          ...ticket.linkedConversation,
          status: nextStatus,
        },
      });
      toast.success(nextStatus === 'BLOCKED' ? 'Söhbət bloklandı.' : 'Söhbət aktiv edildi.');
      if (showLinkedChat) {
        const msgs = await adminDisputesApi.getLinkedConversationMessages(
          ticket.linkedConversation.id,
          ticket.id
        );
        setLinkedChatMessages(msgs);
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, 'Söhbət statusu yenilənmədi.'));
    } finally {
      setTogglingChatBlock(false);
    }
  };

  const mergeCandidates = ticket
    ? allTickets.filter(
        (other) =>
          other.id !== ticket.id &&
          !isClosedStatus(other.status) &&
          (other.requesterType || 'CUSTOMER') === (ticket.requesterType || 'CUSTOMER') &&
          (ticket.requesterType === 'AGENCY'
            ? other.companyId === ticket.companyId
            : other.userId === ticket.userId)
      )
    : [];

  return (
    <div className="disputes-modal-overlay" onClick={() => !loading && onClose()}>
      <div className="disputes-modal-card support-split-modal" onClick={(e) => e.stopPropagation()}>
        {loading && !ticket ? (
          <div className="disputes-loading-box">
            <Spinner size="lg" />
          </div>
        ) : ticket ? (
          <>
            {/* Header */}
            <div className="disputes-modal-header">
              <div className="disputes-modal-title-wrap" style={{ flexWrap: 'wrap' }}>
                <Scale size={18} strokeWidth={1.75} color="#475569" />
                <h3 className="disputes-modal-title">
                  {ticket.ticketNumber} — {ticket.subject}
                </h3>
                <Badge variant={getStatusVariant(ticket.status)}>{getStatusLabel(ticket.status)}</Badge>
                <span className={`support-pri-badge ${getPriorityMeta(ticket.priority).cls}`}>
                  {getPriorityMeta(ticket.priority).label}
                </span>
                {ticket.isOverdue && (
                  <span className="support-overdue-badge">
                    <AlertTriangle size={12} /> {ticket.overdueHours} saat gecikib!
                  </span>
                )}
                {!ticket.isOverdue && !ticket.firstResponseAt && !isClosedStatus(ticket.status) && ticket.firstResponseDueAt && (
                  <span className="support-sla-rem-badge">
                    <Clock size={12} /> SLA: {ticket.remainingSlaHours}s qalıb
                  </span>
                )}
                <span
                  className={`support-turn-badge ${getTurnMeta(ticket.status, ticket.requesterType).owner.toLowerCase()}`}
                >
                  Növbə: {getTurnMeta(ticket.status, ticket.requesterType).label}
                </span>
              </div>
              <button type="button" className="disputes-modal-close" onClick={onClose} aria-label="Bağla">
                <X size={20} strokeWidth={1.75} />
              </button>
            </div>

            {/* Two-Column Split Body */}
            <div className="support-modal-split-body">
              {/* LEFT COLUMN: Controls, Links, Messages & Refunds */}
              <div className="support-modal-main-col">
                {/* Action Bar */}
                {!isClosedStatus(ticket.status) && (
                  <div className="support-actions-toolbar">
                    {ticket.status !== 'IN_PROGRESS' && (
                      <Button variant="primary" size="sm" isLoading={claiming} onClick={handleClaim}>
                        <UserCheck size={14} /> Bileti Götür
                      </Button>
                    )}

                    <select
                      className="support-compact-select"
                      value={ticket.department || ticket.category || 'OTHER'}
                      disabled={changingDept}
                      onChange={(e) => handleDepartmentChange(e.target.value)}
                      title="Şöbəni dəyiş"
                    >
                      {(ticket.requesterType === 'AGENCY' ? AGENCY_DEPARTMENTS : CUSTOMER_DEPARTMENTS).map((d) => (
                        <option key={d.key} value={d.key}>
                          Şöbə: {d.label}
                        </option>
                      ))}
                    </select>

                    <select
                      className="support-compact-select"
                      value={String(ticket.priority || 'MEDIUM').toUpperCase()}
                      disabled={changingPriority}
                      onChange={(e) => handlePriorityChange(e.target.value)}
                      title="Prioritet (Təcili yalnız Support/Sistem)"
                    >
                      <option value="LOW">Prioritet: Aşağı (48s)</option>
                      <option value="MEDIUM">Prioritet: Orta (24s)</option>
                      <option value="HIGH">Prioritet: Yüksək (8s)</option>
                      <option value="URGENT">Prioritet: Təcili (2s)</option>
                    </select>

                    {canLeadOrSuper && (
                      <select
                        className="support-compact-select"
                        value={ticket.assignedAdminId || ''}
                        disabled={assigning}
                        onChange={(e) => handleAssign(e.target.value)}
                        title="Başqa işçiyə təyin et"
                      >
                        <option value="">-- İşçiyə təyin et --</option>
                        {staffForAssign.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.name || st.email} ({st.role})
                          </option>
                        ))}
                      </select>
                    )}

                    {canLeadOrSuper && mergeCandidates.length > 0 && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowMergeBox((p) => !p)}
                      >
                        <GitMerge size={14} /> Birləşdir ({mergeCandidates.length})
                      </Button>
                    )}

                    {ticket.requesterType !== 'AGENCY' && ticket.companyId && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setShowAskAgencyBox((p) => !p)}
                      >
                        <HelpCircle size={14} color="#2563eb" /> Agentlikdən soruş
                      </Button>
                    )}
                  </div>
                )}

                {/* Agentlikdən Soruş Box */}
                {showAskAgencyBox && (
                  <form onSubmit={handleAskAgency} className="support-inline-box info">
                    <div className="support-inline-box-title">
                      <HelpCircle size={15} color="#1d4ed8" />
                      <span>Agentliyə Ayrıca Sorğu Bileti Aç (Yalnız sifariş № və Support sualı)</span>
                    </div>
                    <p style={{ margin: '4px 0 8px', fontSize: '0.78rem', color: '#334155' }}>
                      Müştəri şikayətinin mətni və şəxsi məlumatları agentliyə getməyəcək. Avtomatik sifariş №:{' '}
                      <strong>{ticket.bookingId || 'Ümumi sorğu'}</strong>
                    </p>
                    <textarea
                      rows={3}
                      required
                      className="disputes-form-control"
                      placeholder="Agentliyə sualınızı yazın (məs: Sifariş üzrə bələdçinin gecikmə səbəbini təsdiqləyin)..."
                      value={agencyQuestion}
                      onChange={(e) => setAgencyQuestion(e.target.value)}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                      <Button type="button" variant="secondary" size="sm" onClick={() => setShowAskAgencyBox(false)}>
                        Ləğv et
                      </Button>
                      <Button type="submit" variant="primary" size="sm" isLoading={askingAgency}>
                        Sorğu Biletini Aç
                      </Button>
                    </div>
                  </form>
                )}

                {/* Merge Box */}
                {showMergeBox && (
                  <form onSubmit={handleMerge} className="support-inline-box warn">
                    <div className="support-inline-box-title">
                      <GitMerge size={15} color="#b45309" />
                      <span>Təkrar Bileti Əsas Biletə Birləşdir</span>
                    </div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
                      <select
                        className="disputes-form-control"
                        value={mergeTargetId}
                        onChange={(e) => setMergeTargetId(e.target.value)}
                      >
                        <option value="">-- Hədəf bileti seçin --</option>
                        {mergeCandidates.map((cand) => (
                          <option key={cand.id} value={cand.id}>
                            {cand.ticketNumber} — {cand.subject}
                          </option>
                        ))}
                      </select>
                      <Button type="submit" variant="primary" size="sm" isLoading={merging} disabled={!mergeTargetId}>
                        Birləşdir
                      </Button>
                    </div>
                  </form>
                )}

                {/* Linked Tickets (Only visible in Admin!) */}
                {ticket.sourceCustomerTicket && (
                  <div className="support-link-callout followup">
                    <Link2 size={15} />
                    <span>
                      <strong>Bu bilet müştəri şikayəti əsasında açılmış Agentlik sorğusudur:</strong>{' '}
                      {ticket.sourceCustomerTicket.ticketNumber} — {ticket.sourceCustomerTicket.subject}
                    </span>
                    <button
                      type="button"
                      className="support-link-btn"
                      onClick={() => onOpenTicket(ticket.sourceCustomerTicket!.id)}
                    >
                      Müştəri biletini aç →
                    </button>
                  </div>
                )}

                {ticket.agencyInquiries && ticket.agencyInquiries.length > 0 && (
                  <div className="support-link-callout followup">
                    <Link2 size={15} />
                    <span>
                      <strong>Agentliyə açılmış sorğu biletləri (Yalnız Admin görür):</strong>{' '}
                      {ticket.agencyInquiries.map((inq) => (
                        <button
                          key={inq.id}
                          type="button"
                          className="support-link-btn"
                          style={{ marginLeft: 8 }}
                          onClick={() => onOpenTicket(inq.id)}
                        >
                          {inq.ticketNumber} ({getStatusLabel(inq.status)}) →
                        </button>
                      ))}
                    </span>
                  </div>
                )}

                {ticket.mergedIntoTicket && (
                  <div className="support-link-callout">
                    <GitMerge size={15} />
                    <span>Bu bilet birləşdirilib: {ticket.mergedIntoTicket.ticketNumber}</span>
                    <button
                      type="button"
                      className="support-link-btn"
                      onClick={() => onOpenTicket(ticket.mergedIntoTicket!.id)}
                    >
                      Əsas bileti aç →
                    </button>
                  </div>
                )}

                {ticket.parentTicket && (
                  <div className="support-link-callout">
                    <Link2 size={15} />
                    <span>Köhnə biletə istinad: {ticket.parentTicket.ticketNumber}</span>
                    <button
                      type="button"
                      className="support-link-btn"
                      onClick={() => onOpenTicket(ticket.parentTicket!.id)}
                    >
                      Köhnə bileti aç →
                    </button>
                  </div>
                )}

                {/* Müraciət təsviri */}
                <div className="disputes-claim-box">
                  <div className="disputes-claim-label">İlkin Müraciət Mətni:</div>
                  <div className="disputes-claim-text">{ticket.description}</div>
                  {ticket.attachmentsList && ticket.attachmentsList.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
                      {ticket.attachmentsList.map((att, idx) => (
                        <a
                          key={idx}
                          href={resolveMediaUrl(att.url)}
                          target="_blank"
                          rel="noreferrer"
                          className="support-file-chip"
                        >
                          <FileText size={13} /> {att.name}
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Mesajlar (Dəyişdirilməz / Silinməz) */}
                <div className="disputes-thread-section">
                  <div className="disputes-thread-header" style={{ justifyContent: 'space-between' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <MessageSquare size={15} /> Yazışma Tarixçəsi ({ticket.messages?.length || 0})
                    </span>
                    <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 500 }}>
                      Mesajlar dəyişdirilə və ya silinə bilməz
                    </span>
                  </div>

                  <div className="disputes-thread-messages">
                    {!ticket.messages || ticket.messages.length === 0 ? (
                      <div className="disputes-thread-empty">Hələ mesaj yoxdur.</div>
                    ) : (
                      ticket.messages.map((msg) => {
                        const isInternal = msg.isInternalNote || msg.visibility === 'INTERNAL_NOTE';
                        return (
                          <div
                            key={msg.id}
                            className={`disputes-msg-item ${isInternal ? 'internal' : ''} ${
                              msg.senderRole === 'ADMIN' ? 'admin' : ''
                            }`}
                          >
                            <div className="disputes-msg-meta">
                              <strong style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span>
                                  {msg.sender?.name || 'İstifadəçi'}{' '}
                                  {msg.sender?.roleLabel ? `(${msg.sender.roleLabel})` : ''}
                                </span>
                                {isInternal && (
                                  <span className="support-msg-vis-tag internal">Daxili Qeyd</span>
                                )}
                              </strong>
                              <span>{formatAzDateTime(msg.createdAt)}</span>
                            </div>
                            <div className="disputes-msg-body">{msg.message}</div>
                            {msg.attachmentsList && msg.attachmentsList.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                                {msg.attachmentsList.map((att, idx) => (
                                  <a
                                    key={idx}
                                    href={resolveMediaUrl(att.url)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="support-file-chip"
                                  >
                                    <FileText size={12} /> {att.name}
                                  </a>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {!isClosedStatus(ticket.status) && (
                    <form onSubmit={handleSendReply} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                        <div className="support-visibility-tabs">
                          <button
                            type="button"
                            className={`support-visibility-pill ${!isInternalNote ? 'active' : ''}`}
                            onClick={() => setIsInternalNote(false)}
                          >
                            {ticket.requesterType === 'AGENCY' ? 'Agentliyə Cavab' : 'Müştəriyə Cavab'}
                          </button>
                          <button
                            type="button"
                            className={`support-visibility-pill internal ${isInternalNote ? 'active' : ''}`}
                            onClick={() => setIsInternalNote(true)}
                          >
                            <Lock size={12} /> Daxili Qeyd (Yalnız Support)
                          </button>
                        </div>

                        {cannedList.length > 0 && (
                          <div style={{ position: 'relative' }}>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => setShowCannedMenu((p) => !p)}
                            >
                              <Sparkles size={13} color="#f59e0b" /> Hazır Cavab ({cannedList.length})
                            </Button>
                            {showCannedMenu && (
                              <div className="support-canned-popover">
                                {cannedList.map((cn) => (
                                  <button
                                    key={cn.id}
                                    type="button"
                                    className="support-canned-opt"
                                    onClick={() => {
                                      setReplyText((prev) => (prev ? `${prev}\n${cn.content}` : cn.content));
                                      setShowCannedMenu(false);
                                    }}
                                  >
                                    <strong>{cn.title}</strong>
                                    <span>{cn.content}</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="disputes-reply-form">
                        <input
                          type="text"
                          className="disputes-reply-input"
                          placeholder={
                            isInternalNote
                              ? 'Support heyəti üçün daxili qeyd...'
                              : 'Bileti açana rəsmi cavab yazın (status "Cavablandırıldı" olacaq)...'
                          }
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                        />
                        <Button type="submit" variant="primary" size="sm" isLoading={sendingReply} disabled={!replyText.trim()}>
                          <Send size={14} /> Göndər
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Geri Ödəniş İş Axını (Təklif -> Rəhbər/SuperAdmin Təsdiqi -> Bank Sübutu & Balansdan Çıxılma) */}
                {ticket.requesterType !== 'AGENCY' && (
                  <div className="support-refund-workflow-card">
                    <div className="support-refund-wf-header">
                      <strong>Geri Ödəniş İş Axını</strong>
                      <span className="support-role-badge">
                        Mərhələ: {ticket.refundStageLabel || ticket.refundStage || 'REQUESTED'}
                      </span>
                    </div>

                    <div className="support-refund-steps-grid">
                      {/* Step 1: Propose Refund (All Support) */}
                      <div className="support-refund-step-box">
                        <div className="support-step-title">1. Təklif Et (Bütün Support)</div>
                        <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: 6 }}>
                          Tələb: <strong>{ticket.requestedRefund ?? 0} AZN</strong> • Qayda:{' '}
                          <strong>{ticket.cancellationPolicyAnalysis?.recommendedAmount ?? '—'} AZN</strong>
                        </div>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            className="disputes-form-control"
                            placeholder="Məbləğ AZN"
                            value={proposeAmt}
                            disabled={isClosedStatus(ticket.status) || ticket.refundBalanceDeducted}
                            onChange={(e) => setProposeAmt(e.target.value)}
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            isLoading={proposing}
                            disabled={isClosedStatus(ticket.status) || ticket.refundBalanceDeducted}
                            onClick={handleProposeRefund}
                          >
                            Təklif Et
                          </Button>
                        </div>
                      </div>

                      {/* Step 2: Approve / Reject (SupportLead limit / SuperAdmin unlimited) */}
                      <div className="support-refund-step-box">
                        <div className="support-step-title">
                          2. Təsdiq Et {isSupportLead ? `(Limit: ${refundApprovalLimit ?? 0} AZN)` : '(SuperAdmin)'}
                        </div>
                        {canLeadOrSuper ? (
                          <>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              className="disputes-form-control"
                              placeholder="Təsdiq məbləği (AZN)"
                              value={approveAmt}
                              disabled={isClosedStatus(ticket.status) || ticket.refundBalanceDeducted}
                              onChange={(e) => setApproveAmt(e.target.value)}
                              style={{ marginBottom: 6 }}
                            />
                            <input
                              type="text"
                              className="disputes-form-control"
                              placeholder="Qərar səbəbi..."
                              value={approveReason}
                              disabled={isClosedStatus(ticket.status) || ticket.refundBalanceDeducted}
                              onChange={(e) => setApproveReason(e.target.value)}
                              style={{ marginBottom: 6 }}
                            />
                            <div style={{ display: 'flex', gap: 6 }}>
                              <Button
                                type="button"
                                variant="primary"
                                size="sm"
                                isLoading={approving}
                                disabled={isClosedStatus(ticket.status) || ticket.refundBalanceDeducted}
                                onClick={() => handleApproveRefund('APPROVE')}
                              >
                                Təsdiqlə
                              </Button>
                              <Button
                                type="button"
                                variant="danger"
                                size="sm"
                                isLoading={approving}
                                disabled={isClosedStatus(ticket.status) || ticket.refundBalanceDeducted}
                                onClick={() => handleApproveRefund('REJECT')}
                              >
                                Rədd Et
                              </Button>
                            </div>
                          </>
                        ) : (
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            Təsdiq yalnız Support Rəhbəri və ya SuperAdmin səlahiyyətindədir. Təsdiq edilən:{' '}
                            <strong>{ticket.approvedRefund != null ? `${ticket.approvedRefund} AZN` : 'Gözlənilir'}</strong>
                          </div>
                        )}
                      </div>

                      {/* Step 3: Bank Proof + Agency Deduction (SuperAdmin ONLY) */}
                      <div className="support-refund-step-box">
                        <div className="support-step-title">3. Bank Sübutu & Balans Çıxılma (Yalnız SuperAdmin)</div>
                        {ticket.refundBalanceDeducted ? (
                          <div style={{ fontSize: '0.8rem', color: '#15803d', fontWeight: 700 }}>
                            <CheckCircle2 size={14} style={{ display: 'inline', verticalAlign: 'middle' }} /> Köçürüldü və agentlik balansından çıxıldı!
                            {ticket.refundProofUrl && (
                              <div style={{ marginTop: 4 }}>
                                <a href={resolveMediaUrl(ticket.refundProofUrl)} target="_blank" rel="noreferrer" className="support-link-btn">
                                  Sübut sənədinə bax →
                                </a>
                              </div>
                            )}
                          </div>
                        ) : isSuperAdmin ? (
                          <>
                            <input
                              type="file"
                              ref={proofInputRef}
                              style={{ display: 'none' }}
                              accept="image/*,.pdf"
                              onChange={handleProofFileChange}
                            />
                            <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                isLoading={uploadingProof}
                                onClick={() => proofInputRef.current?.click()}
                              >
                                <Upload size={13} /> Qəbz Yüklə
                              </Button>
                              {proofUrl && <span style={{ fontSize: '0.74rem', color: '#15803d' }}>Yükləndi</span>}
                            </div>
                            <input
                              type="text"
                              className="disputes-form-control"
                              placeholder="Bank əməliyyat № / Qeyd..."
                              value={proofNote}
                              onChange={(e) => setProofNote(e.target.value)}
                              style={{ marginBottom: 6 }}
                            />
                            <Button
                              type="button"
                              variant="primary"
                              size="sm"
                              isLoading={recordingTransfer}
                              disabled={!proofUrl || !ticket.approvedRefund || Number(ticket.approvedRefund) <= 0}
                              onClick={handleRecordTransferProof}
                            >
                              Köçürməni Qeyd Et & Balansdan Çıx
                            </Button>
                          </>
                        ) : (
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            Təsdiqdən sonra bank sübutunu və balans çıxılmasını yalnız SuperAdmin icra edir.
                          </div>
                        )}
                      </div>
                    </div>

                    {/* SuperAdmin Agentlik Pulunu Dondur */}
                    {isSuperAdmin && ticket.companyId && (
                      <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px dashed #cbd5e1' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <span style={{ fontSize: '0.8rem', color: '#334155' }}>
                            <strong>Agentlik Balans Nəzarəti:</strong> Mövcud:{' '}
                            {ticket.agencyProfile?.availableBalance?.toFixed(2) ?? '0.00'} AZN • Dondurulmuş:{' '}
                            <strong style={{ color: '#b45309' }}>
                              {ticket.agencyProfile?.frozenBalance?.toFixed(2) ?? '0.00'} AZN
                            </strong>
                          </span>
                          <Button type="button" variant="secondary" size="sm" onClick={() => setShowFreezeBox((p) => !p)}>
                            <Snowflake size={13} color="#0284c7" /> Pulunu Dondur / Azad Et
                          </Button>
                        </div>

                        {showFreezeBox && (
                          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              className="disputes-form-control"
                              style={{ width: 130 }}
                              placeholder="Məbləğ AZN"
                              value={freezeAmt}
                              onChange={(e) => setFreezeAmt(e.target.value)}
                            />
                            <input
                              type="text"
                              className="disputes-form-control"
                              style={{ flex: 1, minWidth: 180 }}
                              placeholder="Səbəb..."
                              value={freezeReason}
                              onChange={(e) => setFreezeReason(e.target.value)}
                            />
                            <Button
                              type="button"
                              variant="danger"
                              size="sm"
                              isLoading={freezing}
                              onClick={() => handleFreezeOrUnfreeze('freeze')}
                            >
                              Dondur
                            </Button>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              isLoading={freezing}
                              onClick={() => handleFreezeOrUnfreeze('unfreeze')}
                            >
                              Azad Et
                            </Button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Bileti Bağla */}
                {!isClosedStatus(ticket.status) ? (
                  <div className="support-close-bar">
                    <input
                      type="text"
                      className="disputes-form-control"
                      placeholder="Bağlanma qeydi / yekun səbəb (ixtiyari)..."
                      value={closeReason}
                      onChange={(e) => setCloseReason(e.target.value)}
                    />
                    <Button type="button" variant="danger" size="sm" isLoading={closingTicket} onClick={handleCloseTicket}>
                      Bileti Bağla
                    </Button>
                  </div>
                ) : (
                  <div className="support-inline-box">
                    <strong>Bilet Bağlıdır və yenidən açıla bilməz.</strong>
                    {ticket.resolutionReason && (
                      <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: 2 }}>Qeyd: {ticket.resolutionReason}</div>
                    )}
                  </div>
                )}

                {/* Audit Log (Hər qərar audit jurnalına yazılır) */}
                {ticket.auditHistory && ticket.auditHistory.length > 0 && (
                  <div className="support-audit-box">
                    <div className="support-inline-box-title" style={{ marginBottom: 8 }}>
                      <History size={14} color="#475569" />
                      <span>Qərar və Əməliyyat Audit Jurnalı ({ticket.auditHistory.length})</span>
                    </div>
                    <div className="support-audit-list">
                      {ticket.auditHistory.slice(0, 12).map((aud) => (
                        <div key={aud.id} className="support-audit-item">
                          <span className="support-audit-action">{aud.action}</span>
                          <span>{aud.performedBy || 'SYSTEM'}</span>
                          <span style={{ marginLeft: 'auto', color: '#94a3b8' }}>{formatAzDateTime(aud.createdAt)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT SIDEBAR: Biletin yanında görünən 360° Panel */}
              <aside className="support-modal-context-col">
                {/* 1. Açanın profili */}
                <div className="support-ctx-card">
                  <div className="support-ctx-title">
                    <UserIcon size={14} /> Bileti Açanın Profili
                  </div>
                  <div className="support-ctx-kv">
                    <span>Tip:</span>
                    <strong>{ticket.requesterType === 'AGENCY' ? 'Turizm Agentliyi' : 'Müştəri'}</strong>
                  </div>
                  <div className="support-ctx-kv">
                    <span>Ad:</span>
                    <strong>{ticket.requesterProfile?.name || ticket.user?.name || '—'}</strong>
                  </div>
                  <div className="support-ctx-kv">
                    <span>E-poçt:</span>
                    <strong>{ticket.requesterProfile?.email || ticket.user?.email || '—'}</strong>
                  </div>
                  <div className="support-ctx-kv">
                    <span>Telefon:</span>
                    <strong>{ticket.requesterProfile?.phoneNumber || ticket.user?.phoneNumber || '—'}</strong>
                  </div>
                  {ticket.requesterProfile?.loyaltyPoints != null && (
                    <div className="support-ctx-kv">
                      <span>Loyallıq Xalı:</span>
                      <strong>{ticket.requesterProfile.loyaltyPoints} xal</strong>
                    </div>
                  )}
                  {ticket.rating && (
                    <div className="support-ctx-kv">
                      <span>Reytinq:</span>
                      <strong style={{ color: '#b45309' }}>
                        <Star size={12} fill="#f59e0b" color="#f59e0b" style={{ display: 'inline' }} /> {ticket.rating}/5
                      </strong>
                    </div>
                  )}
                </div>

                {/* 2. Sifariş, Ödəniş, Səfər Tarixi */}
                <div className="support-ctx-card">
                  <div className="support-ctx-title">
                    <CreditCard size={14} /> Sifariş, Ödəniş və Səfər Tarixi
                  </div>
                  {ticket.booking ? (
                    <>
                      <div className="support-ctx-kv">
                        <span>Sifariş №:</span>
                        <strong>{ticket.booking.id}</strong>
                      </div>
                      <div className="support-ctx-kv">
                        <span>Tur / Otel:</span>
                        <strong>{ticket.booking.title}</strong>
                      </div>
                      <div className="support-ctx-kv">
                        <span>Ödənilmiş / Cəmi:</span>
                        <strong>
                          {ticket.booking.paidAmount} / {ticket.booking.totalAmount} AZN
                        </strong>
                      </div>
                      <div className="support-ctx-kv">
                        <span>Ödəniş Statusu:</span>
                        <strong>{ticket.booking.paymentStatus} ({ticket.booking.paymentType || 'FULL'})</strong>
                      </div>
                    </>
                  ) : (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Əlaqəli sifariş yoxdur.</div>
                  )}
                  {ticket.departureMeta?.date && (
                    <div className="support-ctx-kv" style={{ marginTop: 6, paddingTop: 6, borderTop: '1px dashed #e2e8f0' }}>
                      <span>
                        <Calendar size={12} style={{ display: 'inline' }} /> Səfər:
                      </span>
                      <strong style={{ color: ticket.departureMeta.hoursLeft < 24 && ticket.departureMeta.hoursLeft >= 0 ? '#dc2626' : '#0f172a' }}>
                        {formatAzDateTime(ticket.departureMeta.date)} ({ticket.departureMeta.hoursLeft} saat)
                      </strong>
                    </div>
                  )}
                </div>

                {/* 3. Qaydaya görə qaytarma məbləği */}
                {ticket.cancellationPolicyAnalysis && (
                  <div className="support-ctx-card policy">
                    <div className="support-ctx-title">Qaydaya Görə Qaytarma</div>
                    <div className="support-ctx-kv">
                      <span>Faiz / Qalan gün:</span>
                      <strong>
                        {ticket.cancellationPolicyAnalysis.refundPercent}% ({ticket.cancellationPolicyAnalysis.daysLeft} gün)
                      </strong>
                    </div>
                    <div className="support-ctx-kv">
                      <span>Tövsiyə Məbləğ:</span>
                      <strong style={{ color: '#15803d', fontSize: '0.96rem' }}>
                        {ticket.cancellationPolicyAnalysis.recommendedAmount} AZN
                      </strong>
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: '0.74rem', color: '#475569', lineHeight: 1.35 }}>
                      {ticket.cancellationPolicyAnalysis.policyExplanation}
                    </p>
                  </div>
                )}

                {/* 4. Agentlik */}
                {ticket.agencyProfile && (
                  <div className="support-ctx-card">
                    <div className="support-ctx-title">
                      <Building2 size={14} /> Agentlik
                    </div>
                    <div className="support-ctx-kv">
                      <span>Şirkət:</span>
                      {isSuperAdmin ? (
                        <Link to={`/companies/${ticket.agencyProfile.id}`} className="support-link-btn">
                          {ticket.agencyProfile.name}
                        </Link>
                      ) : (
                        <strong>{ticket.agencyProfile.name}</strong>
                      )}
                    </div>
                    <div className="support-ctx-kv">
                      <span>Mövcud Balans:</span>
                      <strong>{ticket.agencyProfile.availableBalance?.toFixed(2) ?? '0.00'} AZN</strong>
                    </div>
                    {(ticket.agencyProfile.pendingBalance ?? 0) > 0 && (
                      <div className="support-ctx-kv">
                        <span>Köhnə Gözləyən:</span>
                        <strong>{ticket.agencyProfile.pendingBalance?.toFixed(2) ?? '0.00'} AZN</strong>
                      </div>
                    )}
                    <div className="support-ctx-kv">
                      <span>Dondurulmuş:</span>
                      <strong style={{ color: '#b45309' }}>
                        {ticket.agencyProfile.frozenBalance?.toFixed(2) ?? '0.00'} AZN
                      </strong>
                    </div>
                  </div>
                )}

                {/* 5. Bağlı Müştəri-Agentlik Çatı (Oxunuş + Audit Jurnalı + Bloklama) */}
                {ticket.linkedConversation && ticket.requesterType !== 'AGENCY' && (
                  <div className="support-ctx-card">
                    <div className="support-ctx-title" style={{ justifyContent: 'space-between' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <MessageSquare size={14} /> Bağlı Söhbət (Çat)
                      </span>
                      <Badge variant={ticket.linkedConversation.status === 'BLOCKED' ? 'error' : 'success'}>
                        {ticket.linkedConversation.status === 'BLOCKED' ? 'Bloklanıb' : 'Aktiv'}
                      </Badge>
                    </div>
                    <div className="support-ctx-kv">
                      <span>Mesaj sayı:</span>
                      <strong>{ticket.linkedConversation.messagesCount ?? 0} mesaj</strong>
                    </div>
                    {ticket.linkedConversation.lastMessageAt && (
                      <div className="support-ctx-kv">
                        <span>Son mesaj:</span>
                        <strong>{formatAzDateTime(ticket.linkedConversation.lastMessageAt)}</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleToggleLinkedChat}
                      >
                        <Eye size={13} />
                        {showLinkedChat ? 'Çatı Gizlət' : 'Çata Bax (Jurnala yazılır)'}
                      </Button>
                      <Button
                        type="button"
                        variant={ticket.linkedConversation.status === 'BLOCKED' ? 'secondary' : 'danger'}
                        size="sm"
                        isLoading={togglingChatBlock}
                        onClick={handleToggleChatBlock}
                      >
                        <Lock size={13} />
                        {ticket.linkedConversation.status === 'BLOCKED' ? 'Bloku Aç' : 'Blokla'}
                      </Button>
                    </div>

                    {showLinkedChat && (
                      <div style={{ marginTop: 10, borderTop: '1px dashed #cbd5e1', paddingTop: 8 }}>
                        <div style={{ fontSize: '0.7rem', color: '#64748b', marginBottom: 6 }}>
                          Yalnız oxunuş rejimi • Müştəriyə cavab soldakı Bilet cavabında yazılır.
                        </div>
                        {loadingLinkedChat ? (
                          <div style={{ padding: 12, textAlign: 'center' }}>
                            <Spinner size="sm" />
                          </div>
                        ) : linkedChatMessages.length === 0 ? (
                          <div style={{ fontSize: '0.76rem', color: '#94a3b8' }}>Mesaj tapılmadı.</div>
                        ) : (
                          <div style={{ maxHeight: 240, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                            {linkedChatMessages.map((m) => (
                              <div
                                key={m.id}
                                style={{
                                  padding: '6px 8px',
                                  borderRadius: 8,
                                  fontSize: '0.75rem',
                                  background: m.senderRole === 'USER' ? '#eff6ff' : m.senderRole === 'SYSTEM' ? '#f1f5f9' : '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginBottom: 2, fontSize: '0.68rem', color: '#475569' }}>
                                  <span>{m.senderRole === 'USER' ? 'Müştəri' : m.senderRole === 'VENDOR' ? 'Agentlik' : 'Sistem'}</span>
                                  <span>{formatAzDateTime(m.createdAt)}</span>
                                </div>
                                <div style={{ color: '#0f172a', wordBreak: 'break-word' }}>
                                  {m.content || (m.attachments ? '[Fayl / Şəkil əlavəsi]' : '—')}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 6. Əvvəlki Biletlər */}
                <div className="support-ctx-card">
                  <div className="support-ctx-title">
                    Əvvəlki Biletlər ({ticket.previousTickets?.length || 0})
                  </div>
                  {!ticket.previousTickets || ticket.previousTickets.length === 0 ? (
                    <div style={{ fontSize: '0.78rem', color: '#94a3b8' }}>Başqa bilet tapılmadı.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {ticket.previousTickets.map((pt) => (
                        <button
                          key={pt.id}
                          type="button"
                          className="support-prev-ticket-btn"
                          onClick={() => onOpenTicket(pt.id)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem' }}>
                            <strong>{pt.ticketNumber}</strong>
                            <span>{getStatusLabel(pt.status)}</span>
                          </div>
                          <div className="support-prev-subj">{pt.subject}</div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                            {ALL_DEPARTMENTS_MAP[String(pt.department || 'OTHER').toUpperCase()] || pt.department}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
