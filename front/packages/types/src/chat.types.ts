export type ConversationContextType = 'GENERAL' | 'TOUR' | 'HOTEL' | 'BOOKING' | 'CUSTOM_TOUR';
export type MessageSenderRole = 'USER' | 'VENDOR' | 'ADMIN' | 'SYSTEM';
export type ChatMessageType =
  | 'TEXT'
  | 'CONTEXT_CARD'
  | 'SUPPORT_REDIRECT'
  | 'PROMO_OFFER'
  | 'SUPPORT_NUDGE'
  | 'SYSTEM';
export type ConversationStatus = 'ACTIVE' | 'BLOCKED';

export type TicketRequesterType = 'CUSTOMER' | 'AGENCY';
export type TicketTurnOwner = 'SUPPORT' | 'REQUESTER' | 'NONE';
export type TicketMessageVisibility = 'PUBLIC' | 'INTERNAL_NOTE' | 'SUPPORT_AGENCY';
export type TicketRefundStage =
  | 'REQUESTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'PROCESSING'
  | 'COMPLETED'
  | 'REJECTED';

export type CustomerDepartment =
  | 'ORDER_TOUR'
  | 'CANCELLATION_REFUND'
  | 'PAYMENT_CARD'
  | 'AGENCY_COMPLAINT'
  | 'CUSTOM_TOUR_TENDER'
  | 'ACCOUNT_TECHNICAL'
  | 'OTHER';

export type AgencyDepartment =
  | 'FINANCE_PAYOUT'
  | 'TOUR_APPROVAL'
  | 'SUBSCRIPTION_PLAN'
  | 'ORDER_CUSTOMER_ISSUE'
  | 'TENDER_DESK'
  | 'ACCOUNT_TECHNICAL'
  | 'OTHER';

export type TicketDepartment = CustomerDepartment | AgencyDepartment;

export type TicketCategory =
  | TicketDepartment
  | 'REFUND_REQUEST'
  | 'DATE_OR_SEAT_CHANGE'
  | 'COMPLAINT'
  | 'PAYMENT_ISSUE'
  | 'HOTEL_INQUIRY'
  | 'GENERAL_SUPPORT'
  | 'FINANCIAL_DISPUTE'
  | 'TECHNICAL_ISSUE';

export type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export type TicketStatus =
  | 'OPEN'
  | 'IN_PROGRESS'
  | 'ANSWERED'
  | 'CUSTOMER_REPLY'
  | 'AGENCY_REPLY'
  | 'CLOSED'
  | 'WAITING_CUSTOMER'
  | 'WAITING_VENDOR'
  | 'RESOLVED'
  | 'ESCALATED_TO_ADMIN';

export interface PinnedContextMeta {
  type?: 'TOUR' | 'HOTEL' | 'BOOKING' | string;
  id?: string;
  title?: string;
  price?: number;
  date?: string;
  image?: string | null;
  imageUrl?: string | null;
  city?: string;
  stars?: number;
  bookingNumber?: string;
  amount?: number;
  status?: string;
  link?: string | null;
}

export interface Conversation {
  id: string;
  userId: string;
  companyId: string;
  threadScope?: 'DIRECT' | 'CUSTOM_TOUR' | string;
  conversationKey?: string | null;
  contextType: ConversationContextType | string;
  contextTourId?: string | null;
  contextHotelId?: string | null;
  contextBookingId?: string | null;
  contextCustomTourRequestId?: string | null;
  contextCustomTourBidId?: string | null;
  pinnedMeta?: string | null | any; // JSON string or parsed object
  lastContextCardKey?: string | null;
  status: ConversationStatus | string;
  blockedByRole?: string | null;
  blockedById?: string | null;
  blockedAt?: string | null;
  blockedReason?: string | null;
  initiatedByRole?: string;
  lastMessageSenderRole?: string | null;
  lastMessageText?: string | null;
  lastMessage?: string | null;
  lastMessageAt: string;
  lastCustomerMessageAt?: string | null;
  lastVendorReplyAt?: string | null;
  lastUnansweredUserMessageAt?: string | null;
  supportSuggested24hAt?: string | null;
  unreadCountUser: number;
  unreadCountVendor: number;
  contactUnlocked?: boolean;
  isUnansweredByVendor?: boolean;
  isSupportSuggested24h?: boolean;
  deletedByUserAt?: string | null;
  deletedByVendorAt?: string | null;
  createdAt: string;
  updatedAt: string;
  company?: {
    id: string;
    name: string;
    logoUrl?: string | null;
    rating?: number;
    avgChatResponseMinutes?: number | null;
    avgResponseText?: string | null;
  };
  user?: {
    id: string;
    name?: string | null;
    email?: string | null;
    phoneNumber?: string | null;
  };
  sourceTickets?: TicketSummaryRef[];
  _count?: {
    messages?: number;
    sourceTickets?: number;
  };
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole: MessageSenderRole | string;
  messageType?: ChatMessageType | string;
  content: string;
  attachments?: string | null; // JSON string of [{ name, url, type, size }]
  metaJson?: string | null;
  isRead: boolean;
  readAt?: string | null;
  isSystemEvent: boolean;
  createdAt: string;
}

export interface TicketSummaryRef {
  id: string;
  ticketNumber: string;
  subject: string;
  status: TicketStatus | string;
  department?: string;
  createdAt?: string;
  closedAt?: string | null;
}

export interface SupportTicket {
  id: string;
  ticketNumber: string;
  userId: string;
  companyId?: string | null;
  requesterType?: TicketRequesterType | string;
  department?: TicketDepartment | string;
  bookingId?: string | null;
  tourId?: string | null;
  customTourRequestId?: string | null;
  payoutId?: string | null;
  category: TicketCategory | string;
  priority: TicketPriority | string;
  status: TicketStatus | string;
  turnOwner?: TicketTurnOwner | string;
  subject: string;
  description: string;
  attachments?: string | null;
  requestedRefund?: number | null;
  proposedRefund?: number | null;
  proposedByAdminId?: string | null;
  approvedRefund?: number | null;
  refundApprovedById?: string | null;
  refundApprovedAt?: string | null;
  refundStage?: TicketRefundStage | string | null;
  refundStageLabel?: string | null;
  refundProofUrl?: string | null;
  refundProofNote?: string | null;
  refundTransferredAt?: string | null;
  refundBalanceDeducted?: boolean;
  unreadByRequester?: boolean;
  hasUnreadReply?: boolean;
  lastReadByRequesterAt?: string | null;
  rating?: number | null;
  ratingComment?: string | null;
  ratedAt?: string | null;
  assignedAdminId?: string | null;
  assignedAdmin?: {
    id: string;
    name?: string | null;
    email?: string;
    role?: string;
  } | null;
  claimedAt?: string | null;
  firstResponseAt?: string | null;
  firstResponseDueAt?: string | null;
  isOverdue?: boolean;
  overdueHours?: number;
  remainingSlaHours?: number;
  answeredAt?: string | null;
  lastRequesterReplyAt?: string | null;
  autoCloseWarnedAt?: string | null;
  autoClosed?: boolean;
  closedByRole?: string | null;
  parentTicketId?: string | null;
  parentTicket?: TicketSummaryRef | null;
  followUpTickets?: TicketSummaryRef[];
  sourceCustomerTicketId?: string | null;
  sourceCustomerTicket?: TicketSummaryRef | null;
  agencyInquiries?: TicketSummaryRef[];
  mergedIntoTicketId?: string | null;
  mergedIntoTicket?: TicketSummaryRef | null;
  mergedTickets?: TicketSummaryRef[];
  internalNotes?: string | null;
  escalatedToAdmin?: boolean;
  resolutionReason?: string | null;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  company?: {
    id: string;
    name: string;
    phoneNumber?: string | null;
  } | null;
  user?: {
    id: string;
    name?: string | null;
    email: string;
    phoneNumber?: string | null;
  };
  messages?: TicketMessage[];
  messagesCount?: number;
  booking?: {
    id: string;
    type?: 'TOUR' | 'HOTEL' | string;
    title?: string;
    tourTitle?: string;
    tourStartDate?: string | null;
    startDate?: string | null;
    seats?: number;
    passengerName?: string;
    contactNumber?: string;
    totalAmount?: number;
    paidAmount?: number;
    remainingAmount?: number;
    status?: string;
    paymentStatus?: string;
    paymentType?: string;
  } | null;
  cancellationPolicyAnalysis?: {
    daysLeft: number;
    refundPercent: number;
    totalPaid: number;
    recommendedAmount: number;
    policyExplanation: string;
    policyTier: 'FULL_REFUND' | 'PARTIAL_REFUND' | 'NO_REFUND' | string;
  } | null;
  relatedTour?: {
    id: string;
    title: string;
    startDate?: string | null;
    type?: string;
    status?: string;
  } | null;
  relatedBooking?: {
    id: string;
    title?: string;
    tourTitle?: string;
    seats?: number;
    totalAmount?: number;
    status?: string;
  } | null;
  relatedTender?: {
    id?: string;
    requestId?: string;
    requestNumber?: string;
    title?: string;
    status?: string;
  } | null;
  relatedPayout?: {
    id: string;
    amount: number;
    status: string;
    bankAccount?: string;
    payoutDate?: string;
  } | null;
  requesterProfile?: {
    id: string;
    name?: string | null;
    email: string;
    phoneNumber?: string | null;
    role?: string;
    loyaltyPoints?: number;
    createdAt?: string;
  } | null;
  agencyProfile?: {
    id: string;
    name: string;
    email?: string | null;
    phoneNumber?: string | null;
    status?: string;
    availableBalance?: number;
    pendingBalance?: number;
    frozenBalance?: number;
    frozenReason?: string | null;
  } | null;
  departureMeta?: {
    date: string;
    hoursLeft: number;
  } | null;
  previousTickets?: TicketSummaryRef[];
  paymentTransactions?: Array<{
    id: string;
    type: string;
    amount: number;
    commission?: number;
    netAmount?: number;
    status: string;
    createdAt: string;
  }>;
  auditHistory?: Array<{
    id: string;
    action: string;
    performedBy?: string | null;
    oldValues?: string | null;
    newValues?: string | null;
    createdAt: string;
  }>;
  sourceConversationId?: string | null;
  linkedConversation?: {
    id: string;
    threadScope?: string;
    status: string;
    blockedByRole?: string | null;
    blockedReason?: string | null;
    lastMessageText?: string | null;
    lastMessageAt?: string;
    deletedByUserAt?: string | null;
    deletedByVendorAt?: string | null;
    messagesCount?: number;
  } | null;
  attachmentsList?: Array<{ name: string; url: string; size?: number; type?: string }>;
}

export interface SupportStaffMember {
  id: string;
  name?: string | null;
  email: string;
  phoneNumber?: string | null;
  role: 'SuperAdmin' | 'SupportLead' | 'SupportAgent' | string;
  status: string;
  supportDepartments?: string | null;
  supportDepartmentsList?: string[];
  refundApprovalLimit?: number | null;
  lastLoginAt?: string | null;
  createdAt?: string;
}

export interface SupportSettingConfig {
  id: string;
  urgentSlaHours: number;
  highSlaHours: number;
  mediumSlaHours: number;
  lowSlaHours: number;
  autoWarnDays: number;
  autoCloseDays: number;
  autoUrgentBeforeDepartureHours: number;
  departmentsConfig?: {
    customer: Array<{ key: string; label: string; active: boolean }>;
    agency: Array<{ key: string; label: string; active: boolean }>;
  };
}

export interface SupportCannedResponseItem {
  id: string;
  title: string;
  shortcut?: string | null;
  content: string;
  department?: string | null;
  createdAt: string;
}

export interface SupportReportData {
  scope: 'PERSONAL' | 'ALL' | string;
  summary: {
    totalTickets: number;
    respondedCount: number;
    avgFirstResponseMinutes: number;
    slaComplianceRate: number;
    overdueOpenCount: number;
    ratedCount: number;
    avgRating: number | null;
  };
  agentRatings: Array<{
    staffId: string;
    name: string;
    role: string;
    assignedCount: number;
    closedCount: number;
    ratedCount: number;
    avgRating: number | null;
    avgFirstResponseMinutes: number;
  }>;
  topComplainedAgencies: Array<{
    companyId: string;
    companyName: string;
    status: string;
    frozenBalance: number;
    totalCustomerTickets: number;
    complaintTickets: number;
    refundTickets: number;
    totalApprovedRefund: number;
  }>;
}

export interface VendorTicketContext {
  tours: Array<{
    id: string;
    title: string;
    startDate?: string | null;
    type?: string;
    status?: string;
  }>;
  bookings: Array<{
    id: string;
    tourTitle: string;
    seats?: number;
    totalAmount: number;
    status: string;
    bookingDate?: string;
  }>;
  tenders: Array<{
    requestId: string;
    requestNumber: string;
    title: string;
    requestStatus: string;
    bidNumber?: string;
    offeredPrice?: number;
    bidStatus?: string;
  }>;
  payouts: Array<{
    id: string;
    amount: number;
    bankAccount: string;
    status: string;
    payoutDate: string;
  }>;
}

export interface TicketMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderRole: MessageSenderRole | string;
  message: string;
  attachments?: string | null;
  isInternalNote: boolean;
  visibility?: TicketMessageVisibility | string;
  sender?: {
    id: string;
    name: string;
    role?: string;
    roleLabel?: string;
  } | null;
  attachmentsList?: Array<{ name: string; url: string; size?: number; type?: string }>;
  createdAt: string;
}

export interface CannedResponse {
  id: string;
  companyId: string;
  title: string;
  shortcut: string;
  content: string;
  category?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StartConversationPayload {
  userId?: string;
  companyId: string;
  contextType?: ConversationContextType | string;
  contextTourId?: string;
  contextHotelId?: string;
  contextBookingId?: string;
  contextCustomTourRequestId?: string;
  contextCustomTourBidId?: string;
}

export interface SendChatMessagePayload {
  content?: string;
  attachments?: Array<{ name: string; url: string; type?: string; size?: number }>;
  senderId?: string;
  senderRole?: string;
  messageType?: ChatMessageType | string;
  metaJson?: any;
  contextType?: ConversationContextType | string;
  contextTourId?: string;
  contextHotelId?: string;
  contextBookingId?: string;
}

export interface CreateTicketPayload {
  companyId?: string;
  bookingId?: string;
  tourId?: string;
  customTourRequestId?: string;
  payoutId?: string;
  sourceConversationId?: string;
  requesterType?: TicketRequesterType;
  department?: TicketDepartment | string;
  category?: TicketCategory | string;
  priority?: TicketPriority | string;
  subject: string;
  description: string;
  requestedRefund?: number;
  attachments?: Array<{ name: string; url: string; size?: number; type?: string }>;
  parentTicketId?: string;
}

export interface ReplyTicketPayload {
  message: string;
  isInternalNote?: boolean;
  visibility?: TicketMessageVisibility;
  attachments?: Array<{ name: string; url: string; size?: number; type?: string }>;
  senderId?: string;
  senderRole?: string;
}

export interface UpdateTicketPayload {
  status?: TicketStatus | string;
  priority?: TicketPriority | string;
  assignedAdminId?: string;
  approvedRefund?: number;
  refundStage?: TicketRefundStage | string;
  internalNotes?: string;
  resolutionReason?: string;
}

