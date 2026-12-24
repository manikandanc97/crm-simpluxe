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
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    select: { deals: { where: { status: { not: "LOST" } } } },
  },
  deals: {
    where: { stage: { not: "LOST" as const } },
    select: { value: true, stage: true },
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
}, alreadyDecrypted = false) {
  const wonDealValue = (c.deals || [])
    .filter((d) => d.stage === "WON")
    .reduce((sum, d) => sum + Number(d.value || 0), 0);
  const collectedRevenue = Number(c.revenue || 0);

  return {
    id: c.id,
    tenantId: c.tenantId,
    assignedToId: c.assignedToId,
    name: alreadyDecrypted ? c.name : decryptField(c.name) || "",
    email: alreadyDecrypted ? c.email : decryptField(c.email),
    company: alreadyDecrypted ? c.company : decryptField(c.company) || "",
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

      const candidates = await prisma.customer.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 250,
        select: customerSelect,
      });

      const q = search.toLowerCase();
      const matched = candidates
        .map((c) => ({
          ...c,
          name: decryptField(c.name) || "",
          company: decryptField(c.company) || "",
          email: decryptField(c.email),
        }))
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.company.toLowerCase().includes(q) ||
            (c.email || "").toLowerCase().includes(q)
        );

      const total = matched.length;
      const sliced = matched.slice(skip, skip + limit);

      return NextResponse.json({
        success: true,
        data: {
          customers: sliced.map((c) => mapCustomerRow(c, true)),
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
