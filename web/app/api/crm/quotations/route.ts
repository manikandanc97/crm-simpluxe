import { Prisma, QuotationStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  formatDate,
  getTenantCurrency,
  parsePagination,
  toNumber,
} from "@/lib/server/crm/formatters";
import { decryptField, encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function generateQuoteNumber(
  tenantId: string,
  tx: Prisma.TransactionClient
): Promise<string> {
  const last = await tx.quotation.findFirst({
    where: { tenantId, quoteNumber: { startsWith: "QT-" } },
    orderBy: { createdAt: "desc" },
    select: { quoteNumber: true },
  });
  const lastSeq = last?.quoteNumber
    ? parseInt(last.quoteNumber.replace("QT-", ""), 10)
    : 0;
  const nextSeq = (isNaN(lastSeq) ? 0 : lastSeq) + 1;
  return `QT-${String(nextSeq).padStart(4, "0")}`;
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { page, limit, skip, search } = parsePagination(
      request.nextUrl.searchParams,
      10,
      500
    );

    const scopeWhere: Prisma.QuotationWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: null,
    };
    const where: Prisma.QuotationWhereInput = { ...scopeWhere };
    if (search) {
      where.AND = [
        {
          OR: [
            { quoteNumber: { contains: search, mode: "insensitive" } },
            { client: { contains: search, mode: "insensitive" } },
          ],
        },
      ];
    }

    const [quotations, total, currency, allStats] = await Promise.all([
      prisma.quotation.findMany({
        where,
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
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
      }),
      prisma.quotation.count({ where }),
      getTenantCurrency(ctx.tenantId),
      prisma.quotation.groupBy({
        by: ["status"],
        where: scopeWhere,
        _count: { id: true },
        _sum: { amount: true },
      }),
    ]);

    const now = new Date();
    const expiredIds: string[] = [];
    for (const q of quotations) {
      if (
        (q.status === QuotationStatus.DRAFT ||
          q.status === QuotationStatus.SENT) &&
        q.validTill &&
        q.validTill < now
      ) {
        q.status = QuotationStatus.EXPIRED;
        expiredIds.push(q.id);
      }
    }

    if (expiredIds.length > 0) {
      await prisma.quotation.updateMany({
        where: { id: { in: expiredIds }, tenantId: ctx.tenantId },
        data: { status: QuotationStatus.EXPIRED },
      });
    }

    const totalCount = allStats.reduce((s, r) => s + r._count.id, 0);
    const totalValue = allStats.reduce(
      (s, r) => s + toNumber(r._sum.amount),
      0
    );
    const sentCount =
      allStats.find((r) => r.status === QuotationStatus.SENT)?._count.id ?? 0;
    const acceptedCount =
      allStats.find((r) => r.status === QuotationStatus.APPROVED)?._count.id ??
      0;

    return NextResponse.json({
      success: true,
      data: {
        stats: [
          { title: "Total Quotations", value: totalCount.toString() },
          {
            title: "Total Quote Value",
            value: formatCurrency(totalValue, currency),
            valueAmount: totalValue,
          },
          { title: "Sent Quotes", value: sentCount.toString() },
          { title: "Accepted Quotes", value: acceptedCount.toString() },
        ],
        quotations: quotations.map((q) => ({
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
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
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

    if (!body.leadId) {
      throw new ApiError(400, "leadId is required to create a quotation.");
    }
    if (!body.client || typeof body.client !== "string") {
      throw new ApiError(400, "client is required.");
    }

    const quotation = await prisma.$transaction(async (tx) => {
      const lead = await tx.lead.findFirst({
        where: { id: body.leadId, tenantId: ctx.tenantId, deletedAt: null },
        select: { id: true },
      });
      if (!lead) {
        throw new ApiError(404, "Lead not found.");
      }

      if (body.customerId) {
        const customer = await tx.customer.findFirst({
          where: {
            id: body.customerId,
            tenantId: ctx.tenantId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (!customer) {
          throw new ApiError(404, "Customer not found.");
        }
      }

      if (body.dealId) {
        const deal = await tx.deal.findFirst({
          where: { id: body.dealId, tenantId: ctx.tenantId, deletedAt: null },
          select: { id: true },
        });
        if (!deal) {
          throw new ApiError(404, "Deal not found.");
        }
      }

      const quoteNumber =
        body.quoteNumber?.trim() ||
        (await generateQuoteNumber(ctx.tenantId, tx));

      const created = await tx.quotation.create({
        data: {
          tenantId: ctx.tenantId,
          leadId: body.leadId!,
          ...(body.customerId ? { customerId: body.customerId } : {}),
          ...(body.dealId ? { dealId: body.dealId } : {}),
          assignedToId: body.assignedToId || ctx.user.id,
          quoteNumber,
          client: encryptField(body.client!.trim())!,
          amount: body.amount ?? 0,
          status: body.status || QuotationStatus.DRAFT,
          validTill: body.validTill ? new Date(body.validTill) : null,
          items: body.items ?? [],
          notes: encryptField(body.notes || ""),
          discount: body.discount ?? 0,
          tax: body.tax ?? 0,
        },
      });

      return {
        ...created,
        client: decryptField(created.client) || "",
        notes: decryptField(created.notes) || "",
      };
    });

    return NextResponse.json({
      success: true,
      data: quotation,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
