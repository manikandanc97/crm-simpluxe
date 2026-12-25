import {
  MilestoneStatus,
  Prisma,
  ProjectStatus,
  ProjectTaxBasis,
} from "@prisma/client";
import type { DerivedProjectPaymentStatus } from "@/lib/server/crm/project-financials";
import { ApiError } from "@/lib/server/http";
import { decryptField } from "@/lib/server/encryption";

export const Decimal = Prisma.Decimal;

export const ALLOWED_PROJECT_TRANSITIONS: Record<ProjectStatus, ReadonlySet<ProjectStatus>> = {
  [ProjectStatus.NOT_STARTED]: new Set([
    ProjectStatus.IN_PROGRESS,
    ProjectStatus.CLIENT_REVIEW,
    ProjectStatus.ON_HOLD,
    ProjectStatus.COMPLETED,
    ProjectStatus.CANCELLED,
  ]),
  [ProjectStatus.IN_PROGRESS]: new Set([
    ProjectStatus.CLIENT_REVIEW,
    ProjectStatus.ON_HOLD,
    ProjectStatus.COMPLETED,
    ProjectStatus.CANCELLED,
  ]),
  [ProjectStatus.CLIENT_REVIEW]: new Set([
    ProjectStatus.IN_PROGRESS,
    ProjectStatus.ON_HOLD,
    ProjectStatus.COMPLETED,
    ProjectStatus.CANCELLED,
  ]),
  [ProjectStatus.ON_HOLD]: new Set([
    ProjectStatus.NOT_STARTED,
    ProjectStatus.IN_PROGRESS,
    ProjectStatus.CLIENT_REVIEW,
    ProjectStatus.COMPLETED,
    ProjectStatus.CANCELLED,
  ]),
  [ProjectStatus.COMPLETED]: new Set([
    ProjectStatus.IN_PROGRESS,
    ProjectStatus.CLIENT_REVIEW,
    ProjectStatus.CLOSED,
  ]),
  [ProjectStatus.CLOSED]: new Set([]),
  [ProjectStatus.CANCELLED]: new Set([ProjectStatus.NOT_STARTED]),
};

export const ALLOWED_MILESTONE_TRANSITIONS: Record<
  MilestoneStatus,
  ReadonlySet<MilestoneStatus>
> = {
  [MilestoneStatus.PENDING]: new Set([
    MilestoneStatus.IN_PROGRESS,
    MilestoneStatus.BLOCKED,
    MilestoneStatus.COMPLETED,
  ]),
  [MilestoneStatus.IN_PROGRESS]: new Set([
    MilestoneStatus.PENDING,
    MilestoneStatus.BLOCKED,
    MilestoneStatus.COMPLETED,
  ]),
  [MilestoneStatus.BLOCKED]: new Set([
    MilestoneStatus.PENDING,
    MilestoneStatus.IN_PROGRESS,
    MilestoneStatus.COMPLETED,
  ]),
  [MilestoneStatus.COMPLETED]: new Set([
    MilestoneStatus.PENDING,
    MilestoneStatus.IN_PROGRESS,
  ]),
};

export interface EnsureProjectForWonDealInput {
  tenantId: string;
  dealId: string;
  userId?: string | null;
  companyId?: string | null;
  customerId?: string | null;
  ownerId?: string | null;
  name: string;
  description?: string | null;
  contractValue: Prisma.Decimal | string | number;
  quotationId?: string | null;
  preferQuotationAmount?: boolean;
  currency?: string;
  taxBasis?: ProjectTaxBasis;
  sourcePath?: string;
}

export interface CreateProjectInput {
  dealId: string;
  companyId?: string | null;
  customerId?: string | null;
  ownerId?: string | null;
  name: string;
  description?: string | null;
  contractValue?: Prisma.Decimal | string | number;
  taxBasis?: ProjectTaxBasis;
  currency?: string;
  startDate?: Date | string | null;
  deadline?: Date | string | null;
}

export interface UpdateProjectInput {
  companyId?: string | null;
  customerId?: string | null;
  ownerId?: string | null;
  name?: string;
  description?: string | null;
  contractValue?: Prisma.Decimal | string | number;
  taxBasis?: ProjectTaxBasis;
  currency?: string;
  startDate?: Date | string | null;
  deadline?: Date | string | null;
  deliveredAt?: Date | string | null;
}

export interface ReopenProjectInput {
  reason: string;
  targetStatus?: ProjectStatus;
}

export interface ProjectRelationValidationInput {
  dealId?: string | null;
  companyId?: string | null;
  customerId?: string | null;
  ownerId?: string | null;
}

export interface ResolveProjectLinkInput {
  projectId?: string | null;
  dealId?: string | null;
  customerId?: string | null;
  companyId?: string | null;
  autoLinkFromDeal?: boolean;
}

export interface ResolveProjectLinkResult {
  projectId: string | null;
  dealId: string | null;
  autoLinked: boolean;
}

export interface ListProjectsQueryInput {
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

export interface CreateMilestoneInput {
  title: string;
  description?: string | null;
  amount?: Prisma.Decimal | string | number;
  dueDate?: Date | string | null;
  status?: MilestoneStatus;
  sortOrder?: number;
}

export interface UpdateMilestoneInput {
  title?: string;
  description?: string | null;
  amount?: Prisma.Decimal | string | number;
  dueDate?: Date | string | null;
  status?: MilestoneStatus;
  sortOrder?: number;
}

export function decryptProjectRelations<
  T extends {
    company?: { id: string; name: string } | null;
    customer?: { id: string; name: string; email?: string | null } | null;
    owner?: { id: string; name?: string | null; email?: string | null } | null;
  },
>(project: T): T {
  return {
    ...project,
    ...(project.company !== undefined
      ? {
          company: project.company
            ? {
                ...project.company,
                name: decryptField(project.company.name) || "",
              }
            : null,
        }
      : {}),
    ...(project.customer !== undefined
      ? {
          customer: project.customer
            ? {
                ...project.customer,
                name: decryptField(project.customer.name) || "",
                ...(project.customer.email !== undefined
                  ? { email: decryptField(project.customer.email) }
                  : {}),
              }
            : null,
        }
      : {}),
    ...(project.owner !== undefined
      ? {
          owner: project.owner
            ? {
                ...project.owner,
                ...(project.owner.name !== undefined
                  ? { name: decryptField(project.owner.name) }
                  : {}),
                ...(project.owner.email !== undefined
                  ? { email: decryptField(project.owner.email) }
                  : {}),
              }
            : null,
        }
      : {}),
  };
}

export function asMoney(
  value: Prisma.Decimal | string | number | null | undefined
): Prisma.Decimal {
  if (value === null || value === undefined) return new Decimal(0);
  try {
    const d = new Decimal(value);
    if (!d.isFinite() || d.lt(0)) {
      throw new ApiError(400, "Monetary amount must be a non-negative finite number.");
    }
    return d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, "Invalid monetary amount.");
  }
}

export function parseOptionalDate(
  value: Date | string | null | undefined
): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid date value.");
  }
  return date;
}

export function compareDecimalString(
  a: string | null,
  b: string | null,
  dir: 1 | -1
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  const diff = new Decimal(a).comparedTo(new Decimal(b));
  return diff * dir;
}

export function serializeMoney(
  value: Prisma.Decimal | string | number | null | undefined
): string {
  if (value === null || value === undefined) return "0.00";
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function serializeMilestone<
  T extends {
    id: string;
    tenantId: string;
    projectId: string;
    title: string;
    description: string | null;
    amount: Prisma.Decimal | string | number;
    dueDate: Date | null;
    status: MilestoneStatus;
    sortOrder: number;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
>(milestone: T) {
  return {
    ...milestone,
    amount: serializeMoney(milestone.amount),
    dueDate: milestone.dueDate ? milestone.dueDate.toISOString() : null,
    completedAt: milestone.completedAt ? milestone.completedAt.toISOString() : null,
    createdAt: milestone.createdAt.toISOString(),
    updatedAt: milestone.updatedAt.toISOString(),
  };
}

export function serializeProject<
  T extends {
    contractValue: Prisma.Decimal | string | number;
    startDate: Date | null;
    deadline: Date | null;
    deliveredAt: Date | null;
    completedAt: Date | null;
    closedAt: Date | null;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    milestones?: Array<{
      id: string;
      tenantId: string;
      projectId: string;
      title: string;
      description: string | null;
      amount: Prisma.Decimal | string | number;
      dueDate: Date | null;
      status: MilestoneStatus;
      sortOrder: number;
      completedAt: Date | null;
      createdAt: Date;
      updatedAt: Date;
    }>;
  },
>(project: T) {
  return {
    ...project,
    contractValue: serializeMoney(project.contractValue),
    startDate: project.startDate ? project.startDate.toISOString() : null,
    deadline: project.deadline ? project.deadline.toISOString() : null,
    deliveredAt: project.deliveredAt ? project.deliveredAt.toISOString() : null,
    completedAt: project.completedAt ? project.completedAt.toISOString() : null,
    closedAt: project.closedAt ? project.closedAt.toISOString() : null,
    deletedAt: project.deletedAt ? project.deletedAt.toISOString() : null,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    ...(project.milestones
      ? { milestones: project.milestones.map((m) => serializeMilestone(m)) }
      : {}),
  };
}

export async function lockProjectRow(
  tx: Prisma.TransactionClient,
  tenantId: string,
  projectId: string
): Promise<{ id: string; status: ProjectStatus; deletedAt: Date | null } | null> {
  const rows = await tx.$queryRaw<
    Array<{ id: string; status: ProjectStatus; deletedAt: Date | null }>
  >`
    SELECT "id", "status", "deletedAt"
    FROM "Project"
    WHERE "id" = ${projectId} AND "tenantId" = ${tenantId}
    FOR UPDATE
  `;
  return rows[0] ?? null;
}

export async function assertProjectRelationsBelongToTenant(
  tx: Prisma.TransactionClient,
  tenantId: string,
  relations: ProjectRelationValidationInput
): Promise<void> {
  const [deal, company, customer, ownerMembership] = await Promise.all([
    relations.dealId
      ? tx.deal.findFirst({
          where: { id: relations.dealId, tenantId },
          select: { id: true },
        })
      : null,
    relations.companyId
      ? tx.company.findFirst({
          where: { id: relations.companyId, tenantId },
          select: { id: true },
        })
      : null,
    relations.customerId
      ? tx.customer.findFirst({
          where: { id: relations.customerId, tenantId },
          select: { id: true },
        })
      : null,
    relations.ownerId
      ? tx.tenantUser.findFirst({
          where: {
            tenantId,
            userId: relations.ownerId,
            status: "ACTIVE",
          },
          select: { id: true },
        })
      : null,
  ]);

  if (relations.dealId && !deal) {
    throw new ApiError(404, "Deal not found in organization or access denied.");
  }
  if (relations.companyId && !company) {
    throw new ApiError(404, "Company not found in organization or access denied.");
  }
  if (relations.customerId && !customer) {
    throw new ApiError(404, "Customer not found in organization or access denied.");
  }
  if (relations.ownerId && !ownerMembership) {
    throw new ApiError(400, "Project owner must be an active member of this organization.");
  }
}

/**
 * Prevents financial mutations (invoice edits/deletes/links, payment records/reversals)
 * from silently invalidating a CLOSED project. Locks the Project row FOR UPDATE.
 */
export async function assertProjectNotClosedForFinancialMutation(
  tx: Prisma.TransactionClient,
  tenantId: string,
  projectId: string | null | undefined,
  actionDescription: string
): Promise<void> {
  if (!projectId) return;

  const locked = await lockProjectRow(tx, tenantId, projectId);
  if (!locked) {
    throw new ApiError(404, "Linked project not found in organization.");
  }
  if (locked.status === ProjectStatus.CLOSED) {
    throw new ApiError(
      409,
      `Cannot ${actionDescription} for a CLOSED project. An authorized reopen workflow is required first.`,
      "PROJECT_CLOSED"
    );
  }
}

/**
 * Validates project/deal/customer/company consistency for Invoices and Tasks.
 * - If `projectId` is explicitly provided, verifies tenant ownership and rejects conflicts.
 * - If `projectId` is `undefined` (omitted) and `dealId` is provided with `autoLinkFromDeal: true`,
 *   automatically links to the deal's non-deleted project if compatible.
 * - If `projectId` is explicitly `null`, preserves the explicit unlink without auto-linking.
 */
export async function resolveAndValidateProjectLink(
  tx: Prisma.TransactionClient,
  tenantId: string,
  input: ResolveProjectLinkInput
): Promise<ResolveProjectLinkResult> {
  const { projectId, dealId, customerId, companyId, autoLinkFromDeal = true } = input;

  const assertCompatibility = (project: {
    id: string;
    dealId: string;
    customerId: string | null;
    companyId: string | null;
  }) => {
    if (dealId && project.dealId !== dealId) {
      throw new ApiError(
        409,
        "Linked project does not match the specified deal.",
        "CONFLICTING_PROJECT_DEAL"
      );
    }
    if (customerId && project.customerId && project.customerId !== customerId) {
      throw new ApiError(
        409,
        "Linked project belongs to a different customer.",
        "CONFLICTING_PROJECT_CUSTOMER"
      );
    }
    if (companyId && project.companyId && project.companyId !== companyId) {
      throw new ApiError(
        409,
        "Linked project belongs to a different company.",
        "CONFLICTING_PROJECT_COMPANY"
      );
    }
  };

  if (projectId) {
    const project = await tx.project.findFirst({
      where: { id: projectId, tenantId, deletedAt: null },
      select: { id: true, dealId: true, customerId: true, companyId: true },
    });
    if (!project) {
      throw new ApiError(
        404,
        "Project not found in organization or access denied."
      );
    }
    assertCompatibility(project);
    return {
      projectId: project.id,
      dealId: dealId ?? project.dealId,
      autoLinked: false,
    };
  }

  if (projectId === null) {
    return { projectId: null, dealId: dealId ?? null, autoLinked: false };
  }

  if (autoLinkFromDeal && dealId) {
    const projectForDeal = await tx.project.findFirst({
      where: { dealId, tenantId, deletedAt: null },
      select: { id: true, dealId: true, customerId: true, companyId: true },
    });
    if (projectForDeal) {
      assertCompatibility(projectForDeal);
      return {
        projectId: projectForDeal.id,
        dealId,
        autoLinked: true,
      };
    }
  }

  return { projectId: null, dealId: dealId ?? null, autoLinked: false };
}
