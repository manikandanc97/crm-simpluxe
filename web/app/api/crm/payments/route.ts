import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  parsePagination,
  toNumber,
} from "@/lib/server/crm/formatters";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const sp = request.nextUrl.searchParams;
    const { page, limit, skip } = parsePagination(sp, 20, 1000);
    const invoiceId = sp.get("invoiceId")?.trim() || undefined;
    const projectId = sp.get("projectId")?.trim() || undefined;
    const status = sp.get("status")?.trim() || undefined;

    const where: Prisma.PaymentWhereInput = {
      tenantId: ctx.tenantId,
      ...(invoiceId ? { invoiceId } : {}),
      ...(projectId ? { projectId } : {}),
      ...(status ? { status } : {}),
    };

    const currency = ctx.tenantUser.tenant.currency || "INR";
    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { paymentDate: "desc" },
        skip,
        take: limit,
        include: {
          invoice: {
            select: {
              id: true,
              invoiceNumber: true,
              totalAmount: true,
              status: true,
              customer: { select: { id: true, name: true, company: true } },
            },
          },
          createdBy: {
            select: { id: true, name: true, email: true },
          },
        },
      }),
      prisma.payment.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      payments: payments.map((p) => ({
        id: p.id,
        tenantId: p.tenantId,
        invoiceId: p.invoiceId,
        projectId: p.projectId,
        paymentType: p.paymentType,
        paymentNumber: p.paymentNumber,
        amount: toNumber(p.amount),
        amountFormatted: formatCurrency(
          toNumber(p.amount),
          p.currency || currency
        ),
        currency: p.currency || currency,
        paymentMethod: p.paymentMethod,
        paymentDate: p.paymentDate.toISOString(),
        referenceNumber: p.referenceNumber,
        notes: p.notes,
        status: p.status,
        reversedAt: p.reversedAt?.toISOString() ?? null,
        reversalReason: p.reversalReason,
        receiptUrl: p.receiptUrl,
        invoice: p.invoice
          ? {
              id: p.invoice.id,
              invoiceNumber: p.invoice.invoiceNumber,
              totalAmount: toNumber(p.invoice.totalAmount),
              status: p.invoice.status,
              customer: p.invoice.customer,
            }
          : null,
        createdBy: p.createdBy,
        createdAt: p.createdAt.toISOString(),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
