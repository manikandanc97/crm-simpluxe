import { Prisma, ProjectStatus } from "@prisma/client";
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
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import {
  compareDecimalString,
  Decimal,
  decryptProjectRelations,
  type ListProjectsQueryInput,
  serializeMoney,
  serializeProject,
} from "./shared";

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
      deal: {
        select: {
          id: true,
          name: true,
          stage: true,
          lead: { select: { id: true, serviceRequired: true } },
        },
      },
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
      deal: {
        select: {
          id: true,
          name: true,
          stage: true,
          lead: { select: { id: true, serviceRequired: true } },
        },
      },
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
  let totalRemainingAmount = new Decimal(0);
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
    if (financials.remainingContractAmount !== null) {
      totalRemainingAmount = totalRemainingAmount.plus(
        new Decimal(financials.remainingContractAmount)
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
      totalRemainingAmount: canViewFinancials ? serializeMoney(totalRemainingAmount) : null,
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
    };
  });
}
