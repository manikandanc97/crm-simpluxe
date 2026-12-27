import { Prisma, ProjectStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  hasPermission,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "@/lib/server/auth/permissions";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EDITABLE_ACTIVITY_ACTIONS = new Set([
  "PROJECT_CREATED",
  "PROJECT_AUTO_CREATED",
  "PROJECT_STATUS_CHANGED",
  "PROJECT_CLOSED",
  "PROJECT_REOPENED",
]);

const updateProjectActivitySchema = z.object({
  effectiveDate: z.string().trim().min(1, "Date is required."),
  reason: z.string().trim().max(500, "Note must be 500 characters or fewer.").nullable().optional(),
});

function parseEffectiveDate(raw: string): Date {
  // Accept YYYY-MM-DD (anchored to midday UTC to avoid local timezone drift) or ISO timestamps.
  const dateOnlyMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const parsed = dateOnlyMatch
    ? new Date(Date.UTC(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]), 12, 0, 0))
    : new Date(raw);

  if (Number.isNaN(parsed.getTime())) {
    throw new ApiError(400, "Please provide a valid date.", "VALIDATION_ERROR");
  }

  // Reject dates clearly in the future (allow small clock skew / same-day midday UTC)
  const endOfTodayUtc = new Date();
  endOfTodayUtc.setUTCHours(23, 59, 59, 999);
  if (parsed.getTime() > endOfTodayUtc.getTime()) {
    throw new ApiError(400, "Activity date cannot be in the future.", "VALIDATION_ERROR");
  }

  return parsed;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; eventId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: projectId, eventId } = await context.params;

    const canTransition = hasPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.TRANSITION);
    const canUpdate = hasPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.UPDATE);
    if (!canTransition && !canUpdate) {
      throw new ApiError(403, "You do not have permission to edit project activity.");
    }

    const rawBody = await request.json().catch(() => ({}));
    const parsed = updateProjectActivitySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ApiError(
        400,
        parsed.error.issues[0]?.message || "Invalid activity update payload.",
        "VALIDATION_ERROR"
      );
    }

    const effectiveDate = parseEffectiveDate(parsed.data.effectiveDate);

    const project = await prisma.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true, tenantId: true, ownerId: true, status: true },
    });

    if (!project) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, project);

    if (project.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Closed projects cannot have their activity history edited.",
        "PROJECT_CLOSED"
      );
    }

    const existingEvent = await prisma.timelineEvent.findFirst({
      where: { id: eventId, projectId, tenantId: ctx.tenantId },
      select: { id: true, action: true, metadata: true },
    });

    if (!existingEvent) {
      throw new ApiError(404, "Project activity entry not found.");
    }

    if (!EDITABLE_ACTIVITY_ACTIONS.has(existingEvent.action)) {
      throw new ApiError(400, "This activity entry cannot be edited.", "VALIDATION_ERROR");
    }

    const currentMeta =
      existingEvent.metadata &&
      typeof existingEvent.metadata === "object" &&
      !Array.isArray(existingEvent.metadata)
        ? (existingEvent.metadata as Record<string, unknown>)
        : {};

    const nextReason =
      parsed.data.reason === undefined
        ? (typeof currentMeta.reason === "string" ? currentMeta.reason : null)
        : parsed.data.reason && parsed.data.reason.length > 0
          ? parsed.data.reason
          : null;

    const nextMeta: Record<string, unknown> = {
      ...currentMeta,
      effectiveDate: effectiveDate.toISOString(),
      reason: nextReason,
    };

    const updated = await prisma.timelineEvent.update({
      where: { id: existingEvent.id, tenantId: ctx.tenantId },
      data: {
        metadata: nextMeta as Prisma.InputJsonValue,
      },
      select: {
        id: true,
        action: true,
        description: true,
        metadata: true,
        createdAt: true,
        userId: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; eventId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: projectId, eventId } = await context.params;

    const canTransition = hasPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.TRANSITION);
    const canUpdate = hasPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.UPDATE);
    if (!canTransition && !canUpdate) {
      throw new ApiError(403, "You do not have permission to delete project activity.");
    }

    const project = await prisma.project.findFirst({
      where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true, tenantId: true, ownerId: true, status: true },
    });

    if (!project) {
      throw new ApiError(404, "Project not found.");
    }

    assertCanAccessProjectRecord(ctx, project);

    if (project.status === ProjectStatus.CLOSED) {
      throw new ApiError(
        409,
        "Closed projects cannot have their activity history deleted.",
        "PROJECT_CLOSED"
      );
    }

    const existingEvent = await prisma.timelineEvent.findFirst({
      where: { id: eventId, projectId, tenantId: ctx.tenantId },
      select: { id: true, action: true },
    });

    if (!existingEvent) {
      throw new ApiError(404, "Project activity entry not found.");
    }

    if (!EDITABLE_ACTIVITY_ACTIONS.has(existingEvent.action)) {
      throw new ApiError(400, "This activity entry cannot be deleted.", "VALIDATION_ERROR");
    }

    const deleted = await prisma.timelineEvent.delete({
      where: { id: existingEvent.id, tenantId: ctx.tenantId },
      select: { id: true },
    });

    return NextResponse.json({
      success: true,
      data: { id: deleted.id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
