import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertPermission,
  INVOICE_ACTIONS,
  INVOICE_MODULE,
} from "@/lib/server/auth/permissions";
import { assertProjectNotClosedForFinancialMutation } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.UPDATE);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      recipientEmail?: string;
      subject?: string;
      message?: string;
    };

    const result = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, tenantId: ctx.tenantId },
        include: { customer: true },
      });
      if (!invoice) {
        throw new ApiError(404, "Invoice not found.");
      }

      await assertProjectNotClosedForFinancialMutation(
        tx,
        ctx.tenantId,
        invoice.projectId,
        "send an invoice"
      );

      const nextStatus =
        invoice.status === "DRAFT" ? "SENT" : invoice.status;

      const updated = await tx.invoice.update({
        where: { id, tenantId: ctx.tenantId },
        data: {
          status: nextStatus,
          sentAt: new Date(),
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          action: "INVOICE_SENT",
          description: `Invoice ${invoice.invoiceNumber || id.slice(0, 8)} marked as sent${body.recipientEmail ? ` (${body.recipientEmail})` : ""}.`,
          invoiceId: invoice.id,
          customerId: invoice.customerId,
          companyId: invoice.companyId,
          dealId: invoice.dealId,
          metadata: {
            recipientEmail: body.recipientEmail ?? null,
            emailDeliverySkipped: true,
            demoMode: ctx.isDemo,
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      message: ctx.isDemo
        ? "Invoice marked as sent (outbound email is disabled in the demo workspace)."
        : "Invoice marked as sent (email queue skipped in serverless mode).",
      data: result,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
