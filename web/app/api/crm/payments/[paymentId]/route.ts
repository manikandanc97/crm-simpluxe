import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { toNumber } from "@/lib/server/crm/formatters";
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
    const { paymentId } = await context.params;

    const result = await prisma.$transaction(async (tx) => {
      const paymentLookup = await tx.payment.findFirst({
        where: { id: paymentId, tenantId: ctx.tenantId },
        select: { invoiceId: true },
      });
      if (!paymentLookup) {
        throw new ApiError(404, "Payment record not found.");
      }

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "Invoice"
        WHERE "id" = ${paymentLookup.invoiceId} AND "tenantId" = ${ctx.tenantId}
        FOR UPDATE
      `;

      const payment = await tx.payment.findFirst({
        where: { id: paymentId, tenantId: ctx.tenantId },
        include: { invoice: true },
      });
      if (!payment) {
        throw new ApiError(404, "Payment record not found.");
      }

      const invoiceId = payment.invoiceId;
      const invoice = payment.invoice;

      await tx.payment.delete({ where: { id: paymentId, tenantId: ctx.tenantId } });

      const paymentAgg = await tx.payment.aggregate({
        where: { invoiceId, tenantId: ctx.tenantId, status: "SUCCESS" },
        _sum: { amount: true },
      });

      const invoiceTotal = asMoney(invoice.totalAmount || invoice.amount);
      const totalPaid = asMoney(paymentAgg._sum.amount);
      const newBalance = Prisma.Decimal.max(0, invoiceTotal.minus(totalPaid));
      let newStatus = "SENT";
      if (totalPaid.gte(invoiceTotal) && invoiceTotal.gt(0)) {
        newStatus = "PAID";
      } else if (totalPaid.gt(0)) {
        newStatus = "PARTIALLY_PAID";
      } else if (invoice.sentAt) {
        newStatus = "SENT";
      } else {
        newStatus = "DRAFT";
      }

      await tx.invoice.update({
        where: { id: invoiceId, tenantId: ctx.tenantId },
        data: {
          paidAmount: totalPaid,
          balanceAmount: newBalance,
          status: newStatus,
          paidAt: newStatus === "PAID" ? invoice.paidAt || new Date() : null,
        },
      });

      const newBalanceNumber = toNumber(newBalance);
      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          action: "PAYMENT_DELETED",
          description: `Payment ${payment.paymentNumber} deleted.`,
          invoiceId,
          customerId: invoice.customerId,
          companyId: invoice.companyId,
          dealId: invoice.dealId,
          metadata: {
            paymentId,
            paymentNumber: payment.paymentNumber,
            deletedAmount: toNumber(payment.amount),
            newBalance: newBalanceNumber,
            newStatus,
          },
        },
      });

      return {
        success: true,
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
