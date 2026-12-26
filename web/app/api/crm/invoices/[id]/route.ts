import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertPermission,
  INVOICE_ACTIONS,
  INVOICE_MODULE,
} from "@/lib/server/auth/permissions";
import {
  assertProjectNotClosedForFinancialMutation,
  resolveAndValidateProjectLink,
} from "@/lib/server/crm/projects";
import { calculateInvoiceTotals } from "@/lib/server/finance/invoice-calculation";
import {
  assertRelatedRecordsBelongToTenant,
  computeInvoicePaymentSummary,
  decryptInvoiceRelations,
  getInvoiceByIdForTenant,
} from "@/lib/server/finance/invoice-helpers";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_INVOICE_STATUSES = [
  "DRAFT",
  "SENT",
  "VIEWED",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "CANCELLED",
  "VOID",
  "REFUNDED",
];

const PAYMENT_MANAGED_STATUSES = new Set(["PAID", "PARTIALLY_PAID", "OVERDUE"]);

const ALLOWED_STATUS_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["SENT", "CANCELLED", "VOID"],
  SENT: ["VIEWED", "CANCELLED", "VOID"],
  VIEWED: ["CANCELLED", "VOID"],
  PARTIALLY_PAID: ["CANCELLED", "VOID"],
  OVERDUE: ["SENT", "VIEWED", "CANCELLED", "VOID"],
  PAID: ["REFUNDED"],
  CANCELLED: [],
  VOID: [],
  REFUNDED: [],
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const invoice = await getInvoiceByIdForTenant(ctx.tenantId, id);
    if (!invoice) {
      return NextResponse.json(
        { success: false, message: "Invoice not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: invoice,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.UPDATE);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      customerId?: string;
      companyId?: string;
      dealId?: string;
      projectId?: string | null;
      quotationId?: string;
      invoiceDate?: string;
      dueDate?: string;
      paymentTerms?: string;
      status?: string;
      notes?: string;
      termsAndConditions?: string;
      discountType?: "PERCENTAGE" | "FIXED";
      discountValue?: number;
      customerBillingAddress?: Record<string, unknown>;
      items?: Array<{
        productId?: string;
        name: string;
        description?: string;
        quantity: number;
        unit?: string;
        unitPrice: number;
        discountType?: "PERCENTAGE" | "FIXED";
        discountValue?: number;
        taxRate?: number;
        sortOrder?: number;
      }>;
    };

    // Fast path: status-only update
    if (body.status && Object.keys(body).length === 1) {
      const upper = body.status.toUpperCase();
      if (!VALID_INVOICE_STATUSES.includes(upper)) {
        throw new ApiError(
          400,
          `Invalid invoice status '${body.status}'. Must be one of: ${VALID_INVOICE_STATUSES.join(", ")}`
        );
      }

      const updated = await prisma.$transaction(async (tx) => {
        const existing = await tx.invoice.findFirst({
          where: { id, tenantId: ctx.tenantId },
          select: {
            id: true,
            projectId: true,
            customerId: true,
            companyId: true,
            dealId: true,
            invoiceNumber: true,
            status: true,
            issuedAt: true,
          },
        });
        if (!existing) {
          throw new ApiError(404, "Invoice not found.");
        }

        const currentStatus = String(existing.status || "DRAFT").toUpperCase();
        if (upper !== currentStatus) {
          if (PAYMENT_MANAGED_STATUSES.has(upper)) {
            throw new ApiError(
              400,
              `Cannot manually set invoice status to ${upper}. Payment statuses are managed automatically through the Payment Ledger.`
            );
          }
          const allowed = ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [];
          if (!allowed.includes(upper)) {
            throw new ApiError(
              400,
              `Invalid invoice status transition from ${currentStatus} to ${upper}.`
            );
          }
        }

        await assertProjectNotClosedForFinancialMutation(
          tx,
          ctx.tenantId,
          existing.projectId,
          "change invoice status"
        );

        const next = await tx.invoice.update({
          where: { id, tenantId: ctx.tenantId },
          data: {
            status: upper,
            ...(upper === "SENT"
              ? {
                  sentAt: new Date(),
                  ...(!existing.issuedAt ? { issuedAt: new Date() } : {}),
                }
              : {}),
            ...(upper === "VIEWED" ? { viewedAt: new Date() } : {}),
            ...(upper === "CANCELLED" || upper === "VOID"
              ? { cancelledAt: new Date(), balanceAmount: 0 }
              : {}),
          },
        });

        if (upper === "CANCELLED" || upper === "VOID") {
          await tx.timelineEvent.create({
            data: {
              tenantId: ctx.tenantId,
              userId: ctx.user.id,
              action: upper === "VOID" ? "INVOICE_VOIDED" : "INVOICE_CANCELLED",
              description: `Invoice ${existing.invoiceNumber || id.slice(0, 8)} marked as ${upper}.`,
              invoiceId: existing.id,
              customerId: existing.customerId,
              companyId: existing.companyId,
              dealId: existing.dealId,
              projectId: existing.projectId,
              metadata: {
                previousStatus: existing.status,
                newStatus: upper,
              },
            },
          });
        } else if (upper === "SENT" && currentStatus === "DRAFT") {
          await tx.timelineEvent.create({
            data: {
              tenantId: ctx.tenantId,
              userId: ctx.user.id,
              action: "INVOICE_SENT",
              description: `Invoice ${existing.invoiceNumber || id.slice(0, 8)} marked as SENT.`,
              invoiceId: existing.id,
              customerId: existing.customerId,
              companyId: existing.companyId,
              dealId: existing.dealId,
              projectId: existing.projectId,
              metadata: {
                previousStatus: currentStatus,
                newStatus: upper,
              },
            },
          });
        }

        return next;
      });

      return NextResponse.json({
        success: true,
        data: updated,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findFirst({
        where: { id, tenantId: ctx.tenantId },
        include: {
          items: true,
          payments: { select: { id: true, amount: true, status: true, reversedAt: true } },
          paymentAllocations: {
            where: { tenantId: ctx.tenantId },
            select: {
              id: true,
              paymentId: true,
              amount: true,
              payment: { select: { invoiceId: true, status: true, reversedAt: true } },
            },
          },
        },
      });
      if (!existing) {
        throw new ApiError(404, "Invoice not found.");
      }
      const existingStatus = String(existing.status || "").toUpperCase();
      if (existingStatus !== "DRAFT") {
        throw new ApiError(
          400,
          `Issued invoices (${existingStatus}) are locked and cannot be directly modified. Cancel and reissue instead to preserve financial integrity.`
        );
      }

      await assertProjectNotClosedForFinancialMutation(
        tx,
        ctx.tenantId,
        existing.projectId,
        "modify an invoice"
      );

      await assertRelatedRecordsBelongToTenant(tx, ctx.tenantId, {
        customerId: body.customerId,
        companyId: body.companyId,
        dealId: body.dealId,
        projectId: body.projectId,
        quotationId: body.quotationId,
        productIds: body.items?.map((item) => item.productId),
      });

      const nextCustomerId =
        body.customerId !== undefined ? body.customerId || null : existing.customerId;
      const nextCompanyId =
        body.companyId !== undefined ? body.companyId || null : existing.companyId;
      const nextDealId =
        body.dealId !== undefined ? body.dealId || null : existing.dealId;

      const shouldResolveProjectLink =
        body.projectId !== undefined ||
        body.dealId !== undefined ||
        body.customerId !== undefined ||
        body.companyId !== undefined;

      const projectLink = shouldResolveProjectLink
        ? await resolveAndValidateProjectLink(tx, ctx.tenantId, {
            projectId:
              body.projectId === undefined
                ? existing.projectId === null && body.dealId !== undefined
                  ? undefined
                  : existing.projectId
                : body.projectId || null,
            dealId: nextDealId,
            customerId: nextCustomerId,
            companyId: nextCompanyId,
            autoLinkFromDeal:
              body.projectId === undefined && body.dealId !== undefined,
          })
        : {
            projectId: existing.projectId,
            dealId: existing.dealId,
            autoLinked: false,
          };

      if (projectLink.projectId && projectLink.projectId !== existing.projectId) {
        await assertProjectNotClosedForFinancialMutation(
          tx,
          ctx.tenantId,
          projectLink.projectId,
          "attach an invoice"
        );
      }

      let calcUpdate: Prisma.InvoiceUncheckedUpdateInput = {};
      if (body.items && body.items.length > 0) {
        const settings = await tx.tenantInvoiceSettings.findUnique({
          where: { tenantId: ctx.tenantId },
        });
        const custState =
          typeof body.customerBillingAddress?.state === "string"
            ? body.customerBillingAddress.state
            : "";
        const isInterState = Boolean(
          settings?.state &&
            custState &&
            settings.state.trim().toLowerCase() !==
              custState.trim().toLowerCase()
        );

        const paymentSummary = computeInvoicePaymentSummary({
          status: existing.status,
          totalAmount: existing.totalAmount,
          amount: existing.amount,
          dueDate: existing.dueDate,
          payments: existing.payments,
          paymentAllocations: existing.paymentAllocations,
        });
        const currentPaid = paymentSummary.paidAmount;
        const calc = calculateInvoiceTotals({
          items: body.items,
          invoiceDiscountType:
            body.discountType ||
            (existing.discountType as "PERCENTAGE" | "FIXED" | undefined),
          invoiceDiscountValue: body.discountValue ?? existing.discountValue,
          isInterState,
          paidAmount: currentPaid,
        });
        if (new Prisma.Decimal(calc.totalAmount).lt(currentPaid)) {
          throw new ApiError(
            409,
            `Invoice total (${new Prisma.Decimal(calc.totalAmount).toFixed(2)}) cannot be less than already paid amount (${new Prisma.Decimal(currentPaid).toFixed(2)}).`
          );
        }

        await tx.invoiceItem.deleteMany({ where: { invoiceId: id } });

        calcUpdate = {
          amount: calc.totalAmount,
          subtotal: calc.subtotal,
          discountType: calc.discountType,
          discountValue: calc.discountValue,
          discountAmount: calc.discountAmount,
          taxableAmount: calc.taxableAmount,
          cgstAmount: calc.cgstAmount,
          sgstAmount: calc.sgstAmount,
          igstAmount: calc.igstAmount,
          otherTaxAmount: calc.otherTaxAmount,
          roundOff: calc.roundOff,
          totalAmount: calc.totalAmount,
          paidAmount: currentPaid,
          balanceAmount: calc.balanceAmount,
          items: {
            create: calc.items.map((it, idx) => ({
              productId: it.productId || null,
              name: it.name,
              description: it.description || null,
              quantity: it.quantity,
              unit: it.unit || "unit",
              unitPrice: it.unitPrice,
              discountType: it.discountType || null,
              discountValue: it.discountValue || 0,
              discountAmount: it.discountAmount,
              taxRate: it.taxRate,
              taxAmount: it.taxAmount,
              lineTotal: it.lineTotal,
              sortOrder: it.sortOrder ?? idx,
            })),
          },
        };
      }

      let nextStatusUpdate: Prisma.InvoiceUncheckedUpdateInput = {};
      if (body.status) {
        const upper = body.status.toUpperCase();
        if (!VALID_INVOICE_STATUSES.includes(upper)) {
          throw new ApiError(
            400,
            `Invalid invoice status '${body.status}'. Must be one of: ${VALID_INVOICE_STATUSES.join(", ")}`
          );
        }
        if (upper !== existingStatus) {
          if (PAYMENT_MANAGED_STATUSES.has(upper)) {
            throw new ApiError(
              400,
              `Cannot manually set invoice status to ${upper}. Payment statuses are managed automatically through the Payment Ledger.`
            );
          }
          const allowed = ALLOWED_STATUS_TRANSITIONS[existingStatus] ?? [];
          if (!allowed.includes(upper)) {
            throw new ApiError(
              400,
              `Invalid invoice status transition from ${existingStatus} to ${upper}.`
            );
          }
          nextStatusUpdate = {
            status: upper,
            ...(upper === "SENT"
              ? {
                  sentAt: new Date(),
                  ...(!existing.issuedAt ? { issuedAt: new Date() } : {}),
                }
              : {}),
            ...(upper === "VIEWED" ? { viewedAt: new Date() } : {}),
            ...(upper === "CANCELLED" || upper === "VOID"
              ? { cancelledAt: new Date(), balanceAmount: 0 }
              : {}),
          };
        }
      }

      return tx.invoice.update({
        where: { id, tenantId: ctx.tenantId },
        data: {
          ...(body.customerId !== undefined
            ? { customerId: body.customerId || null }
            : {}),
          ...(body.companyId !== undefined
            ? { companyId: body.companyId || null }
            : {}),
          ...(body.dealId !== undefined || projectLink.dealId !== existing.dealId
            ? { dealId: projectLink.dealId }
            : {}),
          ...(body.projectId !== undefined || projectLink.projectId !== existing.projectId
            ? { projectId: projectLink.projectId }
            : {}),
          ...(body.quotationId !== undefined
            ? { quotationId: body.quotationId || null }
            : {}),
          ...(body.dueDate !== undefined
            ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
            : {}),
          ...(body.invoiceDate !== undefined
            ? {
                invoiceDate: body.invoiceDate
                  ? new Date(body.invoiceDate)
                  : undefined,
              }
            : {}),
          ...(body.paymentTerms !== undefined
            ? { paymentTerms: body.paymentTerms }
            : {}),
          ...nextStatusUpdate,
          ...(body.notes !== undefined ? { notes: body.notes } : {}),
          ...(body.termsAndConditions !== undefined
            ? { termsAndConditions: body.termsAndConditions }
            : {}),
          ...(body.customerBillingAddress !== undefined
            ? {
                customerBillingAddress:
                  body.customerBillingAddress as Prisma.InputJsonValue,
              }
            : {}),
          ...calcUpdate,
        },
        include: {
          items: true,
          customer: true,
          company: true,
          payments: true,
        },
      });
    });

    return NextResponse.json({
      success: true,
      data: decryptInvoiceRelations(updated),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.DELETE);
    const { id } = await context.params;

    await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findFirst({
        where: { id, tenantId: ctx.tenantId },
        include: {
          payments: { select: { id: true } },
          paymentAllocations: { where: { tenantId: ctx.tenantId }, select: { id: true } },
        },
      });
      if (!invoice) {
        throw new ApiError(404, "Invoice not found.");
      }

      await assertProjectNotClosedForFinancialMutation(
        tx,
        ctx.tenantId,
        invoice.projectId,
        "delete an invoice"
      );

      if (String(invoice.status || "").toUpperCase() !== "DRAFT") {
        throw new ApiError(
          400,
          "Only draft invoices can be permanently deleted. Please cancel or void issued invoices instead to maintain financial audit integrity."
        );
      }

      if (invoice.payments.length > 0 || invoice.paymentAllocations.length > 0) {
        throw new ApiError(
          400,
          "Cannot delete an invoice with recorded or allocated payments. Please cancel or void the invoice instead to maintain financial audit integrity."
        );
      }

      await tx.invoice.delete({ where: { id, tenantId: ctx.tenantId } });
    });

    return NextResponse.json({
      success: true,
      data: { id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
