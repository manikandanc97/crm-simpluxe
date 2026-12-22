import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, PAYMENT_ACTIONS, PAYMENT_MODULE } from "@/lib/server/auth/permissions";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const schema = z.object({ name: z.string().trim().min(1).max(200).optional(), amount: z.union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive()]).optional(), dueDate: z.string().datetime().nullable().optional(), milestoneId: z.string().min(1).nullable().optional(), notes: z.string().max(2000).nullable().optional(), status: z.enum(["SCHEDULED", "CANCELLED"]).optional(), reason: z.string().trim().min(1).max(1000).nullable().optional() }).strict().refine((x) => Object.keys(x).some((key) => key !== "reason"));
const cancellationSchema = z.object({ reason: z.string().trim().min(1).max(1000).nullable().optional() }).strict();
type ScheduleInput = z.infer<typeof schema>;

function jsonDate(value: Date | null) { return value?.toISOString() ?? null; }

async function mutate(request: NextRequest, context: { params: Promise<{ id: string; scheduleId: string }> }, cancel: boolean) {
  const ctx = await requireAuthContext(request);
  assertPermission(ctx, PAYMENT_MODULE, cancel ? PAYMENT_ACTIONS.DELETE : PAYMENT_ACTIONS.CREATE);
  const { id, scheduleId } = await context.params;
  let input: ScheduleInput = {};
  let cancellationReason: string | null = null;
  if (cancel) {
    const text = await request.text();
    if (text.trim()) {
      let raw: unknown;
      try { raw = JSON.parse(text); } catch { throw new ApiError(400, "Invalid cancellation details."); }
      const parsed = cancellationSchema.safeParse(raw);
      if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid cancellation reason.");
      cancellationReason = parsed.data.reason ?? null;
    }
  } else {
    let raw: unknown;
    try { raw = await request.json(); } catch { throw new ApiError(400, "Invalid JSON request body."); }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid schedule update.");
    input = parsed.data;
    cancellationReason = input.reason ?? null;
  }

  const schedule = await prisma.$transaction(async (tx) => {
    const current = await tx.projectPaymentSchedule.findFirst({ where: { id: scheduleId, projectId: id, tenantId: ctx.tenantId }, include: { allocations: { select: { amount: true } } } });
    if (!current) throw new ApiError(404, "Payment schedule not found.");
    await tx.$queryRaw`SELECT "id" FROM "ProjectPaymentSchedule" WHERE "id" = ${scheduleId} AND "projectId" = ${id} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
    const project = await tx.project.findFirst({ where: { id, tenantId: ctx.tenantId, deletedAt: null }, select: { ownerId: true } });
    if (!project) throw new ApiError(404, "Project not found.");
    assertCanAccessProjectRecord(ctx, project);
    await assertProjectNotClosedForFinancialMutation(tx, ctx.tenantId, id, cancel ? "cancel a payment schedule" : "update a payment schedule");
    if ((cancel || input.status === "CANCELLED") && current.allocations.length) throw new ApiError(409, "Remove or reallocate schedule payments before cancelling this schedule.");
    if (input.milestoneId) {
      const milestone = await tx.projectMilestone.findFirst({ where: { id: input.milestoneId, projectId: id, tenantId: ctx.tenantId } });
      if (!milestone) throw new ApiError(400, "Milestone must belong to this project.");
    }
    if (input.amount !== undefined) {
      const allocated = current.allocations.reduce((sum, a) => sum.plus(a.amount), new Prisma.Decimal(0));
      if (new Prisma.Decimal(String(input.amount)).lt(allocated)) throw new ApiError(409, "Schedule amount cannot be lower than its allocated payments.");
    }

    const next = await tx.projectPaymentSchedule.update({
      where: { id: scheduleId, tenantId: ctx.tenantId },
      data: cancel ? { status: "CANCELLED" } : {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.amount !== undefined ? { amount: new Prisma.Decimal(String(input.amount)) } : {}),
        ...(input.dueDate !== undefined ? { dueDate: input.dueDate ? new Date(input.dueDate) : null } : {}),
        ...(input.milestoneId !== undefined ? { milestoneId: input.milestoneId } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
    });
    const changedFields: string[] = [];
    if (current.name !== next.name) changedFields.push("name");
    if (!current.amount.equals(next.amount)) changedFields.push("amount");
    if (current.dueDate?.getTime() !== next.dueDate?.getTime()) changedFields.push("dueDate");
    if (current.milestoneId !== next.milestoneId) changedFields.push("milestoneId");
    if (current.notes !== next.notes) changedFields.push("notes");
    if (current.status !== next.status) changedFields.push("status");
    if (changedFields.length > 0) {
      const cancelled = next.status === "CANCELLED" && current.status !== "CANCELLED";
      const action = cancelled ? "PAYMENT_SCHEDULE_CANCELLED" : "PAYMENT_SCHEDULE_UPDATED";
      await tx.timelineEvent.create({ data: {
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
        projectId: id,
        action,
        description: cancelled ? `Payment schedule "${next.name}" cancelled.` : `Payment schedule "${next.name}" updated.`,
        metadata: {
          eventType: action,
          scheduleId: next.id,
          previousAmount: current.amount.toFixed(2),
          updatedAmount: next.amount.toFixed(2),
          previousDueDate: jsonDate(current.dueDate),
          updatedDueDate: jsonDate(next.dueDate),
          changedFields,
          reason: cancelled ? cancellationReason : null,
        },
      } });
    }
    return next;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  return NextResponse.json({ success: true, schedule });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string; scheduleId: string }> }) {
  try { return await mutate(request, context, false); } catch (error) { return handleApiError(error); }
}
export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string; scheduleId: string }> }) {
  try { return await mutate(request, context, true); } catch (error) { return handleApiError(error); }
}
