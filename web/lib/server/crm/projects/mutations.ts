import crypto from "node:crypto";
import { Prisma, ProjectStatus, ProjectTaxBasis } from "@prisma/client";
import type { AuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  hasPermission,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "@/lib/server/auth/permissions";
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
import {
  asMoney,
  assertProjectRelationsBelongToTenant,
  type CreateProjectInput,
  type EnsureProjectForWonDealInput,
  lockProjectRow,
  parseOptionalDate,
  type UpdateProjectInput,
} from "./shared";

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

  const dealForLead = !input.description
    ? await tx.deal.findFirst({
        where: { id: input.dealId, tenantId: input.tenantId },
        select: { lead: { select: { serviceRequired: true } } },
      })
    : null;
  const fallbackLeadWorkType = dealForLead?.lead?.serviceRequired?.trim() || null;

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
      ? formatProjectDescriptionFromQuotation(decryptedDesc, snapshotItems, input.description ?? fallbackLeadWorkType)
      : (input.description?.trim() || fallbackLeadWorkType || null);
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

    // Keep linked Deal and Lead amounts in sync when contractValue is updated
    if (input.contractValue !== undefined && updated.dealId) {
      const syncedValue = asMoney(input.contractValue);
      const linkedDeal = await tx.deal.findFirst({
        where: { id: updated.dealId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true, leadId: true },
      });
      if (linkedDeal) {
        await tx.deal.update({
          where: { id: linkedDeal.id, tenantId: ctx.tenantId },
          data: { value: syncedValue },
        });
        if (linkedDeal.leadId) {
          await tx.lead.updateMany({
            where: { id: linkedDeal.leadId, tenantId: ctx.tenantId, deletedAt: null },
            data: { value: syncedValue },
          });
        }
      }
    }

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
