import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, PAYMENT_ACTIONS, PAYMENT_MODULE } from "@/lib/server/auth/permissions";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const schema = z.object({ paymentId: z.string().min(1), invoiceId: z.string().min(1).nullable().optional(), scheduleId: z.string().min(1).nullable().optional(), amount: z.union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive()]) }).strict().refine((x) => Boolean(x.invoiceId || x.scheduleId), "Choose an invoice or schedule.");

async function recalcInvoice(tx: Prisma.TransactionClient, tenantId: string, invoiceId: string) {
  const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId } }); if (!invoice) return;
  const direct = await tx.payment.aggregate({ where: { tenantId, invoiceId, status: "SUCCESS", reversedAt: null }, _sum: { amount: true } });
  const allocated = await tx.projectPaymentAllocation.findMany({ where: { tenantId, invoiceId, payment: { invoiceId: null, status: "SUCCESS", reversedAt: null } }, select: { amount: true } });
  const paid = new Prisma.Decimal(direct._sum.amount ?? 0).plus(allocated.reduce((s, a) => s.plus(a.amount), new Prisma.Decimal(0))).toDecimalPlaces(2);
  const total = new Prisma.Decimal(invoice.totalAmount ?? invoice.amount);
  const balance = Prisma.Decimal.max(0, total.minus(paid));
  const status = balance.eq(0) && total.gt(0) ? "PAID" : paid.gt(0) ? "PARTIALLY_PAID" : invoice.sentAt ? "SENT" : "DRAFT";
  await tx.invoice.update({ where: { id: invoiceId, tenantId }, data: { paidAmount: paid, balanceAmount: balance, status, paidAt: status === "PAID" ? invoice.paidAt ?? new Date() : null } });
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request); assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE);
    const { id: projectId } = await context.params; let raw: unknown; try { raw = await request.json(); } catch { throw new ApiError(400, "Invalid JSON request body."); }
    const parsed = schema.safeParse(raw); if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid allocation."); const input = parsed.data;
    const allocation = await prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null }, select: { ownerId: true, status: true } }); if (!project) throw new ApiError(404, "Project not found."); assertCanAccessProjectRecord(ctx, project);
      if (project.status === "CLOSED") throw new ApiError(409, "Reopen the project before allocating payments.");
      const payment = await tx.payment.findFirst({ where: { id: input.paymentId, tenantId: ctx.tenantId, projectId, status: "SUCCESS", reversedAt: null } }); if (!payment) throw new ApiError(404, "Active project receipt not found.");
      if (input.invoiceId) { const inv = await tx.invoice.findFirst({ where: { id: input.invoiceId, tenantId: ctx.tenantId, projectId } }); if (!inv || ["CANCELLED", "VOID", "REFUNDED", "DRAFT"].includes(inv.status)) throw new ApiError(400, "Invoice is unavailable for allocation."); }
      if (input.scheduleId && !await tx.projectPaymentSchedule.findFirst({ where: { id: input.scheduleId, tenantId: ctx.tenantId, projectId, status: "SCHEDULED" } })) throw new ApiError(400, "Payment schedule is unavailable.");
      const amount = new Prisma.Decimal(String(input.amount)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP); if (amount.lte(0)) throw new ApiError(400, "Allocation must be greater than zero.");
      const created = await tx.projectPaymentAllocation.create({ data: { tenantId: ctx.tenantId, paymentId: payment.id, invoiceId: input.invoiceId ?? null, scheduleId: input.scheduleId ?? null, amount } });
      if (input.invoiceId) await recalcInvoice(tx, ctx.tenantId, input.invoiceId);
      await tx.timelineEvent.create({ data: { tenantId: ctx.tenantId, userId: ctx.user.id, projectId, invoiceId: input.invoiceId ?? null, action: "PAYMENT_ALLOCATED", description: `Payment ${payment.paymentNumber} allocated ${amount.toFixed(2)}.`, metadata: { allocationId: created.id, paymentId: payment.id, invoiceId: input.invoiceId ?? null, scheduleId: input.scheduleId ?? null, amount: amount.toFixed(2) } } });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, allocation }, { status: 201 });
  } catch (error) { return handleApiError(error); }
}
