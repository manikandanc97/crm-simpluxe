import { CustomerStatus, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { parsePagination } from "@/lib/server/crm/formatters";
import {
  decryptField,
  encryptField,
  encryptWithHash,
  hashField,
} from "@/lib/server/encryption";
import { searchPage } from "@/lib/server/crm/search-page";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const activeDealWhere = {
  deletedAt: null,
  stage: { not: "LOST" as const },
} satisfies Prisma.DealWhereInput;

const customerSelect = {
  id: true,
  tenantId: true,
  assignedToId: true,
  name: true,
  company: true,
  email: true,
  status: true,
  revenue: true,
  lastContactAt: true,
  createdAt: true,
  updatedAt: true,
  leadId: true,
  companyId: true,
  _count: {
    select: { deals: { where: activeDealWhere } },
  },
  deals: {
    where: activeDealWhere,
    select: { value: true, stage: true },
  },
  companyRecord: {
    select: { phone: true, industry: true, deletedAt: true },
  },
  quotations: {
    where: {
      deletedAt: null,
      OR: [{ customerPhone: { not: null } }, { industry: { not: null } }],
    },
    orderBy: { createdAt: "desc" as const },
    take: 10,
    select: { customerPhone: true, industry: true },
  },
  leads: {
    where: { deletedAt: null, phone: { not: null } },
    orderBy: { createdAt: "desc" as const },
    take: 1,
    select: { phone: true },
  },
};

function mapCustomerRow(c: {
  id: string;
  tenantId: string;
  assignedToId: string | null;
  name: string;
  company: string;
  email: string | null;
  status: CustomerStatus;
  revenue: Prisma.Decimal;
  lastContactAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  leadId: string | null;
  companyId: string | null;
  _count?: { deals: number };
  deals?: Array<{ value: Prisma.Decimal; stage: string }>;
  companyRecord?: { phone: string | null; industry: string | null; deletedAt: Date | null } | null;
  quotations?: Array<{ customerPhone: string | null; industry: string | null }>;
  leads?: Array<{ phone: string | null }>;
}) {
  const wonDealValue = (c.deals || [])
    .filter((d) => d.stage === "WON")
    .reduce((sum, d) => sum + Number(d.value || 0), 0);
  const collectedRevenue = Number(c.revenue || 0);
  const quotationPhone = c.quotations
    ?.map((q) => decryptField(q.customerPhone)?.trim() || "")
    .find(Boolean);
  const leadPhone = decryptField(c.leads?.[0]?.phone)?.trim() || "";
  const companyPhone =
    !c.companyRecord?.deletedAt
      ? decryptField(c.companyRecord?.phone)?.trim() || ""
      : "";
  const phone = quotationPhone || leadPhone || companyPhone || null;

  const quotationIndustry = c.quotations
    ?.map((q) => q.industry?.trim() || "")
    .find(Boolean);
  const companyIndustry =
    !c.companyRecord?.deletedAt ? c.companyRecord?.industry?.trim() || "" : "";
  const industry = quotationIndustry || companyIndustry || null;

  return {
    id: c.id,
    tenantId: c.tenantId,
    assignedToId: c.assignedToId,
    name: decryptField(c.name) || "",
    email: decryptField(c.email),
    phone,
    industry,
    company: decryptField(c.company) || "",
    status: c.status,
    revenue: c.revenue,
    lastContactAt: c.lastContactAt,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    leadId: c.leadId,
    companyId: c.companyId,
    dealsCount: c._count?.deals || 0,
    wonDealValue,
    collectedRevenue,
    revenueValue: collectedRevenue,
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { page, limit, skip, search } = parsePagination(
      request.nextUrl.searchParams,
      10,
      500
    );
    const statusParam = request.nextUrl.searchParams.get("status")?.trim();

    const where: Prisma.CustomerWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: null,
      ...(statusParam && statusParam !== "ALL"
        ? { status: statusParam as CustomerStatus }
        : {}),
    };

    if (search) {
      if (search.includes("@")) {
        const emailHash = hashField(search);
        const emailWhere: Prisma.CustomerWhereInput = {
          ...where,
          emailHash,
        };

        const [customers, total] = await Promise.all([
          prisma.customer.findMany({
            where: emailWhere,
            orderBy: { createdAt: "desc" },
            skip,
            take: limit,
            select: customerSelect,
          }),
          prisma.customer.count({ where: emailWhere }),
        ]);

        if (total > 0) {
          return NextResponse.json({
            success: true,
            data: {
              customers: customers.map((c) => mapCustomerRow(c)),
              pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit),
              },
            },
          });
        }
      }

      const q = search.toLowerCase();
      const { rows: matchedStubs, total } = await searchPage(
        (take, after) => prisma.customer.findMany({
          where,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          ...(after ? { cursor: { id: after }, skip: 1 } : {}),
          take,
          select: { id: true, name: true, company: true, email: true },
        }),
        (customer) => [customer.name, customer.company, customer.email].some(
          (field) => (decryptField(field) || "").toLowerCase().includes(q)
        ),
        skip,
        limit
      );

      const matchedIds = matchedStubs.map((row) => row.id);
      const detailedRows = matchedIds.length
        ? await prisma.customer.findMany({
            where: { id: { in: matchedIds }, tenantId: ctx.tenantId },
            select: customerSelect,
          })
        : [];
      const rowById = new Map(detailedRows.map((row) => [row.id, row]));
      const rows = matchedIds
        .map((id) => rowById.get(id))
        .filter((row): row is NonNullable<typeof row> => Boolean(row));

      return NextResponse.json({
        success: true,
        data: {
          customers: rows.map((c) => mapCustomerRow(c)),
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
      });
    }

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: customerSelect,
      }),
      prisma.customer.count({ where }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        customers: customers.map((c) => mapCustomerRow(c)),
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
      name?: string;
      company?: string;
      email?: string | null;
      revenue?: number | string;
      status?: CustomerStatus;
      companyId?: string | null;
    };

    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      throw new ApiError(400, "Customer name is required.");
    }

    const { encrypted: encEmail, hash: emailHash } = encryptWithHash(body.email);

    const customer = await prisma.customer.create({
      data: {
        name: encryptField(body.name.trim())!,
        company: encryptField(body.company?.trim() || "")!,
        email: encEmail,
        emailHash,
        tenantId: ctx.tenantId,
        companyId: body.companyId ?? null,
        revenue: body.revenue ?? 0,
        status: body.status || CustomerStatus.ACTIVE,
        assignedToId: ctx.user.id,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        ...customer,
        name: decryptField(customer.name) || "",
        company: decryptField(customer.company) || "",
        email: decryptField(customer.email),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
