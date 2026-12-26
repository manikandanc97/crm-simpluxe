import { Prisma, ProjectPaymentType } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  PAYMENT_ACTIONS,
  PAYMENT_MODULE,
  PROJECT_ACTIONS,
  PROJECT_MODULE,
} from "@/lib/server/auth/permissions";
import { syncCustomerRevenue } from "@/lib/server/crm/customer-revenue";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const bodySchema = z.object({
  amount: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter a valid amount with up to two decimals."),
  paymentType: z.enum(ProjectPaymentType).optional(),
  paymentDate: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
}).strict();

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; paymentId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, PROJECT_MODULE, PROJECT_ACTIONS.VIEW_FINANCIALS);
    assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE, "You do not have permission to correct project payments.");
    const { id: projectId, paymentId } = await params;
    const raw: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid payment details.");

    const input = parsed.data;
    const amount = new Prisma.Decimal(input.amount);
    if (amount.lte(0)) throw new ApiError(400, "Payment amount must be greater than zero.");
    const paymentDate = new Date(input.paymentDate);
    const { tenantId } = ctx;

    await prisma.$transaction(async (tx) => {
      // Lock the receipt first, matching the reversal and allocation workflows.
      await tx.$queryRaw`
        SELECT "id" FROM "Payment"
        WHERE "id" = ${paymentId} AND "tenantId" = ${tenantId} AND "projectId" = ${projectId}
        FOR UPDATE
      `;
      await assertProjectNotClosedForFinancialMutation(tx, tenantId, projectId, "edit a payment");
      const project = await tx.project.findFirst({
        where: { id: projectId, tenantId, deletedAt: null },
        select: { ownerId: true, customerId: true },
      });
      if (!project) throw new ApiError(404, "Project not found.");
      assertCanAccessProjectRecord(ctx, project);

      const payment = await tx.payment.findFirst({
        where: { id: paymentId, tenantId, projectId },
        include: { allocations: { where: { tenantId }, select: { id: true }, take: 1 } },
      });
      if (!payment) throw new ApiError(404, "Payment record not found.");
      if (payment.status !== "SUCCESS" || payment.reversedAt) {
        throw new ApiError(409, "Only active receipts recorded on this project can be edited.");
      }

      const paymentType = input.paymentType ?? payment.paymentType;
      const amountChanged = !payment.amount.equals(amount);
      if (amountChanged && payment.invoiceId) {
        throw new ApiError(409, "The amount cannot change on an invoice-linked payment. You can update the payment type and date.");
      }
      if (amountChanged && payment.allocations.length > 0) {
        throw new ApiError(409, "The amount cannot change while this payment has allocations.");
      }
      if (!amountChanged && paymentType === payment.paymentType && paymentDate.getTime() === payment.paymentDate.getTime()) return;
      if (new Date(input.updatedAt).getTime() !== payment.updatedAt.getTime()) {
        throw new ApiError(409, "This payment was updated. Reopen the edit form and try again.");
      }

      await tx.payment.update({
        where: { id: paymentId, tenantId, projectId },
        data: { amount, paymentType, paymentDate },
      });
      if (amountChanged) await syncCustomerRevenue(tx, tenantId, project.customerId);
      await tx.timelineEvent.create({
        data: {
          tenantId,
          userId: ctx.user.id,
          customerId: project.customerId,
          projectId,
          action: "PAYMENT_UPDATED",
          description: `Project payment ${payment.paymentNumber} updated.`,
          metadata: {
            paymentId,
            before: {
              amount: payment.amount.toFixed(2),
              paymentType: payment.paymentType,
              paymentDate: payment.paymentDate.toISOString(),
            },
            after: { amount: amount.toFixed(2), paymentType, paymentDate: paymentDate.toISOString() },
          },
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return handleApiError(new ApiError(409, "Payment details changed during the save. Reopen the edit form and try again."));
    }
    return handleApiError(error);
  }
}
