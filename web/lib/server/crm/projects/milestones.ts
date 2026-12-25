import { MilestoneStatus, Prisma, ProjectStatus } from "@prisma/client";
import type { AuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  hasPermission,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "@/lib/server/auth/permissions";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import {
  ALLOWED_MILESTONE_TRANSITIONS,
  asMoney,
  type CreateMilestoneInput,
  lockProjectRow,
  parseOptionalDate,
  serializeMilestone,
  serializeMoney,
  type UpdateMilestoneInput,
} from "./shared";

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
