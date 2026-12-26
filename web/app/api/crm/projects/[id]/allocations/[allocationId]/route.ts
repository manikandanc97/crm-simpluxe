import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, PAYMENT_ACTIONS, PAYMENT_MODULE } from "@/lib/server/auth/permissions";
import { refreshInvoiceLedger } from "@/lib/server/finance/invoice-ledger";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string; allocationId: string }> }) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE, "You do not have permission to remove payment allocations.");
    const { id: projectId, allocationId } = await context.params;
    await prisma.$transaction(async (tx) => {
      const allocationLookup = await tx.projectPaymentAllocation.findFirst({
        where: { id: allocationId, tenantId: ctx.tenantId },
        select: { paymentId: true, invoiceId: true, scheduleId: true, payment: { select: { projectId: true } } },
      });
      if (!allocationLookup || allocationLookup.payment.projectId !== projectId) {
        throw new ApiError(404, "Payment allocation not found.");
      }

      await tx.$queryRaw`SELECT "id" FROM "Payment" WHERE "id" = ${allocationLookup.paymentId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      if (allocationLookup.invoiceId) {
        await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "id" = ${allocationLookup.invoiceId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      }
      if (allocationLookup.scheduleId) {
        await tx.$queryRaw`SELECT "id" FROM "ProjectPaymentSchedule" WHERE "id" = ${allocationLookup.scheduleId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
      }
      await tx.$queryRaw`SELECT "id" FROM "Project" WHERE "id" = ${projectId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;

      const project = await tx.project.findFirst({ where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null }, select: { ownerId: true, status: true } });
      if (!project) throw new ApiError(404, "Project not found.");
      assertCanAccessProjectRecord(ctx, project);
      if (project.status === "CLOSED") throw new ApiError(409, "Reopen the project before changing allocations.");

      const allocation = await tx.projectPaymentAllocation.findFirst({
        where: { id: allocationId, tenantId: ctx.tenantId },
        include: { payment: { select: { projectId: true } } },
      });
      if (!allocation || allocation.payment.projectId !== projectId) throw new ApiError(404, "Payment allocation not found.");

      await tx.projectPaymentAllocation.delete({ where: { id: allocationId, tenantId: ctx.tenantId } });
      if (allocation.invoiceId) {
        await refreshInvoiceLedger(tx, ctx.tenantId, allocation.invoiceId);
      }
      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          projectId,
          invoiceId: allocation.invoiceId,
          action: "PAYMENT_ALLOCATION_REMOVED",
          description: "A payment allocation was removed.",
          metadata: {
            allocationId,
            paymentId: allocation.paymentId,
            amount: allocation.amount.toFixed(2),
            scheduleId: allocation.scheduleId,
          },
        },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, removed: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return handleApiError(new ApiError(409, "Payment allocation state changed concurrently. Please try again."));
    }
    return handleApiError(error);
  }
}
