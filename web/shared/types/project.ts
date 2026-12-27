export type ProjectStatus =
  | "NOT_STARTED"
  | "IN_PROGRESS"
  | "CLIENT_REVIEW"
  | "ON_HOLD"
  | "COMPLETED"
  | "CLOSED"
  | "CANCELLED";

export type ProjectTaxBasis =
  | "UNSPECIFIED"
  | "EXCLUSIVE_OF_TAX"
  | "INCLUSIVE_OF_TAX";

export type MilestoneStatus =
  | "PENDING"
  | "IN_PROGRESS"
  | "BLOCKED"
  | "COMPLETED";

export type DerivedProjectPaymentStatus =
  | "UNSPECIFIED_TAX_BASIS"
  | "UNBILLED"
  | "PENDING"
  | "PARTIALLY_PAID"
  | "PAID";

export interface ProjectFinancialSummary {
  currency: string;
  taxBasis: ProjectTaxBasis;
  contractValue: string;
  invoicedTaxableAmount: string;
  invoicedTaxAmount: string;
  invoicedTotalAmount: string;
  basisInvoicedAmount: string | null;
  draftInvoicedAmount: string;
  receivedAmount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  invoiceAllocatedAmount: string;
  invoiceUnallocatedAmount: string;
  scheduleAllocatedAmount: string;
  scheduleUnallocatedAmount: string;
  excludedPaymentsAmount: string;
  outstandingAmount: string;
  unbilledAmount: string | null;
  remainingContractAmount: string | null;
  paymentStatus: DerivedProjectPaymentStatus;
  taxBasisAmbiguous: boolean;
  isSettled: boolean;
  issuedInvoiceCount: number;
  draftInvoiceCount: number;
  outstandingInvoiceCount: number;
  warnings: string[];
}

export interface ProjectMilestone {
  id: string;
  tenantId: string;
  projectId: string;
  title: string;
  description: string | null;
  amount: string | null;
  dueDate: string | null;
  status: MilestoneStatus;
  sortOrder: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectActivityEvent {
  id: string;
  action: string;
  description: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export type ProjectPaymentStatus = "SUCCESS" | "PENDING" | "FAILED" | "REFUNDED";
export type ProjectPaymentType = "ADVANCE" | "PARTIAL" | "MILESTONE" | "FINAL" | "OTHER";
export interface ProjectReceipt {
  id: string;
  updatedAt: string;
  canEdit?: boolean;
  paymentNumber: string;
  projectId: string | null;
  invoiceId: string | null;
  paymentType: ProjectPaymentType | null;
  amount: string;
  currency: string;
  paymentMethod: string;
  paymentDate: string;
  referenceNumber: string | null;
  notes: string | null;
  status: ProjectPaymentStatus;
  reversedAt: string | null;
  reversalReason: string | null;
  reversedById: string | null;
  createdBy?: { id: string; name: string | null } | null;
  reversedBy?: { id: string; name: string | null } | null;
  allocations: Array<{ id: string; invoiceId: string | null; scheduleId: string | null; amount: string }>;
}
export interface ProjectPaymentSchedule {
  id: string;
  projectId: string;
  milestoneId: string | null;
  name: string;
  amount: string;
  currency: string;
  dueDate: string | null;
  status: "SCHEDULED" | "CANCELLED";
  paymentStatus: "UPCOMING" | "OVERDUE" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
  paidAmount: string;
  remainingAmount: string;
  notes: string | null;
}

export interface ProjectRecord {
  id: string;
  tenantId: string;
  dealId: string;
  companyId: string | null;
  customerId: string | null;
  ownerId: string | null;
  name: string;
  description: string | null;
  contractValue: string | null;
  taxBasis: ProjectTaxBasis;
  currency: string;
  status: ProjectStatus;
  startDate: string | null;
  deadline: string | null;
  deliveredAt: string | null;
  completedAt: string | null;
  closedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deal?: {
    id: string;
    name: string;
    stage: string;
    lead?: { id: string; serviceRequired?: string | null } | null;
  } | null;
  company?: { id: string; name: string } | null;
  customer?: { id: string; name: string; email?: string | null } | null;
  owner?: { id: string; name: string | null; email?: string | null } | null;
  _count?: { milestones: number; tasks: number; invoices: number };
  milestones?: ProjectMilestone[];
  canViewFinancials?: boolean;
  financials: ProjectFinancialSummary | null;
}

export interface ProjectsListSummary {
  currency: string;
  totalProjects: number;
  activeProjects: number;
  totalContractValue: string | null;
  totalInvoicedAmount: string | null;
  totalReceivedAmount: string | null;
  totalOutstandingAmount: string | null;
  totalUnbilledAmount: string | null;
  totalRemainingAmount?: string | null;
  taxBasisAmbiguousCount: number;
  statusCounts: Record<ProjectStatus, number>;
  paymentStatusCounts: Record<DerivedProjectPaymentStatus, number> | null;
}

export interface ProjectsListResponse {
  success: boolean;
  projects: ProjectRecord[];
  canViewFinancials: boolean;
  summary: ProjectsListSummary;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ListProjectsParams {
  page?: number;
  limit?: number;
  search?: string;
  status?: ProjectStatus | "ALL";
  paymentStatus?: DerivedProjectPaymentStatus | "ALL";
  taxBasis?: ProjectTaxBasis | "ALL";
  ownerId?: string;
  companyId?: string;
  customerId?: string;
  dealId?: string;
  sortBy?:
    | "createdAt"
    | "updatedAt"
    | "name"
    | "status"
    | "deadline"
    | "startDate"
    | "contractValue"
    | "receivedAmount"
    | "outstandingAmount"
    | "unbilledAmount"
    | "invoicedTotalAmount";
  sortOrder?: "asc" | "desc";
}

export interface CreateProjectPayload {
  dealId: string;
  companyId?: string | null;
  customerId?: string | null;
  ownerId?: string | null;
  name: string;
  description?: string | null;
  contractValue?: number | string;
  taxBasis?: ProjectTaxBasis;
  currency?: string;
  startDate?: string | null;
  deadline?: string | null;
}

export interface UpdateProjectPayload {
  companyId?: string | null;
  customerId?: string | null;
  ownerId?: string | null;
  name?: string;
  description?: string | null;
  contractValue?: number | string;
  taxBasis?: ProjectTaxBasis;
  currency?: string;
  startDate?: string | null;
  deadline?: string | null;
  deliveredAt?: string | null;
}

export interface CreateMilestonePayload {
  title: string;
  description?: string | null;
  amount?: number | string;
  dueDate?: string | null;
  status?: MilestoneStatus;
  sortOrder?: number;
}

export interface UpdateMilestonePayload {
  title?: string;
  description?: string | null;
  amount?: number | string;
  dueDate?: string | null;
  status?: MilestoneStatus;
  sortOrder?: number;
}
