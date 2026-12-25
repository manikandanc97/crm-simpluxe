import crypto from "node:crypto";
import {
  MilestoneStatus,
  Prisma,
  ProjectStatus,
  ProjectTaxBasis,
} from "@prisma/client";
import type { AuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  getEffectiveModuleScope,
  hasPermission,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "@/lib/server/auth/permissions";
import {
  computeProjectFinancials,
  type DerivedProjectPaymentStatus,
  getProjectFinancialSummaryForTenant,
  type ProjectFinancialSummary,
} from "@/lib/server/crm/project-financials";
import {
  formatProjectDescriptionFromQuotation,
  formatProjectDescriptionFromStructuredQuotation,
  type QuotationSnapshotItem,
  selectActiveQuotation,
} from "@/lib/server/crm/lifecycle-rules";
import { isStructuredQuotationPayload } from "@/shared/validations/quotation";
import type { QuotationProjectItem } from "@/shared/types/quotation";
import { ApiError } from "@/lib/server/http";
import { decryptField } from "@/lib/server/encryption";
import prisma from "@/lib/server/prisma";

function decryptProjectRelations<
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

const Decimal = Prisma.Decimal;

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

function asMoney(value: Prisma.Decimal | string | number | null | undefined): Prisma.Decimal {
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

function parseOptionalDate(value: Date | string | null | undefined): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new ApiError(400, "Invalid date value.");
  }
  return date;
}

async function lockProjectRow(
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
 * Idempotently creates a Project for a WON Deal inside an existing transaction.
 * Uses PostgreSQL `ON CONFLICT ("dealId") DO NOTHING` so concurrent WON transitions
 * never abort the transaction or create duplicate projects.
 */
export async function ensureProjectForWonDeal(
  tx: Prisma.TransactionClient,
  input: EnsureProjectForWonDealInput
): Promise<{ project: { id: string; dealId: string; status: ProjectStatus }; created: boolean }> {
  await assertProjectRelationsBelongToTenant(tx, input.tenantId, {
    dealId: input.dealId,
    companyId: input.companyId,
    customerId: input.customerId,
    ownerId: input.ownerId,
  });

  const existingBefore = await tx.project.findFirst({
    where: { dealId: input.dealId, tenantId: input.tenantId },
    select: { id: true, dealId: true, status: true },
  });
  if (existingBefore) {
    return { project: existingBefore, created: false };
  }

  let currency = input.currency?.trim().toUpperCase();
  if (!currency) {
    const tenant = await tx.tenant.findUnique({
      where: { id: input.tenantId },
      select: { currency: true },
    });
    currency = tenant?.currency || "INR";
  }

  // Look up final accepted or latest active quotation for this Deal.
  // For multi-project quotations, Project 2+ Deals are linked via TimelineEvent metadata
  // and matched by stable dealId / quotationProjectId inside Quotation.items (v2).
  let dealQuotations = await tx.quotation.findMany({
    where: { dealId: input.dealId, tenantId: input.tenantId, deletedAt: null },
    select: {
      id: true,
      quoteNumber: true,
      status: true,
      amount: true,
      discount: true,
      tax: true,
      projectTitle: true,
      projectDescription: true,
      items: true,
      customerId: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  const linkEvents = await tx.timelineEvent.findMany({
    where: {
      tenantId: input.tenantId,
      dealId: input.dealId,
      action: { in: ["DEAL_AUTO_CREATED", "QUOTATION_PROJECT_LINKED", "QUOTATION_CREATED", "QUOTATION_REVISED"] },
    },
    orderBy: { createdAt: "desc" },
    take: 25,
    select: { metadata: true },
  });
  const linkedQuotationIds = Array.from(
    new Set(
      linkEvents
        .map((e) => (e.metadata as { quotationId?: unknown } | null)?.quotationId)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  ).filter((id) => !dealQuotations.some((q) => q.id === id));

  if (linkedQuotationIds.length > 0) {
    const extraQuotations = await tx.quotation.findMany({
      where: { id: { in: linkedQuotationIds }, tenantId: input.tenantId, deletedAt: null },
      select: {
        id: true,
        quoteNumber: true,
        status: true,
        amount: true,
        discount: true,
        tax: true,
        projectTitle: true,
        projectDescription: true,
        items: true,
        customerId: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    dealQuotations = [...dealQuotations, ...extraQuotations];
  }

  const finalQuotation = selectActiveQuotation(
    dealQuotations.map((q) => ({ ...q, amount: q.amount.toString() })),
    input.quotationId
  );

  const decryptedTitle = finalQuotation?.projectTitle ? decryptField(finalQuotation.projectTitle)?.trim() : null;
  const decryptedDesc = finalQuotation?.projectDescription ? decryptField(finalQuotation.projectDescription) : null;
  const structuredPayload = finalQuotation && isStructuredQuotationPayload(finalQuotation.items)
    ? finalQuotation.items
    : null;
  const matchedStructuredProject: QuotationProjectItem | null = structuredPayload
    ? structuredPayload.projects.find((p) => p.dealId === input.dealId) ??
      (structuredPayload.projects.length === 1 ? structuredPayload.projects[0] : null)
    : null;
  const snapshotItems = Array.isArray(finalQuotation?.items)
    ? (finalQuotation.items as unknown as QuotationSnapshotItem[])
    : null;

  const isMultiProject = Boolean(structuredPayload && structuredPayload.projects.length > 1);
  const quotationAuthoritativeAmount = matchedStructuredProject
    ? (matchedStructuredProject.finalAmount ?? matchedStructuredProject.amount)
    : finalQuotation?.amount;

  const contractValue = finalQuotation && quotationAuthoritativeAmount !== undefined && input.preferQuotationAmount
    ? asMoney(quotationAuthoritativeAmount)
    : asMoney(input.contractValue);
  const taxBasis = input.taxBasis ?? ProjectTaxBasis.EXCLUSIVE_OF_TAX;
  const projectName = matchedStructuredProject?.name?.trim() || decryptedTitle || input.name.trim() || "Untitled Project";
  const projectDescription = matchedStructuredProject
    ? formatProjectDescriptionFromStructuredQuotation(
        matchedStructuredProject,
        structuredPayload?.commonScope,
        isMultiProject ? "Common Scope" : "Additional Scope"
      )
    : finalQuotation
      ? formatProjectDescriptionFromQuotation(decryptedDesc, snapshotItems, input.description)
      : (input.description ?? null);
  const customerId = input.customerId ?? finalQuotation?.customerId ?? null;
  const candidateId = crypto.randomUUID();

  const insertedRows = await tx.$queryRaw<
    Array<{ id: string; dealId: string; status: ProjectStatus }>
  >`
    INSERT INTO "Project" (
      "id",
      "tenantId",
      "dealId",
      "companyId",
      "customerId",
      "ownerId",
      "name",
      "description",
      "contractValue",
      "taxBasis",
      "currency",
      "status",
      "createdAt",
      "updatedAt"
    )
    VALUES (
      ${candidateId},
      ${input.tenantId},
      ${input.dealId},
      ${input.companyId ?? null},
      ${customerId},
      ${input.ownerId ?? null},
      ${projectName},
      ${projectDescription},
      ${contractValue},
      ${taxBasis}::"public"."ProjectTaxBasis",
      ${currency},
      'NOT_STARTED'::"public"."ProjectStatus",
      NOW(),
      NOW()
    )
    ON CONFLICT ("dealId") DO NOTHING
    RETURNING "id", "dealId", "status"
  `;

  if (insertedRows.length > 0) {
    const createdProject = insertedRows[0];
    await tx.timelineEvent.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId ?? null,
        dealId: input.dealId,
        projectId: createdProject.id,
        companyId: input.companyId ?? null,
        customerId,
        action: "PROJECT_AUTO_CREATED",
        description: finalQuotation
          ? `Project "${projectName}" created from WON deal using quotation ${finalQuotation.quoteNumber}.`
          : `Project "${projectName}" created from WON deal.`,
        metadata: {
          sourcePath: input.sourcePath || "DEAL_WON",
          contractValue: contractValue.toFixed(2),
          taxBasis,
          currency,
          ...(finalQuotation
            ? {
                quotationId: finalQuotation.id,
                quoteNumber: finalQuotation.quoteNumber,
                quotationProjectId: matchedStructuredProject?.id ?? null,
                projectTitle: projectName,
                projectDescription: matchedStructuredProject?.description ?? decryptedDesc,
                services: (matchedStructuredProject?.services ?? []) as unknown as Prisma.InputJsonValue,
                commonScope: (structuredPayload?.commonScope ?? null) as unknown as Prisma.InputJsonValue,
                items: (matchedStructuredProject?.services ?? snapshotItems ?? []) as unknown as Prisma.InputJsonValue,
                discount: matchedStructuredProject?.allocatedDiscount?.toString() ?? finalQuotation.discount?.toString() ?? "0",
                tax: matchedStructuredProject?.allocatedTax?.toString() ?? finalQuotation.tax?.toString() ?? "0",
                quotationAmount: quotationAuthoritativeAmount?.toString() ?? finalQuotation.amount,
              }
            : {}),
        },
      },
    });
    return { project: createdProject, created: true };
  }

  const concurrent = await tx.project.findFirst({
    where: { dealId: input.dealId, tenantId: input.tenantId },
    select: { id: true, dealId: true, status: true },
  });
  if (!concurrent) {
    throw new ApiError(
      409,
      "A project already exists for this deal in another organization or could not be loaded."
    );
  }
  return { project: concurrent, created: false };
}

export async function createProjectForTenant(
  ctx: AuthContext,
  input: CreateProjectInput
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.CREATE);

  const trimmedName = input.name?.trim();
  if (!trimmedName) {
    throw new ApiError(400, "Project name is required.");
  }

  return prisma.$transaction(async (tx) => {
    await assertProjectRelationsBelongToTenant(tx, ctx.tenantId, {
      dealId: input.dealId,
      companyId: input.companyId,
      customerId: input.customerId,
      ownerId: input.ownerId ?? ctx.user.id,
    });

    const existing = await tx.project.findUnique({
      where: { dealId: input.dealId },
      select: { id: true, tenantId: true },
    });
    if (existing) {
      throw new ApiError(
        409,
        "A project already exists for this deal.",
        "DUPLICATE_PROJECT_FOR_DEAL"
      );
    }

    const contractValue = asMoney(input.contractValue ?? 0);
    const currency = input.currency?.trim().toUpperCase() || ctx.tenantUser.tenant.currency || "INR";
    const taxBasis = input.taxBasis ?? ProjectTaxBasis.EXCLUSIVE_OF_TAX;

    const project = await tx.project.create({
      data: {
        tenantId: ctx.tenantId,
        dealId: input.dealId,
        companyId: input.companyId ?? null,
        customerId: input.customerId ?? null,
        ownerId: input.ownerId ?? ctx.user.id,
        name: trimmedName,
        description: input.description ?? null,
        contractValue,
        taxBasis,
        currency,
        status: ProjectStatus.NOT_STARTED,
        startDate: parseOptionalDate(input.startDate) ?? null,
        deadline: parseOptionalDate(input.deadline) ?? null,
      },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: project.dealId,
        projectId: project.id,
        companyId: project.companyId,
        customerId: project.customerId,
        action: "PROJECT_CREATED",
        description: `Project "${project.name}" created.`,
        metadata: {
          contractValue: contractValue.toFixed(2),
          taxBasis,
          currency,
        },
      },
    });

    return project;
  });
}

export async function getProjectByIdForTenant(ctx: AuthContext, projectId: string) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.READ);
  const canViewFinancials = hasPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.VIEW_FINANCIALS
  );

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
    include: {
      deal: { select: { id: true, name: true, stage: true } },
      company: { select: { id: true, name: true } },
      customer: { select: { id: true, name: true, email: true } },
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { milestones: true, tasks: true, invoices: true } },
      milestones: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
    },
  });

  if (!project) {
    throw new ApiError(404, "Project not found.");
  }

  assertCanAccessProjectRecord(ctx, project);

  if (!canViewFinancials) {
    const redactedMilestones = project.milestones.map((m) => ({
      ...m,
      amount: new Decimal(0),
    }));
    return {
      ...decryptProjectRelations(project),
      contractValue: new Decimal(0),
      milestones: redactedMilestones,
      invoices: [],
      canViewFinancials: false,
      financials: null as ProjectFinancialSummary | null,
    };
  }

  const [rawInvoicesForCalc, receiptsForCalc, allocationsForCalc, snapshotEvent] = await Promise.all([
    canViewFinancials
      ? prisma.invoice.findMany({
          where: { tenantId: ctx.tenantId, projectId },
          select: {
            id: true,
            status: true,
            totalAmount: true,
            amount: true,
            taxableAmount: true,
            cgstAmount: true,
            sgstAmount: true,
            igstAmount: true,
            otherTaxAmount: true,
            payments: {
              select: {
                id: true,
                amount: true,
                status: true,
                reversedAt: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.payment.findMany({ where: { tenantId: ctx.tenantId, projectId, status: "SUCCESS", reversedAt: null }, select: { id: true, amount: true, status: true, reversedAt: true } }),
    prisma.projectPaymentAllocation.findMany({ where: { tenantId: ctx.tenantId, payment: { projectId, status: "SUCCESS", reversedAt: null } }, select: { id: true, paymentId: true, invoiceId: true, scheduleId: true, amount: true, payment: { select: { id: true, amount: true, invoiceId: true, status: true, reversedAt: true } } } }),
    prisma.timelineEvent.findFirst({ where: { tenantId: ctx.tenantId, projectId, action: "PROJECT_AUTO_CREATED" }, orderBy: { createdAt: "desc" }, select: { metadata: true } }),
  ]);
  const allocationsByInvoiceId = new Map<string, typeof allocationsForCalc>();
  for (const allocation of allocationsForCalc) {
    if (!allocation.invoiceId) continue;
    const bucket = allocationsByInvoiceId.get(allocation.invoiceId);
    if (bucket) bucket.push(allocation);
    else allocationsByInvoiceId.set(allocation.invoiceId, [allocation]);
  }
  const invoicesForCalc = rawInvoicesForCalc.map((inv) => ({
    ...inv,
    paymentAllocations: allocationsByInvoiceId.get(inv.id) ?? [],
  }));
  const financials: ProjectFinancialSummary = computeProjectFinancials({
    contractValue: project.contractValue,
    taxBasis: project.taxBasis,
    currency: project.currency,
    invoices: invoicesForCalc,
    receipts: receiptsForCalc,
    allocationRows: allocationsForCalc,
  });

  const snapshotMeta = snapshotEvent?.metadata && typeof snapshotEvent.metadata === "object" && !Array.isArray(snapshotEvent.metadata)
    ? (snapshotEvent.metadata as Record<string, unknown>)
    : null;
  const finalQuotationSnapshot = snapshotMeta?.quotationId
    ? {
        id: String(snapshotMeta.quotationId),
        quoteNumber: String(snapshotMeta.quoteNumber ?? ""),
        projectTitle: typeof snapshotMeta.projectTitle === "string" ? snapshotMeta.projectTitle : null,
        projectDescription: typeof snapshotMeta.projectDescription === "string" ? snapshotMeta.projectDescription : null,
        items: Array.isArray(snapshotMeta.items) ? snapshotMeta.items : [],
        discount: String(snapshotMeta.discount ?? "0"),
        tax: String(snapshotMeta.tax ?? "0"),
        amount: String(snapshotMeta.quotationAmount ?? project.contractValue.toString()),
      }
    : null;

  return {
    ...decryptProjectRelations(project),
    invoices: invoicesForCalc,
    canViewFinancials: true,
    financials,
    finalQuotation: finalQuotationSnapshot,
  };
}

export async function updateProjectForTenant(
  ctx: AuthContext,
  projectId: string,
  input: UpdateProjectInput
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.UPDATE);

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    const existing = await tx.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, existing);

    const isContractEdit =
      input.contractValue !== undefined ||
      input.taxBasis !== undefined ||
      input.currency !== undefined;

    if (
      isContractEdit &&
      !hasPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.VIEW_FINANCIALS)
    ) {
      throw new ApiError(
        403,
        "You do not have permission to modify project financial terms.",
        "FORBIDDEN"
      );
    }

    if (isContractEdit && existing.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Cannot edit contract value, GST tax basis, or currency on a CLOSED project. Reopen the project first.",
        "PROJECT_CLOSED"
      );
    }

    await assertProjectRelationsBelongToTenant(tx, ctx.tenantId, {
      companyId: input.companyId,
      customerId: input.customerId,
      ownerId: input.ownerId,
    });

    const data: Prisma.ProjectUncheckedUpdateInput = {};
    if (input.companyId !== undefined) data.companyId = input.companyId;
    if (input.customerId !== undefined) data.customerId = input.customerId;
    if (input.ownerId !== undefined) data.ownerId = input.ownerId;
    if (input.name !== undefined) {
      const trimmed = input.name.trim();
      if (!trimmed) throw new ApiError(400, "Project name cannot be empty.");
      data.name = trimmed;
    }
    if (input.description !== undefined) data.description = input.description;
    if (input.contractValue !== undefined) data.contractValue = asMoney(input.contractValue);
    if (input.taxBasis !== undefined) data.taxBasis = input.taxBasis;
    if (input.currency !== undefined) {
      data.currency = input.currency.trim().toUpperCase() || existing.currency;
    }
    if (input.startDate !== undefined) data.startDate = parseOptionalDate(input.startDate);
    if (input.deadline !== undefined) data.deadline = parseOptionalDate(input.deadline);
    if (input.deliveredAt !== undefined) data.deliveredAt = parseOptionalDate(input.deliveredAt);

    const updated = await tx.project.update({
      where: { id: projectId, tenantId: ctx.tenantId },
      data,
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: updated.dealId,
        projectId: updated.id,
        companyId: updated.companyId,
        customerId: updated.customerId,
        action: "PROJECT_UPDATED",
        description: `Project "${updated.name}" updated.`,
        metadata: {
          changedFields: Object.keys(data),
          contractEdit: isContractEdit,
        },
      },
    });

    return updated;
  });
}

export async function transitionProjectStatusForTenant(
  ctx: AuthContext,
  projectId: string,
  targetStatus: ProjectStatus,
  options?: {
    reason?: string;
    effectiveDate?: Date | string | null;
    deliveredAt?: Date | string | null;
  }
) {
  if (targetStatus === ProjectStatus.CLOSED) {
    return closeProjectForTenant(ctx, projectId, { reason: options?.reason });
  }

  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.TRANSITION);

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    const existing = await tx.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, existing);

    if (existing.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Closed projects cannot transition directly. Use the authorized reopen workflow.",
        "PROJECT_CLOSED"
      );
    }

    if (existing.status === targetStatus) {
      return existing;
    }

    const allowedTargets = ALLOWED_PROJECT_TRANSITIONS[existing.status];
    if (!allowedTargets || !allowedTargets.has(targetStatus)) {
      throw new ApiError(
        400,
        `Invalid project status transition from ${existing.status} to ${targetStatus}.`,
        "INVALID_PROJECT_TRANSITION"
      );
    }

    const now = new Date();
    const effectiveAt = parseOptionalDate(options?.effectiveDate) ?? now;
    const updateData: Prisma.ProjectUncheckedUpdateInput = { status: targetStatus };

    if (targetStatus === ProjectStatus.IN_PROGRESS && !existing.startDate) {
      updateData.startDate = effectiveAt;
    }

    if (targetStatus === ProjectStatus.COMPLETED) {
      const deliveredAt =
        parseOptionalDate(options?.deliveredAt) ??
        parseOptionalDate(options?.effectiveDate) ??
        existing.deliveredAt ??
        now;
      updateData.deliveredAt = deliveredAt;
      updateData.completedAt = effectiveAt;
      if (!existing.startDate) updateData.startDate = effectiveAt;
    } else if (existing.status === ProjectStatus.COMPLETED) {
      updateData.completedAt = null;
    }

    const updated = await tx.project.update({
      where: { id: projectId, tenantId: ctx.tenantId },
      data: updateData,
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: updated.dealId,
        projectId: updated.id,
        companyId: updated.companyId,
        customerId: updated.customerId,
        action: "PROJECT_STATUS_CHANGED",
        description: `Project status changed from ${existing.status} to ${targetStatus}.`,
        metadata: {
          fromStatus: existing.status,
          toStatus: targetStatus,
          reason: options?.reason ?? null,
          effectiveDate: effectiveAt.toISOString(),
        },
      },
    });

    return updated;
  });
}

export async function closeProjectForTenant(
  ctx: AuthContext,
  projectId: string,
  options?: { reason?: string }
) {
  assertPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.CLOSE,
    "You do not have permission to close projects."
  );

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    const project = await tx.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
      include: { milestones: true },
    });

    if (!project) {
      throw new ApiError(404, "Project not found.");
    }

    if (project.status === ProjectStatus.CLOSED) {
      throw new ApiError(409, "Project is already closed.", "PROJECT_ALREADY_CLOSED");
    }

    if (project.status !== ProjectStatus.COMPLETED || !project.deliveredAt) {
      throw new ApiError(
        409,
        "Project cannot be closed until delivery is completed (status must be COMPLETED with deliveredAt set).",
        "DELIVERY_INCOMPLETE"
      );
    }

    const incompleteMilestones = project.milestones.filter(
      (m) => m.status !== MilestoneStatus.COMPLETED
    );
    if (incompleteMilestones.length > 0) {
      throw new ApiError(
        409,
        `Project cannot be closed while ${incompleteMilestones.length} required milestone(s) are incomplete.`,
        "MILESTONES_INCOMPLETE"
      );
    }

    const financials = await getProjectFinancialSummaryForTenant(tx, ctx.tenantId, projectId);

    if (financials.taxBasisAmbiguous) {
      throw new ApiError(
        409,
        "Select a GST basis before closing this project.",
        "TAX_BASIS_UNSPECIFIED"
      );
    }

    if (financials.draftInvoiceCount > 0) {
      throw new ApiError(
        409,
        `Project cannot be closed while ${financials.draftInvoiceCount} draft invoice(s) remain.`,
        "DRAFT_INVOICES_EXIST"
      );
    }

    if (financials.outstandingInvoiceCount > 0 || new Decimal(financials.outstandingAmount).gt(0)) {
      throw new ApiError(
        409,
        `Project cannot be closed with outstanding invoice balance (${financials.outstandingAmount} ${financials.currency}).`,
        "OUTSTANDING_INVOICES"
      );
    }

    if (!financials.isSettled) {
      throw new ApiError(
        409,
        "Project cannot be closed until the full contract value is billed and settled.",
        "CONTRACT_NOT_SETTLED"
      );
    }

    const now = new Date();
    const closed = await tx.project.update({
      where: { id: projectId, tenantId: ctx.tenantId },
      data: {
        status: ProjectStatus.CLOSED,
        closedAt: now,
      },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: closed.dealId,
        projectId: closed.id,
        companyId: closed.companyId,
        customerId: closed.customerId,
        action: "PROJECT_CLOSED",
        description: `Project "${closed.name}" closed after delivery and settlement verification.`,
        metadata: {
          reason: options?.reason ?? null,
          financials: {
            taxBasis: financials.taxBasis,
            contractValue: financials.contractValue,
            invoicedTotalAmount: financials.invoicedTotalAmount,
            receivedAmount: financials.receivedAmount,
            outstandingAmount: financials.outstandingAmount,
            paymentStatus: financials.paymentStatus,
          },
        },
      },
    });

    return { project: closed, financials };
  });
}

export async function reopenProjectForTenant(
  ctx: AuthContext,
  projectId: string,
  input: ReopenProjectInput
) {
  assertPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.REOPEN,
    "You do not have permission to reopen closed projects."
  );

  const reason = input.reason?.trim();
  if (!reason) {
    throw new ApiError(400, "A reason is required to reopen a closed project.");
  }

  const targetStatus = input.targetStatus ?? ProjectStatus.COMPLETED;
  if (
    targetStatus !== ProjectStatus.COMPLETED &&
    targetStatus !== ProjectStatus.IN_PROGRESS
  ) {
    throw new ApiError(
      400,
      "Closed projects may only be reopened to COMPLETED or IN_PROGRESS."
    );
  }

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }
    if (locked.status !== ProjectStatus.CLOSED) {
      throw new ApiError(409, "Only CLOSED projects can be reopened.");
    }

    const updated = await tx.project.update({
      where: { id: projectId, tenantId: ctx.tenantId },
      data: {
        status: targetStatus,
        closedAt: null,
        ...(targetStatus === ProjectStatus.IN_PROGRESS ? { completedAt: null } : {}),
      },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: updated.dealId,
        projectId: updated.id,
        companyId: updated.companyId,
        customerId: updated.customerId,
        action: "PROJECT_REOPENED",
        description: `Project "${updated.name}" reopened to ${targetStatus}. Reason: ${reason}`,
        metadata: {
          fromStatus: ProjectStatus.CLOSED,
          toStatus: targetStatus,
          reason,
        },
      },
    });

    return updated;
  });
}

export async function softDeleteProjectForTenant(
  ctx: AuthContext,
  projectId: string
) {
  assertPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.DELETE,
    "You do not have permission to delete projects."
  );

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    if (locked.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Cannot delete a CLOSED project.",
        "PROJECT_CLOSED"
      );
    }

    const [activeInvoiceCount, successfulPaymentCount] = await Promise.all([
      tx.invoice.count({
        where: {
          tenantId: ctx.tenantId,
          projectId,
          status: { notIn: ["CANCELLED", "VOID", "REFUNDED"] },
        },
      }),
      tx.payment.count({
        where: {
          tenantId: ctx.tenantId,
          status: "SUCCESS",
          invoice: { projectId },
        },
      }),
    ]);

    if (activeInvoiceCount > 0 || successfulPaymentCount > 0) {
      throw new ApiError(
        409,
        "Cannot delete a project with active invoices or successful payments.",
        "PROJECT_HAS_FINANCIAL_RECORDS"
      );
    }

    const deleted = await tx.project.update({
      where: { id: projectId, tenantId: ctx.tenantId },
      data: { deletedAt: new Date() },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: deleted.dealId,
        projectId: deleted.id,
        companyId: deleted.companyId,
        customerId: deleted.customerId,
        action: "PROJECT_SOFT_DELETED",
        description: `Project "${deleted.name}" soft-deleted.`,
      },
    });

    return { id: deleted.id, deletedAt: deleted.deletedAt };
  });
}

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

function compareDecimalString(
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

export async function listProjectsForTenant(
  ctx: AuthContext,
  query: ListProjectsQueryInput = {}
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.READ);
  const canViewFinancials = hasPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.VIEW_FINANCIALS
  );

  const financialSortFields = new Set([
    "contractValue",
    "receivedAmount",
    "outstandingAmount",
    "unbilledAmount",
    "invoicedTotalAmount",
  ]);
  if (!canViewFinancials) {
    if (query.paymentStatus && query.paymentStatus !== "ALL") {
      throw new ApiError(
        403,
        "You do not have permission to filter projects by payment status.",
        "FORBIDDEN"
      );
    }
    if (query.sortBy && financialSortFields.has(query.sortBy)) {
      throw new ApiError(
        403,
        "You do not have permission to sort projects by financial fields.",
        "FORBIDDEN"
      );
    }
  }

  const page = Math.max(1, query.page || 1);
  const limit = Math.max(1, Math.min(query.limit || 20, 100));
  const skip = (page - 1) * limit;
  const sortBy = query.sortBy || "createdAt";
  const sortDir: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;

  const scope = getEffectiveModuleScope(ctx, PROJECT_MODULE);
  const where: Prisma.ProjectWhereInput = {
    tenantId: ctx.tenantId,
    deletedAt: null,
  };

  if (scope === "OWN") {
    where.ownerId = ctx.user.id;
  } else if (query.ownerId) {
    where.ownerId = query.ownerId;
  }

  if (query.status && query.status !== "ALL") {
    where.status = query.status;
  }
  if (query.taxBasis && query.taxBasis !== "ALL") {
    where.taxBasis = query.taxBasis;
  }
  if (query.companyId) where.companyId = query.companyId;
  if (query.customerId) where.customerId = query.customerId;
  if (query.dealId) where.dealId = query.dealId;

  if (query.search && query.search.trim()) {
    const q = query.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
    ];
  }

  // Query 1: Fetch all matching non-deleted projects (no N+1)
  const projects = await prisma.project.findMany({
    where,
    include: {
      deal: { select: { id: true, name: true, stage: true } },
      company: { select: { id: true, name: true } },
      customer: { select: { id: true, name: true, email: true } },
      owner: { select: { id: true, name: true, email: true } },
      _count: { select: { milestones: true, tasks: true, invoices: true } },
    },
  });

  // Query 2: Batched fetch of invoices + payments for all matching projects (prevents N+1)
  const projectIds = projects.map((p) => p.id);
  const invoicesByProject = new Map<
    string,
    Array<{
      id: string;
      status: string;
      totalAmount: Prisma.Decimal;
      amount: Prisma.Decimal;
      taxableAmount: Prisma.Decimal;
      cgstAmount: Prisma.Decimal;
      sgstAmount: Prisma.Decimal;
      igstAmount: Prisma.Decimal;
      otherTaxAmount: Prisma.Decimal;
      payments: Array<{ id: string; amount: Prisma.Decimal; status: string; reversedAt: Date | null }>;
      paymentAllocations: Array<{
        id: string;
        paymentId: string;
        invoiceId: string | null;
        scheduleId: string | null;
        amount: Prisma.Decimal;
        payment: {
          id: string;
          amount: Prisma.Decimal;
          invoiceId: string | null;
          status: string;
          reversedAt: Date | null;
        };
      }>;
    }>
  >();

  const receiptsByProject = new Map<string, Array<{ id: string; amount: Prisma.Decimal; status: string; reversedAt: Date | null }>>();
  const allocationsByProject = new Map<string, Array<{ id: string; paymentId: string; invoiceId: string | null; scheduleId: string | null; amount: Prisma.Decimal; payment: { amount: Prisma.Decimal; invoiceId: string | null; status: string; reversedAt: Date | null } }>>();

  if (canViewFinancials && projectIds.length > 0) {
    const [allInvoices, receipts, allocations] = await Promise.all([
      prisma.invoice.findMany({
        where: {
          tenantId: ctx.tenantId,
          projectId: { in: projectIds },
        },
        select: {
          id: true,
          projectId: true,
          status: true,
          totalAmount: true,
          amount: true,
          taxableAmount: true,
          cgstAmount: true,
          sgstAmount: true,
          igstAmount: true,
          otherTaxAmount: true,
          payments: {
            select: {
              id: true,
              amount: true,
              status: true,
              reversedAt: true,
            },
          },
        },
      }),
      prisma.payment.findMany({
        where: { tenantId: ctx.tenantId, projectId: { in: projectIds }, status: "SUCCESS", reversedAt: null },
        select: { id: true, projectId: true, amount: true, status: true, reversedAt: true },
      }),
      prisma.projectPaymentAllocation.findMany({
        where: { tenantId: ctx.tenantId, payment: { projectId: { in: projectIds }, status: "SUCCESS", reversedAt: null } },
        select: {
          id: true,
          paymentId: true,
          invoiceId: true,
          scheduleId: true,
          amount: true,
          payment: { select: { id: true, projectId: true, amount: true, invoiceId: true, status: true, reversedAt: true } },
        },
      }),
    ]);

    const invoiceAllocationsMap = new Map<
      string,
      Array<{
        id: string;
        paymentId: string;
        invoiceId: string | null;
        scheduleId: string | null;
        amount: Prisma.Decimal;
        payment: {
          id: string;
          amount: Prisma.Decimal;
          invoiceId: string | null;
          status: string;
          reversedAt: Date | null;
        };
      }>
    >();

    for (const allocation of allocations) {
      if (allocation.invoiceId) {
        const entry = {
          id: allocation.id,
          paymentId: allocation.paymentId,
          invoiceId: allocation.invoiceId,
          scheduleId: allocation.scheduleId,
          amount: allocation.amount,
          payment: {
            id: allocation.payment.id,
            amount: allocation.payment.amount,
            invoiceId: allocation.payment.invoiceId,
            status: allocation.payment.status,
            reversedAt: allocation.payment.reversedAt,
          },
        };
        const invBucket = invoiceAllocationsMap.get(allocation.invoiceId);
        if (invBucket) invBucket.push(entry);
        else invoiceAllocationsMap.set(allocation.invoiceId, [entry]);
      }

      const pid = allocation.payment.projectId;
      if (!pid) continue;
      const normalized = {
        id: allocation.id,
        paymentId: allocation.paymentId,
        invoiceId: allocation.invoiceId,
        scheduleId: allocation.scheduleId,
        amount: allocation.amount,
        payment: {
          amount: allocation.payment.amount,
          invoiceId: allocation.payment.invoiceId,
          status: allocation.payment.status,
          reversedAt: allocation.payment.reversedAt,
        },
      };
      const bucket = allocationsByProject.get(pid);
      if (bucket) {
        bucket.push(normalized);
      } else {
        allocationsByProject.set(pid, [normalized]);
      }
    }

    for (const inv of allInvoices) {
      if (!inv.projectId) continue;
      const enrichedInv = {
        ...inv,
        paymentAllocations: invoiceAllocationsMap.get(inv.id) ?? [],
      };
      const bucket = invoicesByProject.get(inv.projectId);
      if (bucket) {
        bucket.push(enrichedInv);
      } else {
        invoicesByProject.set(inv.projectId, [enrichedInv]);
      }
    }

    for (const receipt of receipts) {
      if (!receipt.projectId) continue;
      const bucket = receiptsByProject.get(receipt.projectId);
      if (bucket) {
        bucket.push(receipt);
      } else {
        receiptsByProject.set(receipt.projectId, [receipt]);
      }
    }
  }

  let enriched = projects.map((project) => {
    const financials = computeProjectFinancials({
      contractValue: project.contractValue,
      taxBasis: project.taxBasis,
      currency: project.currency,
      invoices: invoicesByProject.get(project.id) ?? [],
      receipts: receiptsByProject.get(project.id) ?? [],
      allocationRows: allocationsByProject.get(project.id) ?? [],
    });
    return { project, financials };
  });

  if (query.paymentStatus && query.paymentStatus !== "ALL") {
    enriched = enriched.filter(
      (item) => item.financials.paymentStatus === query.paymentStatus
    );
  }

  // Tenant-wide filtered summary computed with Decimal precision
  let totalContractValue = new Decimal(0);
  let totalInvoicedAmount = new Decimal(0);
  let totalReceivedAmount = new Decimal(0);
  let totalOutstandingAmount = new Decimal(0);
  let totalUnbilledAmount = new Decimal(0);
  let taxBasisAmbiguousCount = 0;

  const statusCounts: Record<ProjectStatus, number> = {
    NOT_STARTED: 0,
    IN_PROGRESS: 0,
    CLIENT_REVIEW: 0,
    ON_HOLD: 0,
    COMPLETED: 0,
    CLOSED: 0,
    CANCELLED: 0,
  };
  const paymentStatusCounts: Record<DerivedProjectPaymentStatus, number> = {
    UNSPECIFIED_TAX_BASIS: 0,
    UNBILLED: 0,
    PENDING: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
  };

  for (const { project, financials } of enriched) {
    statusCounts[project.status] += 1;
    paymentStatusCounts[financials.paymentStatus] += 1;
    totalContractValue = totalContractValue.plus(new Decimal(financials.contractValue));
    totalInvoicedAmount = totalInvoicedAmount.plus(
      new Decimal(financials.invoicedTotalAmount)
    );
    totalReceivedAmount = totalReceivedAmount.plus(new Decimal(financials.receivedAmount));
    totalOutstandingAmount = totalOutstandingAmount.plus(
      new Decimal(financials.outstandingAmount)
    );
    if (financials.unbilledAmount !== null) {
      totalUnbilledAmount = totalUnbilledAmount.plus(
        new Decimal(financials.unbilledAmount)
      );
    }
    if (financials.taxBasisAmbiguous) {
      taxBasisAmbiguousCount += 1;
    }
  }

  enriched.sort((a, b) => {
    switch (sortBy) {
      case "name":
        return a.project.name.localeCompare(b.project.name) * sortDir;
      case "status":
        return a.project.status.localeCompare(b.project.status) * sortDir;
      case "deadline": {
        const at = a.project.deadline?.getTime() ?? null;
        const bt = b.project.deadline?.getTime() ?? null;
        if (at === null && bt === null) return 0;
        if (at === null) return 1;
        if (bt === null) return -1;
        return (at - bt) * sortDir;
      }
      case "startDate": {
        const at = a.project.startDate?.getTime() ?? null;
        const bt = b.project.startDate?.getTime() ?? null;
        if (at === null && bt === null) return 0;
        if (at === null) return 1;
        if (bt === null) return -1;
        return (at - bt) * sortDir;
      }
      case "updatedAt":
        return (
          (a.project.updatedAt.getTime() - b.project.updatedAt.getTime()) * sortDir
        );
      case "contractValue":
        return compareDecimalString(
          a.financials.contractValue,
          b.financials.contractValue,
          sortDir
        );
      case "receivedAmount":
        return compareDecimalString(
          a.financials.receivedAmount,
          b.financials.receivedAmount,
          sortDir
        );
      case "outstandingAmount":
        return compareDecimalString(
          a.financials.outstandingAmount,
          b.financials.outstandingAmount,
          sortDir
        );
      case "unbilledAmount":
        return compareDecimalString(
          a.financials.unbilledAmount,
          b.financials.unbilledAmount,
          sortDir
        );
      case "invoicedTotalAmount":
        return compareDecimalString(
          a.financials.invoicedTotalAmount,
          b.financials.invoicedTotalAmount,
          sortDir
        );
      case "createdAt":
      default:
        return (
          (a.project.createdAt.getTime() - b.project.createdAt.getTime()) * sortDir
        );
    }
  });

  const total = enriched.length;
  const pageItems = enriched.slice(skip, skip + limit).map(({ project, financials }) => {
    const serialized = serializeProject(decryptProjectRelations(project));
    if (!canViewFinancials) {
      return {
        ...serialized,
        contractValue: null,
        canViewFinancials: false,
        financials: null,
      };
    }
    return {
      ...serialized,
      canViewFinancials: true,
      financials,
    };
  });

  const defaultCurrency = ctx.tenantUser.tenant.currency || "INR";

  return {
    projects: pageItems,
    canViewFinancials,
    summary: {
      currency: defaultCurrency,
      totalProjects: total,
      activeProjects:
        statusCounts.NOT_STARTED +
        statusCounts.IN_PROGRESS +
        statusCounts.CLIENT_REVIEW +
        statusCounts.ON_HOLD,
      totalContractValue: canViewFinancials ? serializeMoney(totalContractValue) : null,
      totalInvoicedAmount: canViewFinancials ? serializeMoney(totalInvoicedAmount) : null,
      totalReceivedAmount: canViewFinancials ? serializeMoney(totalReceivedAmount) : null,
      totalOutstandingAmount: canViewFinancials ? serializeMoney(totalOutstandingAmount) : null,
      totalUnbilledAmount: canViewFinancials ? serializeMoney(totalUnbilledAmount) : null,
      taxBasisAmbiguousCount: canViewFinancials ? taxBasisAmbiguousCount : 0,
      statusCounts,
      paymentStatusCounts: canViewFinancials ? paymentStatusCounts : null,
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

export async function getProjectFinancialsForTenant(
  ctx: AuthContext,
  projectId: string
): Promise<ProjectFinancialSummary> {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.VIEW_FINANCIALS);

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
    select: { id: true, ownerId: true },
  });
  if (!project) {
    throw new ApiError(404, "Project not found.");
  }

  assertCanAccessProjectRecord(ctx, project);

  return getProjectFinancialSummaryForTenant(prisma, ctx.tenantId, projectId);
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

export async function listProjectMilestonesForTenant(
  ctx: AuthContext,
  projectId: string
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.READ);

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
    select: { id: true, ownerId: true },
  });
  if (!project) {
    throw new ApiError(404, "Project not found.");
  }

  assertCanAccessProjectRecord(ctx, project);

  const milestones = await prisma.projectMilestone.findMany({
    where: { tenantId: ctx.tenantId, projectId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });

  const canViewFinancials = hasPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.VIEW_FINANCIALS
  );
  return milestones.map((m) => {
    const serialized = serializeMilestone(m);
    if (!canViewFinancials) {
      return { ...serialized, amount: null };
    }
    return serialized;
  });
}

export async function listProjectActivityForTenant(
  ctx: AuthContext,
  projectId: string,
  limit = 50
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.READ);
  const canViewFinancials = hasPermission(
    ctx,
    PROJECT_MODULE,
    PROJECT_ACTIONS.VIEW_FINANCIALS
  );

  const project = await prisma.project.findFirst({
    where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
    select: { id: true, ownerId: true, dealId: true },
  });
  if (!project) {
    throw new ApiError(404, "Project not found.");
  }

  assertCanAccessProjectRecord(ctx, project);

  const events = await prisma.timelineEvent.findMany({
    where: {
      tenantId: ctx.tenantId,
      OR: [
        { projectId: project.id },
        ...(canViewFinancials
          ? [{ invoice: { projectId: project.id } }]
          : []),
      ],
    },
    orderBy: { createdAt: "desc" },
    take: Math.max(1, Math.min(limit, 200)),
    include: {
      user: { select: { id: true, name: true, email: true } },
    },
  });

  const STATUS_METADATA_ACTIONS = new Set([
    "PROJECT_STATUS_CHANGED",
    "PROJECT_REOPENED",
  ]);

  return events.map((ev) => {
    let safeMetadata: Prisma.JsonValue | null = null;
    if (canViewFinancials) {
      safeMetadata = ev.metadata;
    } else if (
      STATUS_METADATA_ACTIONS.has(ev.action) &&
      ev.metadata &&
      typeof ev.metadata === "object" &&
      !Array.isArray(ev.metadata)
    ) {
      const raw = ev.metadata as Record<string, unknown>;
      safeMetadata = {
        ...(typeof raw.fromStatus === "string" ? { fromStatus: raw.fromStatus } : {}),
        ...(typeof raw.toStatus === "string" ? { toStatus: raw.toStatus } : {}),
        ...(typeof raw.reason === "string" ? { reason: raw.reason } : {}),
        ...(typeof raw.effectiveDate === "string" ? { effectiveDate: raw.effectiveDate } : {}),
      };
    }

    return {
      id: ev.id,
      action: ev.action,
      description: ev.description,
      metadata: safeMetadata,
      createdAt: ev.createdAt.toISOString(),
      user: ev.user
        ? {
            ...ev.user,
            name: decryptField(ev.user.name),
            email: decryptField(ev.user.email),
          }
        : null,
    };
  });
}

export async function createProjectMilestoneForTenant(
  ctx: AuthContext,
  projectId: string,
  input: CreateMilestoneInput
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.MANAGE_MILESTONES);

  const trimmedTitle = input.title?.trim();
  if (!trimmedTitle) {
    throw new ApiError(400, "Milestone title is required.");
  }

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    const project = await tx.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
      select: {
        id: true,
        dealId: true,
        companyId: true,
        customerId: true,
        ownerId: true,
        status: true,
      },
    });
    if (!project) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, project);

    if (project.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Cannot create milestones on a CLOSED project. Reopen the project first.",
        "PROJECT_CLOSED"
      );
    }

    const status = input.status ?? MilestoneStatus.PENDING;
    const amount = asMoney(input.amount ?? 0);
    const dueDate = parseOptionalDate(input.dueDate) ?? null;

    const milestone = await tx.projectMilestone.create({
      data: {
        tenantId: ctx.tenantId,
        projectId,
        title: trimmedTitle,
        description: input.description ?? null,
        amount,
        dueDate,
        status,
        sortOrder: input.sortOrder ?? 0,
        completedAt: status === MilestoneStatus.COMPLETED ? new Date() : null,
      },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: project.dealId,
        projectId: project.id,
        companyId: project.companyId,
        customerId: project.customerId,
        action: "PROJECT_MILESTONE_CREATED",
        description: `Milestone "${milestone.title}" created.`,
        metadata: {
          milestoneId: milestone.id,
          amount: serializeMoney(milestone.amount),
          status: milestone.status,
        },
      },
    });

    return serializeMilestone(milestone);
  });
}

export async function updateProjectMilestoneForTenant(
  ctx: AuthContext,
  projectId: string,
  milestoneId: string,
  input: UpdateMilestoneInput
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.MANAGE_MILESTONES);

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    const project = await tx.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
      select: {
        id: true,
        dealId: true,
        companyId: true,
        customerId: true,
        ownerId: true,
        status: true,
      },
    });
    if (!project) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, project);

    if (project.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Cannot update milestones on a CLOSED project. Reopen the project first.",
        "PROJECT_CLOSED"
      );
    }

    const existing = await tx.projectMilestone.findFirst({
      where: { id: milestoneId, projectId, tenantId: ctx.tenantId },
    });
    if (!existing) {
      throw new ApiError(404, "Milestone not found.");
    }

    const data: Prisma.ProjectMilestoneUncheckedUpdateInput = {};
    if (input.title !== undefined) {
      const trimmed = input.title.trim();
      if (!trimmed) {
        throw new ApiError(400, "Milestone title cannot be empty.");
      }
      data.title = trimmed;
    }
    if (input.description !== undefined) data.description = input.description;
    if (input.amount !== undefined) data.amount = asMoney(input.amount);
    if (input.dueDate !== undefined) data.dueDate = parseOptionalDate(input.dueDate);
    if (input.sortOrder !== undefined) data.sortOrder = input.sortOrder;

    if (input.status !== undefined && input.status !== existing.status) {
      const allowed = ALLOWED_MILESTONE_TRANSITIONS[existing.status];
      if (!allowed || !allowed.has(input.status)) {
        throw new ApiError(
          400,
          `Invalid milestone status transition from ${existing.status} to ${input.status}.`,
          "INVALID_MILESTONE_TRANSITION"
        );
      }
      data.status = input.status;
      if (input.status === MilestoneStatus.COMPLETED) {
        data.completedAt = new Date();
      } else if (existing.status === MilestoneStatus.COMPLETED) {
        data.completedAt = null;
      }
    }

    const updated = await tx.projectMilestone.update({
      where: { id: milestoneId, tenantId: ctx.tenantId },
      data,
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: project.dealId,
        projectId: project.id,
        companyId: project.companyId,
        customerId: project.customerId,
        action: "PROJECT_MILESTONE_UPDATED",
        description: `Milestone "${updated.title}" updated.`,
        metadata: {
          milestoneId: updated.id,
          fromStatus: existing.status,
          toStatus: updated.status,
          changedFields: Object.keys(data),
        },
      },
    });

    return serializeMilestone(updated);
  });
}

export async function deleteProjectMilestoneForTenant(
  ctx: AuthContext,
  projectId: string,
  milestoneId: string
) {
  assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.MANAGE_MILESTONES);

  return prisma.$transaction(async (tx) => {
    const locked = await lockProjectRow(tx, ctx.tenantId, projectId);
    if (!locked || locked.deletedAt) {
      throw new ApiError(404, "Project not found.");
    }

    const project = await tx.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
      select: {
        id: true,
        dealId: true,
        companyId: true,
        customerId: true,
        ownerId: true,
        status: true,
      },
    });
    if (!project) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, project);

    if (project.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Cannot delete milestones on a CLOSED project. Reopen the project first.",
        "PROJECT_CLOSED"
      );
    }

    const existing = await tx.projectMilestone.findFirst({
      where: { id: milestoneId, projectId, tenantId: ctx.tenantId },
    });
    if (!existing) {
      throw new ApiError(404, "Milestone not found.");
    }

    await tx.projectMilestone.delete({
      where: { id: milestoneId, tenantId: ctx.tenantId },
    });

    await tx.timelineEvent.create({
      data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        dealId: project.dealId,
        projectId: project.id,
        companyId: project.companyId,
        customerId: project.customerId,
        action: "PROJECT_MILESTONE_DELETED",
        description: `Milestone "${existing.title}" deleted.`,
        metadata: {
          milestoneId: existing.id,
          amount: serializeMoney(existing.amount),
          status: existing.status,
        },
      },
    });

    return { id: milestoneId, projectId };
  });
}
