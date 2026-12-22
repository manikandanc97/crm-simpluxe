import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertCanAccessProjectRecord, assertPermission, PAYMENT_ACTIONS, PAYMENT_MODULE } from "@/lib/server/auth/permissions";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export async function DELETE(request: NextRequest, context: { params: Promise<{ id: string; allocationId: string }> }) {
  try {
    const ctx = await requireAuthContext(request); assertPermission(ctx, PAYMENT_MODULE, PAYMENT_ACTIONS.DELETE, "You do not have permission to remove payment allocations.");
    const { id: projectId, allocationId } = await context.params;
    await prisma.$transaction(async (tx) => {
      const project = await tx.project.findFirst({ where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null }, select: { ownerId: true, status: true } }); if (!project) throw new ApiError(404, "Project not found."); assertCanAccessProjectRecord(ctx, project);
      if (project.status === "CLOSED") throw new ApiError(409, "Reopen the project before changing allocations.");
      const allocation = await tx.projectPaymentAllocation.findFirst({ where: { id: allocationId, tenantId: ctx.tenantId }, include: { payment: { select: { projectId: true } } } });
      if (!allocation || allocation.payment.projectId !== projectId) throw new ApiError(404, "Payment allocation not found.");
      await tx.projectPaymentAllocation.delete({ where: { id: allocationId, tenantId: ctx.tenantId } });
      if (allocation.invoiceId) {
        const invoice = await tx.invoice.findFirst({ where: { id: allocation.invoiceId, tenantId: ctx.tenantId } });
        if (invoice) {
          const direct = await tx.payment.aggregate({ where: { tenantId: ctx.tenantId, invoiceId: invoice.id, status: "SUCCESS", reversedAt: null }, _sum: { amount: true } });
          const extra = await tx.projectPaymentAllocation.aggregate({ where: { tenantId: ctx.tenantId, invoiceId: invoice.id, payment: { invoiceId: null, status: "SUCCESS", reversedAt: null } }, _sum: { amount: true } });
          const paid = new Prisma.Decimal(direct._sum.amount ?? 0).plus(extra._sum.amount ?? 0).toDecimalPlaces(2); const total = new Prisma.Decimal(invoice.totalAmount ?? invoice.amount); const balance = Prisma.Decimal.max(0, total.minus(paid));
          const status = balance.eq(0) && total.gt(0) ? "PAID" : paid.gt(0) ? "PARTIALLY_PAID" : invoice.sentAt ? "SENT" : "DRAFT";
          await tx.invoice.update({ where: { id: invoice.id, tenantId: ctx.tenantId }, data: { paidAmount: paid, balanceAmount: balance, status, paidAt: status === "PAID" ? invoice.paidAt ?? new Date() : null } });
        }
      }
      await tx.timelineEvent.create({ data: { tenantId: ctx.tenantId, userId: ctx.user.id, projectId, invoiceId: allocation.invoiceId, action: "PAYMENT_ALLOCATION_REMOVED", description: "A payment allocation was removed.", metadata: { allocationId, paymentId: allocation.paymentId, amount: allocation.amount.toFixed(2), scheduleId: allocation.scheduleId } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({ success: true, removed: true });
  } catch (error) { return handleApiError(error); }
}
