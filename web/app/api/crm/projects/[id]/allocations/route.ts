import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, PAYMENT_ACTIONS, PAYMENT_MODULE } from "@/lib/server/auth/permissions";
import { refreshInvoiceLedger } from "@/lib/server/finance/invoice-ledger";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const ZERO = new Prisma.Decimal(0);

function asMoney(value: Prisma.Decimal | string | number | null | undefined): Prisma.Decimal {
  return new Prisma.Decimal(value ?? 0).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

const schema = z.object({
  paymentId: z.string().min(1),
  invoiceId: z.string().min(1).nullable().optional(),
  scheduleId: z.string().min(1).nullable().optional(),
  amount: z.union([z.string().regex(/^\d+(\.\d{1,2})?$/), z.number().finite().positive()]),
}).strict().refine((x) => Boolean(x.invoiceId || x.scheduleId), "Choose an invoice or schedule.");

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.CREATE);
    const { id: projectId } = await context.params;
    let raw: unknown;
    try { raw = await request.json(); } catch { throw new ApiError(400, "Invalid JSON request body."); }
    const parsed = schema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid allocation.");
    const input = parsed.data;
    const amount = asMoney(String(input.amount));
    if (amount.lte(0)) throw new ApiError(400, "Allocation must be greater than zero.");

    const allocation = await prisma.$transaction(async (tx) => {
      // Lock targets in consistent order (Payment -> Invoice/Schedule -> Project) to match reversal/edit flows.
      await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${input.paymentId} AND "tenantId" = ${ctx.tenantId} AND "projectId" = ${projectId} FOR UPDATE`;
      if (input.invoiceId) {
        await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${input.invoiceId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      }
      if (input.scheduleId) {
        await tx.$queryRaw`SELECT "id" FROM "ProjectPaymentSchedule" WHERE "id" = ${input.scheduleId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      }
      await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;

      const project = await tx.project.findFirst({
        where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
        select: { ownerId: true, status: true },
      });
      if (!project) throw new ApiError(404, "Project not found.");
      assertCanAccessProjectRecord(ctx, project);
      if (project.status === "CLOSED") throw new ApiError(409, "Reopen the project before allocating payments.");

      const payment = await tx.payment.findFirst({
        where: { id: input.paymentId, tenantId: ctx.tenantId, projectId, status: "SUCCESS", reversedAt: null },
      });
      if (!payment) throw new ApiError(404, "Active project receipt not found.");
      if (payment.invoiceId) {
        throw new ApiError(409, "Direct invoice payments cannot be allocated through project allocations.");
      }

      const existingPaymentAllocations = await tx.projectPaymentAllocation.aggregate({
        where: { tenantId: ctx.tenantId, paymentId: payment.id },
        _sum: { amount: true },
      });
      const paymentAllocated = asMoney(existingPaymentAllocations._sum.amount);
      const paymentRemaining = asMoney(payment.amount).minus(paymentAllocated);
      if (amount.gt(paymentRemaining)) {
        throw new ApiError(
          409,
          `Allocation amount (${amount.toFixed(2)}) exceeds unallocated receipt balance (${Prisma.Decimal.max(ZERO, paymentRemaining).toFixed(2)}).`
        );
      }

      if (input.invoiceId) {
        const inv = await tx.invoice.findFirst({
          where: { id: input.invoiceId, tenantId: ctx.tenantId, projectId },
        });
        if (!inv || ["CANCELLED", "VOID", "REFUNDED", "DRAFT"].includes(inv.status)) {
          throw new ApiError(400, "Invoice is unavailable for allocation.");
        }
        const active = { status: "SUCCESS", reversedAt: null };
        const [direct, allocated] = await Promise.all([
          tx.payment.aggregate({
            where: { tenantId: ctx.tenantId, invoiceId: inv.id, ...active },
            _sum: { amount: true },
          }),
          tx.projectPaymentAllocation.aggregate({
            where: { tenantId: ctx.tenantId, invoiceId: inv.id, payment: { invoiceId: null, ...active } },
            _sum: { amount: true },
          }),
        ]);
        const invoiceTotal = asMoney(inv.totalAmount.gt(0) ? inv.totalAmount : inv.amount);
        const invoicePaid = asMoney(direct._sum.amount).plus(asMoney(allocated._sum.amount));
        const invoiceRemaining = Prisma.Decimal.max(ZERO, invoiceTotal.minus(invoicePaid));
        if (amount.gt(invoiceRemaining)) {
          throw new ApiError(
            409,
            `Allocation amount (${amount.toFixed(2)}) exceeds invoice remaining balance (${invoiceRemaining.toFixed(2)}).`
          );
        }
      }

      if (input.scheduleId) {
        const schedule = await tx.projectPaymentSchedule.findFirst({
          where: { id: input.scheduleId, tenantId: ctx.tenantId, projectId, status: "SCHEDULED" },
        });
        if (!schedule) throw new ApiError(400, "Payment schedule is unavailable.");
        const existingScheduleAllocations = await tx.projectPaymentAllocation.aggregate({
          where: {
            tenantId: ctx.tenantId,
            scheduleId: schedule.id,
            payment: { status: "SUCCESS", reversedAt: null },
          },
          _sum: { amount: true },
        });
        const scheduleAllocated = asMoney(existingScheduleAllocations._sum.amount);
        const scheduleRemaining = Prisma.Decimal.max(ZERO, asMoney(schedule.amount).minus(scheduleAllocated));
        if (amount.gt(scheduleRemaining)) {
          throw new ApiError(
            409,
            `Allocation amount (${amount.toFixed(2)}) exceeds schedule remaining balance (${scheduleRemaining.toFixed(2)}).`
          );
        }
      }

      const created = await tx.projectPaymentAllocation.create({
        data: {
          tenantId: ctx.tenantId,
          paymentId: payment.id,
          invoiceId: input.invoiceId ?? null,
          scheduleId: input.scheduleId ?? null,
          amount,
        },
      });
      if (input.invoiceId) await refreshInvoiceLedger(tx, ctx.tenantId, input.invoiceId);
      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          projectId,
          invoiceId: input.invoiceId ?? null,
          action: "PAYMENT_ALLOCATED",
          description: `Payment ${payment.paymentNumber} allocated ${amount.toFixed(2)}.`,
          metadata: {
            allocationId: created.id,
            paymentId: payment.id,
            invoiceId: input.invoiceId ?? null,
            scheduleId: input.scheduleId ?? null,
            amount: amount.toFixed(2),
          },
        },
      });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, allocation }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return handleApiError(new ApiError(409, "Payment allocation state changed concurrently. Please try again."));
    }
    return handleApiError(error);
  }
}
