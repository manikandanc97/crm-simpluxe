import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  type UpdateDealPayload,
  updateDealForTenant,
} from "@/lib/server/crm/deals";
import { decryptField } from "@/lib/server/encryption";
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

    const deal = await prisma.deal.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      include: {
        company: {
          select: {
            id: true,
            name: true,
            industry: true,
            website: true,
            email: true,
            phone: true,
          },
        },
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            company: true,
            status: true,
          },
        },
        owner: { select: { id: true, name: true, email: true } },
        tasks: {
          where: { deletedAt: null },
          take: 50,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            status: true,
            priority: true,
            dueDate: true,
            createdAt: true,
          },
        },
        meetings: {
          take: 20,
          orderBy: { startTime: "desc" },
          select: {
            id: true,
            title: true,
            startTime: true,
            endTime: true,
            status: true,
            location: true,
          },
        },
        quotations: {
          where: { deletedAt: null },
          take: 20,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            quoteNumber: true,
            status: true,
            amount: true,
            validTill: true,
            createdAt: true,
          },
        },
        invoices: {
          take: 20,
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            invoiceNumber: true,
            status: true,
            totalAmount: true,
            dueDate: true,
            createdAt: true,
          },
        },
        timelineEvents: {
          orderBy: { createdAt: "desc" },
          take: 50,
          select: {
            id: true,
            action: true,
            description: true,
            createdAt: true,
            userId: true,
          },
        },
      },
    });

    if (!deal) {
      throw new ApiError(404, "Deal not found.");
    }

    return NextResponse.json({
      success: true,
      data: {
        ...deal,
        company: deal.company
          ? {
              ...deal.company,
              name: decryptField(deal.company.name) || "",
              email: decryptField(deal.company.email),
              phone: decryptField(deal.company.phone),
            }
          : null,
        customer: deal.customer
          ? {
              ...deal.customer,
              name: decryptField(deal.customer.name) || "",
              email: decryptField(deal.customer.email),
              company: decryptField(deal.customer.company) || "",
            }
          : null,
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
    const body = (await request.json().catch(() => ({}))) as UpdateDealPayload;

    const updated = await updateDealForTenant(
      ctx.tenantId,
      id,
      ctx.user.id,
      body
    );

    return NextResponse.json({
      success: true,
      data: updated,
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

    const existing = await prisma.deal.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Deal not found.");
    }

    const deleted = await prisma.deal.update({
      where: { id, tenantId: ctx.tenantId },
      data: { deletedAt: new Date(), status: "INACTIVE" },
    });

    return NextResponse.json({
      success: true,
      data: { id: deleted.id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
