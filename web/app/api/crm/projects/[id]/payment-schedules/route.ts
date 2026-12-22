import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, PAYMENT_ACTIONS, PAYMENT_MODULE, PROJECT_ACTIONS, PROJECT_MODULE } from "@/lib/server/auth/permissions";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const schema = z.object({ name: z.string().trim().min(1).max(200), amount: z.union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive()]), currency: z.string().trim().length(3).default("INR"), dueDate: z.string().datetime().nullable().optional(), milestoneId: z.string().min(1).nullable().optional(), notes: z.string().max(2000).nullable().optional() }).strict();

function derive(amount: Prisma.Decimal, paid: Prisma.Decimal, dueDate: Date | null, status: string) {
  if (status === "CANCELLED") return "CANCELLED";
  if (paid.gte(amount)) return "PAID";
  if (paid.gt(0)) return "PARTIALLY_PAID";
  if (dueDate && dueDate.getTime() < Date.now()) return "OVERDUE";
  return "UPCOMING";
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request); assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.VIEW_FINANCIALS);
    const { id } = await context.params;
    const project = await prisma.project.findFirst({ where: { id, tenantId: ctx.tenantId, deletedAt: null }, select: { ownerId: true } });
    if (!project) throw new ApiError(404, "Project not found."); assertCanAccessProjectRecord(ctx, project);
    const schedules = await prisma.projectPaymentSchedule.findMany({ where: { tenantId: ctx.tenantId, projectId: id }, include: { allocations: { where: { tenantId: ctx.tenantId, payment: { status: "SUCCESS", reversedAt: null } }, select: { amount: true } } }, orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }] });
    return NextResponse.json({ success: true, schedules: schedules.map((s) => { const paid = s.allocations.reduce((a, x) => a.plus(x.amount), new Prisma.Decimal(0)); return { ...s, amount: s.amount.toFixed(2), paidAmount: paid.toFixed(2), remainingAmount: Prisma.Decimal.max(0, s.amount.minus(paid)).toFixed(2), paymentStatus: derive(s.amount, paid, s.dueDate, s.status) }; }) });
  } catch (error) { return handleApiError(error); }
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request); assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE);
    const { id } = await context.params; let raw: unknown; try { raw = await request.json(); } catch { throw new ApiError(400, "Invalid JSON request body."); }
    const parsed = schema.safeParse(raw); if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid schedule.");
    const input = parsed.data;
    const schedule = await prisma.$transaction(async (tx) => {
      const [project] = await tx.$queryRaw<Array<{ id: string; ownerId: string | null }>>`SELECT "id", "ownerId" FROM "Project" WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      if (!project) throw new ApiError(404, "Project not found."); assertCanAccessProjectRecord(ctx, project);
      await assertProjectNotClosedForFinancialMutation(tx, ctx.tenantId, id, "create a payment schedule");
      if (input.milestoneId) { const m = await tx.projectMilestone.findFirst({ where: { id: input.milestoneId, projectId: id, tenantId: ctx.tenantId } }); if (!m) throw new ApiError(400, "Milestone must belong to this project."); }
      const created = await tx.projectPaymentSchedule.create({ data: { tenantId: ctx.tenantId, projectId: id, name: input.name, amount: new Prisma.Decimal(String(input.amount)), currency: input.currency.toUpperCase(), dueDate: input.dueDate ? new Date(input.dueDate) : null, milestoneId: input.milestoneId ?? null, notes: input.notes ?? null, createdById: ctx.user.id } });
      await tx.timelineEvent.create({ data: { tenantId: ctx.tenantId, userId: ctx.user.id, projectId: id, action: "PAYMENT_SCHEDULE_CREATED", description: `Payment schedule "${created.name}" created.`, metadata: { eventType: "PAYMENT_SCHEDULE_CREATED", scheduleId: created.id, previousAmount: null, updatedAmount: created.amount.toFixed(2), previousDueDate: null, updatedDueDate: created.dueDate?.toISOString() ?? null, changedFields: ["name", "amount", "dueDate", "milestoneId", "notes"], reason: null } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, schedule }, { status: 201 });
  } catch (error) { return handleApiError(error); }
}
