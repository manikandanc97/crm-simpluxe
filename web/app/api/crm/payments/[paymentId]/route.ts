import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertPermission,
  PAYMENT_ACTIONS,
  PAYMENT_MODULE,
} from "@/lib/server/auth/permissions";
import { toNumber } from "@/lib/server/crm/formatters";
import { syncCustomerRevenue } from "@/lib/server/crm/customer-revenue";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asMoney(
  value: Prisma.Decimal | string | number | null | undefined
): Prisma.Decimal {
  return new Prisma.Decimal(value ?? 0).toDecimalPlaces(
    2,
    Prisma.Decimal.ROUND_HALF_UP
  );
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(
      ctx,
      PAYMENT_MODULE,
      PAYMENT_ACTIONS.DELETE,
      "You do not have permission to reverse or delete invoice payments."
    );
    const { paymentId } = await context.params;
    let body: unknown;
    try { body = await request.json(); } catch { throw new ApiError(400, "A reversal reason is required."); }
    const parsed = z.object({ reason: z.string().trim().min(3).max(1000) }).strict().safeParse(body);
    if (!parsed.success) throw new ApiError(400, "A reversal reason of 3 to 1000 characters is required.");

    const result = await prisma.$transaction(async (tx) => {
      let paymentLookup = await tx.payment.findFirst({
        where: { id: paymentId, tenantId: ctx.tenantId },
        select: { invoiceId: true, projectId: true, status: true, reversedAt: true },
      });
      if (!paymentLookup) {
        throw new ApiError(404, "Payment record not found.");
      }
      await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${paymentId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      paymentLookup = await tx.payment.findFirst({ where: { id: paymentId, tenantId: ctx.tenantId }, select: { invoiceId: true, projectId: true, status: true, reversedAt: true } });
      if (!paymentLookup) throw new ApiError(404, "Payment record not found.");
      const invoiceLookup = paymentLookup.invoiceId ? await tx.invoice.findFirst({ where: { id: paymentLookup.invoiceId, tenantId: ctx.tenantId }, select: { projectId: true } }) : null;
      const projectIdBeforeLock = paymentLookup.projectId || invoiceLookup?.projectId || null;
      const allocationTargets = await tx.projectPaymentAllocation.findMany({ where: { tenantId: ctx.tenantId, paymentId }, select: { invoiceId: true, scheduleId: true } });
      const targets = new Map<string, "I" | "S">();
      if (paymentLookup.invoiceId) targets.set(`I:${paymentLookup.invoiceId}`, "I");
      for (const allocation of allocationTargets) {
        if (allocation.invoiceId) targets.set(`I:${allocation.invoiceId}`, "I");
        if (allocation.scheduleId) targets.set(`S:${allocation.scheduleId}`, "S");
      }
      for (const [key, kind] of [...targets.entries()].sort(([a], [b]) => a.slice(2).localeCompare(b.slice(2)) || a.localeCompare(b))) {
        const targetId = key.slice(2);
        if (kind === "I") await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${targetId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
        else await tx.$queryRaw`SELECT "id" FROM "ProjectPaymentSchedule" WHERE "id" = ${targetId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      }
      if (projectIdBeforeLock) await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectIdBeforeLock} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;

      const payment = await tx.payment.findFirst({
        where: { id: paymentId, tenantId: ctx.tenantId },
        include: { invoice: true },
      });
      if (!payment) {
        throw new ApiError(404, "Payment record not found.");
      }

      const invoiceId = payment.invoiceId;
      const invoice = payment.invoice;
      const projectId = payment.projectId || invoice?.projectId || null;

      await assertProjectNotClosedForFinancialMutation(
        tx,
        ctx.tenantId,
        projectId,
        "reverse or delete a payment"
      );

      if (payment.reversedAt || payment.status === "REFUNDED") {
        throw new ApiError(409, "This payment has already been reversed.");
      }
      // Preserve the receipt as financial history; clear active allocations atomically.
      await tx.projectPaymentAllocation.deleteMany({
        where: { tenantId: ctx.tenantId, paymentId },
      });
      await tx.payment.update({
        where: { id: paymentId, tenantId: ctx.tenantId },
        data: { status: "REFUNDED", reversedAt: new Date(), reversalReason: parsed.data.reason, reversedById: ctx.user.id },
      });

      let newBalanceNumber: number | null = null;
      let newStatus: string | null = null;

      if (invoice && invoiceId) {
        const paymentAgg = await tx.payment.aggregate({
          where: { invoiceId, tenantId: ctx.tenantId, status: "SUCCESS", reversedAt: null },
          _sum: { amount: true },
        });
        const allocationAgg = await tx.projectPaymentAllocation.aggregate({
          where: { invoiceId, tenantId: ctx.tenantId, payment: { invoiceId: null, status: "SUCCESS", reversedAt: null } },
          _sum: { amount: true },
        });
        const invoiceTotal = asMoney(invoice.totalAmount || invoice.amount);
        const totalPaid = asMoney(paymentAgg._sum.amount).plus(asMoney(allocationAgg._sum.amount)).toDecimalPlaces(2);
        const newBalance = Prisma.Decimal.max(0, invoiceTotal.minus(totalPaid));
        newStatus = totalPaid.gte(invoiceTotal) && invoiceTotal.gt(0)
          ? "PAID"
          : totalPaid.gt(0)
            ? "PARTIALLY_PAID"
            : invoice.sentAt
              ? "SENT"
              : "DRAFT";

        await tx.invoice.update({
          where: { id: invoiceId, tenantId: ctx.tenantId },
          data: {
            paidAmount: totalPaid,
            balanceAmount: newBalance,
            status: newStatus,
            paidAt: newStatus === "PAID" ? invoice.paidAt || new Date() : null,
          },
        });
        newBalanceNumber = toNumber(newBalance);
      }

      const affectedCustomerIds = new Set<string>();
      if (invoice?.customerId) affectedCustomerIds.add(invoice.customerId);
      if (projectId) {
        const proj = await tx.project.findFirst({ where: { id: projectId, tenantId: ctx.tenantId }, select: { customerId: true } });
        if (proj?.customerId) affectedCustomerIds.add(proj.customerId);
      }
      for (const customerId of affectedCustomerIds) {
        await syncCustomerRevenue(tx, ctx.tenantId, customerId);
      }

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          action: "PAYMENT_REVERSED",
          description: `Payment ${payment.paymentNumber} reversed. Reason: ${parsed.data.reason}`,
          invoiceId: invoiceId || undefined,
          projectId: projectId || undefined,
          customerId: invoice?.customerId,
          companyId: invoice?.companyId,
          dealId: invoice?.dealId,
          metadata: {
            paymentId,
            paymentNumber: payment.paymentNumber,
            reversedAmount: toNumber(payment.amount),
            reason: parsed.data.reason,
            newBalance: newBalanceNumber,
            newStatus,
          },
        },
      });

      return {
        success: true,
        reversed: true,
        id: paymentId,
        invoiceId,
        newBalance: newBalanceNumber,
        newStatus,
      };
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
