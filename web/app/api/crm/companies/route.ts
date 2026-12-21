import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { parsePagination } from "@/lib/server/crm/formatters";
import {
  decryptField,
  encryptField,
  encryptWithHash,
} from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { page, limit, skip, search } = parsePagination(
      request.nextUrl.searchParams,
      20,
      100
    );

    const where: Prisma.CompanyWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: null,
    };

    const [companies, total] = await Promise.all([
      prisma.company.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          industry: true,
          website: true,
          email: true,
          phone: true,
          address: true,
          notes: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          _count: {
            select: {
              customers: { where: { deletedAt: null } },
              deals: true,
            },
          },
        },
      }),
      prisma.company.count({ where }),
    ]);

    const decrypted = companies.map((c) => ({
      ...c,
      name: decryptField(c.name) || "",
      email: decryptField(c.email),
      phone: decryptField(c.phone),
      address: decryptField(c.address),
      notes: decryptField(c.notes),
    }));

    const filtered = search
      ? decrypted.filter((c) => {
          const q = search.toLowerCase();
          return (
            c.name.toLowerCase().includes(q) ||
            (c.industry || "").toLowerCase().includes(q)
          );
        })
      : decrypted;

    return NextResponse.json({
      success: true,
      data: {
        companies: filtered,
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
      industry?: string | null;
      website?: string | null;
      email?: string | null;
      phone?: string | null;
      address?: string | null;
      notes?: string | null;
      status?: string;
    };

    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      throw new ApiError(400, "Company name is required.");
    }

    const { encrypted: encName, hash: nameHash } = encryptWithHash(
      body.name.trim()
    );

    const company = await prisma.company.create({
      data: {
        tenantId: ctx.tenantId,
        ownerId: ctx.user.id,
        name: encName!,
        nameHash,
        industry: body.industry ?? null,
        website: body.website ?? null,
        email: encryptField(body.email),
        phone: encryptField(body.phone),
        address: encryptField(body.address),
        notes: encryptField(body.notes),
        status: body.status || "ACTIVE",
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        ...company,
        name: decryptField(company.name) || "",
        email: decryptField(company.email),
        phone: decryptField(company.phone),
        address: decryptField(company.address),
        notes: decryptField(company.notes),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
