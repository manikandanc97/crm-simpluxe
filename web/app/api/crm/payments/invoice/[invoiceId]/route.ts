import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertPermission,
  PAYMENT_ACTIONS,
  PAYMENT_MODULE,
} from "@/lib/server/auth/permissions";
import { formatCurrency, toNumber } from "@/lib/server/crm/formatters";
import { syncCustomerRevenue } from "@/lib/server/crm/customer-revenue";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { refreshInvoiceLedger } from "@/lib/server/finance/invoice-ledger";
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

async function allocatePaymentNumber(
  tenantId: string,
  tx: Prisma.TransactionClient
): Promise<string> {
  const lockKey = `payment_number_${tenantId}`;
  await tx.$executeRaw`
    SELECT pg_advisory_xact_lock(hashtext(${lockKey})) AS "locked"
  `;

  const year = new Date().getFullYear();
  const rows = await tx.$queryRaw<Array<{ nextSequence: number }>>`
    SELECT COALESCE((
      SELECT MAX(RIGHT("paymentNumber", 6)::int)
      FROM "Payment"
      WHERE "tenantId" = ${tenantId}
        AND "paymentNumber" ~ '^PAY-[0-9]{4}-[0-9]{6}$'
    ), 0) + 1 AS "nextSequence"
  `;
  const seq = Number(rows[0]?.nextSequence || 1);
  return `PAY-${year}-${String(seq).padStart(6, "0")}`;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ invoiceId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(
      ctx,
      PAYMENT_MODULE,
      PAYMENT_ACTIONS.CREATE,
      "You do not have permission to record invoice payments."
    );
    const { invoiceId } = await context.params;
    const parsed = z.object({
      amount: z.union([z.number().finite(), z.string().regex(/^\d+(\.\d{1,2})?$/)]),
      currency: z.string().trim().optional(),
      paymentMethod: z.string().trim().optional(),
      paymentDate: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional(),
      referenceNumber: z.string().trim().max(120).nullable().optional(),
      notes: z.string().max(2000).nullable().optional(),
      status: z.enum(["SUCCESS", "PENDING", "FAILED"]).default("SUCCESS"),
    }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid payment details.");
    const body = parsed.data;

    const result = await prisma.$transaction(async (tx) => {
      const invoiceSnapshot = await tx.invoice.findFirst({
        where: { id: invoiceId, tenantId: ctx.tenantId },
        select: { id: true, projectId: true },
      });
      if (!invoiceSnapshot) {
        throw new ApiError(404, "Invoice not found.");
      }
      await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${invoiceId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      await assertProjectNotClosedForFinancialMutation(
        tx,
        ctx.tenantId,
        invoiceSnapshot.projectId,
        "record a payment"
      );
      const invoice = await tx.invoice.findFirst({ where: { id: invoiceId, tenantId: ctx.tenantId }, include: { customer: true, company: true } });
      if (!invoice) throw new ApiError(404, "Invoice not found.");

      if (["CANCELLED", "VOID", "REFUNDED", "DRAFT"].includes(invoice.status)) {
        throw new ApiError(
          400,
          `Cannot record payment on a ${invoice.status} invoice.`
        );
      }

      const currency = invoice.currency || "INR";
      if (body.currency && body.currency.toUpperCase() !== currency.toUpperCase()) {
        throw new ApiError(400, "Payment currency must match the invoice currency.");
      }

      const paymentAmount = asMoney(String(body.amount));
      if (paymentAmount.lte(0)) {
        throw new ApiError(400, "Payment amount must be greater than 0.");
      }

      const invoiceTotal = asMoney(invoice.totalAmount || invoice.amount);
      const successfulPayments = await tx.payment.aggregate({
        where: { invoiceId, tenantId: ctx.tenantId, status: "SUCCESS", reversedAt: null },
        _sum: { amount: true },
      });
      const allocatedPayments = await tx.projectPaymentAllocation.aggregate({
        where: { invoiceId, tenantId: ctx.tenantId, payment: { invoiceId: null, status: "SUCCESS", reversedAt: null } },
        _sum: { amount: true },
      });
      const currentPaid = asMoney(successfulPayments._sum.amount).plus(asMoney(allocatedPayments._sum.amount)).toDecimalPlaces(2);
      const currentBalance = Prisma.Decimal.max(
        0,
        invoiceTotal.minus(currentPaid)
      ).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);

      if (paymentAmount.gt(currentBalance)) {
        throw new ApiError(
          400,
          `Payment amount (${paymentAmount.toFixed(2)}) cannot exceed remaining balance (${currentBalance.toFixed(2)}).`
        );
      }

      const trimmedRef = body.referenceNumber?.trim() || null;
      if (trimmedRef) {
        const dup = await tx.payment.findFirst({
          where: {
            tenantId: ctx.tenantId,
            OR: invoice.projectId ? [{ invoiceId }, { projectId: invoice.projectId }] : [{ invoiceId }],
            referenceNumber: trimmedRef,
            status: "SUCCESS",
            reversedAt: null,
          },
          select: { id: true },
        });
        if (dup) {
          throw new ApiError(
            409,
            `A successful payment with reference "${trimmedRef}" is already recorded for this invoice or its project.`
          );
        }
      }

      const paymentNumber = await allocatePaymentNumber(ctx.tenantId, tx);

      const payment = await tx.payment.create({
        data: {
          tenantId: ctx.tenantId,
          invoiceId,
          projectId: invoice.projectId || null,
          paymentNumber,
          amount: paymentAmount,
          currency,
          paymentMethod: body.paymentMethod || "BANK_TRANSFER",
          paymentDate: body.paymentDate
            ? new Date(body.paymentDate)
            : new Date(),
          referenceNumber: trimmedRef,
          notes: body.notes || null,
          status: body.status,
          createdById: ctx.user.id,
        },
      });

      let newPaid = currentPaid;
      let newBalance = currentBalance;
      let newStatus = invoice.status;

      if (payment.status === "SUCCESS") {
        const refreshed = await refreshInvoiceLedger(tx, ctx.tenantId, invoiceId);
        if (refreshed) {
          newPaid = refreshed.paidAmount;
          newBalance = refreshed.balanceAmount;
          newStatus = refreshed.status;
        }
      }

      if (payment.status === "SUCCESS") {
        const customerIds = new Set<string>();
        if (invoice.customerId) customerIds.add(invoice.customerId);
        if (invoice.projectId) {
          const project = await tx.project.findFirst({
            where: { id: invoice.projectId, tenantId: ctx.tenantId },
            select: { customerId: true },
          });
          if (project?.customerId) customerIds.add(project.customerId);
        }
        for (const customerId of [...customerIds].sort()) {
          await syncCustomerRevenue(tx, ctx.tenantId, customerId);
        }
      }

      const paymentAmountNumber = toNumber(paymentAmount);
      const newBalanceNumber = toNumber(newBalance);
      const formattedAmt = formatCurrency(paymentAmountNumber, payment.currency);

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          action: "PAYMENT_RECORDED",
          description: `Payment ${paymentNumber} of ${formattedAmt} received (${payment.paymentMethod}) for invoice ${invoice.invoiceNumber || invoice.id.slice(0, 8)}`,
          invoiceId: invoice.id,
          projectId: invoice.projectId || undefined,
          customerId: invoice.customerId,
          companyId: invoice.companyId,
          dealId: invoice.dealId,
          metadata: {
            paymentId: payment.id,
            paymentNumber,
            amount: paymentAmountNumber,
            remainingBalance: newBalanceNumber,
            newStatus,
          },
        },
      });

      return {
        payment: {
          ...payment,
          amount: toNumber(payment.amount),
        },
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          totalAmount: toNumber(invoiceTotal),
          paidAmount: toNumber(newPaid),
          balanceAmount: newBalanceNumber,
          status: newStatus,
        },
      };
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return handleApiError(new ApiError(409, "Invoice payment state changed concurrently. Please try again."));
    }
    return handleApiError(error);
  }
}
