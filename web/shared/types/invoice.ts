/**
 * @file shared/types/invoice.ts
 * Canonical domain types for enterprise invoices, items, and payments.
 * Synchronized with backend Prisma schema and NestJS InvoicesController contracts.
 */

export type InvoiceStatus =
  | "DRAFT"
  | "SENT"
  | "VIEWED"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "CANCELLED"
  | "VOID"
  | "REFUNDED";

export interface InvoiceItemType {
  id?: string;
  invoiceId?: string;
  productId?: string | null;
  name: string;
  description?: string | null;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  discountType?: "PERCENTAGE" | "FIXED" | null;
  discountValue?: number | null;
  discountAmount?: number;
  taxRate?: number;
  taxAmount?: number;
  lineTotal?: number;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoicePaymentType {
  id: string;
  invoiceId: string;
  paymentNumber?: string;
  amount: number;
  currency?: string;
  paymentMethod: string;
  paymentDate?: string;
  referenceNumber?: string | null;
  notes?: string | null;
  status: "SUCCESS" | "PENDING" | "FAILED";
  createdAt?: string;
  updatedAt?: string;
}

export interface InvoiceTimelineEventType {
  id: string;
  action: string;
  description?: string;
  createdAt: string;
  userId?: string;
  metadata?: Record<string, unknown>;
}

export type InvoicePaymentStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE";

export interface InvoiceBranding {
  name: string;
  logo?: string | null;
  address?: string | null;
  gstin?: string | null;
  pan?: string | null;
  accent?: string | null;
  template?: "modern" | "classic" | "compact";
  showCompanyLogo?: boolean;
  showCompanyAddress?: boolean;
  showGSTIN?: boolean;
  filenamePrefix?: string;
}

export interface InvoiceType {
  id: string;
  tenantId?: string;
  customerId?: string | null;
  companyId?: string | null;
  dealId?: string | null;
  projectId?: string | null;
  quotationId?: string | null;
  invoiceNumber?: string | null;
  invoiceDate: string;
  dueDate?: string | null;
  currency: string;
  paymentTerms?: string | null;
  status: InvoiceStatus | string;
  lifecycleStatus?: string;
  paymentStatus?: InvoicePaymentStatus | null;

  // Financial values
  amount?: number;
  subtotal: number;
  discountType?: "PERCENTAGE" | "FIXED" | null;
  discountValue?: number | null;
  discountAmount?: number;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  otherTaxAmount?: number;
  roundOff?: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  totalAmountFormatted?: string;
  paidAmountFormatted?: string;
  balanceAmountFormatted?: string;

  // Metadata & addresses
  notes?: string | null;
  termsAndConditions?: string | null;
  customerBillingAddress?: Record<string, unknown> | null;
  orgBillingAddress?: Record<string, unknown> | null;
  pdfUrl?: string | null;

  // Lifecycle
  createdById?: string | null;
  sentAt?: string | null;
  viewedAt?: string | null;
  paidAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;

  // Relations
  customer?: {
    id: string;
    name: string;
    company?: string | null;
    email?: string | null;
  } | null;
  company?: {
    id: string;
    name: string;
    phone?: string | null;
  } | null;
  deal?: {
    id: string;
    name?: string;
    title?: string;
  } | null;
  project?: {
    id: string;
    name: string;
  } | null;
  quotation?: {
    id: string;
    quoteNumber?: string | null;
  } | null;
  items?: InvoiceItemType[];
  payments?: InvoicePaymentType[];
  paymentsCount?: number;
  allocationsCount?: number;
  timelineEvents?: InvoiceTimelineEventType[];
  branding?: InvoiceBranding | null;
  issuedAt?: string | null;
  verificationQrUrl?: string | null;
  integrityHash?: string | null;
}

export interface InvoicesSummaryStats {
  totalInvoiced: number;
  totalInvoicedFormatted: string;
  totalPaid: number;
  totalPaidFormatted: string;
  collectedRevenue?: number;
  collectedRevenueFormatted?: string;
  totalPending: number;
  totalPendingFormatted: string;
  totalOverdue: number;
  totalOverdueFormatted: string;
  totalOutstanding?: number;
  totalOutstandingFormatted?: string;
  paidCount: number;
  pendingCount: number;
  overdueCount: number;
  outstandingCount?: number;
  totalCount: number;
}

export interface InvoicesListResponse {
  success: boolean;
  stats?: InvoicesSummaryStats;
  invoices: InvoiceType[];
  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  currency?: string;
}
