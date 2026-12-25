import { MilestoneStatus, Prisma, ProjectStatus } from "@prisma/client";
import type { AuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "@/lib/server/auth/permissions";
import { getProjectFinancialSummaryForTenant } from "@/lib/server/crm/project-financials";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import {
  ALLOWED_PROJECT_TRANSITIONS,
  Decimal,
  lockProjectRow,
  parseOptionalDate,
  type ReopenProjectInput,
} from "./shared";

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
