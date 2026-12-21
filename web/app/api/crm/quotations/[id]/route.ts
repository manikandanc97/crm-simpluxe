import { Prisma, QuotationStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  formatDate,
  getTenantCurrency,
  toNumber,
} from "@/lib/server/crm/formatters";
import { decryptField, encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const [q, currency] = await Promise.all([
      prisma.quotation.findFirst({
        where: { id, tenantId: ctx.tenantId, deletedAt: null },
        include: {
          lead: {
            select: {
              id: true,
              name: true,
              company: true,
              email: true,
              phone: true,
            },
          },
        },
      }),
      getTenantCurrency(ctx.tenantId),
    ]);

    if (!q) {
      throw new ApiError(404, "Quotation not found.");
    }

    return NextResponse.json({
      success: true,
      data: {
        id: q.id,
        quoteId: q.quoteNumber,
        client: decryptField(q.client) || "",
        leadId: q.leadId,
        leadName: q.lead?.name
          ? decryptField(q.lead.name) || ""
          : decryptField(q.client) || "",
        leadDetails: q.lead
          ? {
              name: decryptField(q.lead.name) || "",
              email: decryptField(q.lead.email) || "",
              phone: decryptField(q.lead.phone),
              company: decryptField(q.lead.company) || "",
            }
          : undefined,
        amount: formatCurrency(toNumber(q.amount), currency),
        amountValue: toNumber(q.amount),
        status: q.status,
        validTill: formatDate(q.validTill || new Date()),
        validTillValue: q.validTill
          ? new Date(q.validTill).toISOString()
          : null,
        items: q.items,
        notes: decryptField(q.notes) || "",
        discount: toNumber(q.discount),
        tax: toNumber(q.tax),
      },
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
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      leadId?: string;
      customerId?: string;
      dealId?: string;
      assignedToId?: string;
      quoteNumber?: string;
      client?: string;
      amount?: number | string;
      status?: QuotationStatus;
      validTill?: string | null;
      items?: Prisma.InputJsonValue;
      notes?: string;
      discount?: number | string;
      tax?: number | string;
    };

    const existing = await prisma.quotation.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Quotation not found.");
    }

    const updated = await prisma.quotation.update({
      where: { id },
      data: {
        ...(body.client ? { client: encryptField(body.client) ?? body.client } : {}),
        ...(body.leadId ? { leadId: body.leadId } : {}),
        ...(body.customerId ? { customerId: body.customerId } : {}),
        ...(body.dealId ? { dealId: body.dealId } : {}),
        ...(body.assignedToId ? { assignedToId: body.assignedToId } : {}),
        ...(body.amount !== undefined ? { amount: body.amount } : {}),
        ...(body.status ? { status: body.status } : {}),
        ...(body.validTill !== undefined
          ? { validTill: body.validTill ? new Date(body.validTill) : null }
          : {}),
        ...(body.quoteNumber ? { quoteNumber: body.quoteNumber } : {}),
        ...(body.items !== undefined ? { items: body.items } : {}),
        ...(body.notes !== undefined ? { notes: encryptField(body.notes) } : {}),
        ...(body.discount !== undefined ? { discount: body.discount } : {}),
        ...(body.tax !== undefined ? { tax: body.tax } : {}),
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        client: decryptField(updated.client) || "",
        notes: decryptField(updated.notes) || "",
      },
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
    const { id } = await context.params;

    const existing = await prisma.quotation.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Quotation not found.");
    }

    await prisma.quotation.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({
      success: true,
      data: { id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
