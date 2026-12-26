import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  decryptField,
  encryptField,
  encryptWithHash,
} from "@/lib/server/encryption";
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

    const company = await prisma.company.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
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
            deals: { where: { deletedAt: null } },
          },
        },
      },
    });

    if (!company) {
      throw new ApiError(404, "Company not found.");
    }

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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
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

    const existing = await prisma.company.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Company not found.");
    }

    const updateData: Prisma.CompanyUpdateInput = {};
    if (body.name !== undefined) {
      const { encrypted: encName, hash: nameHash } = encryptWithHash(body.name);
      if (encName !== null) {
        updateData.name = encName;
      }
      updateData.nameHash = nameHash;
    }
    if (body.email !== undefined) updateData.email = encryptField(body.email);
    if (body.phone !== undefined) updateData.phone = encryptField(body.phone);
    if (body.address !== undefined) {
      updateData.address = encryptField(body.address);
    }
    if (body.notes !== undefined) updateData.notes = encryptField(body.notes);
    if (body.industry !== undefined) updateData.industry = body.industry;
    if (body.website !== undefined) updateData.website = body.website;
    if (body.status !== undefined) updateData.status = body.status;

    const updated = await prisma.company.update({
      where: { id, tenantId: ctx.tenantId },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        name: decryptField(updated.name) || "",
        email: decryptField(updated.email),
        phone: decryptField(updated.phone),
        address: decryptField(updated.address),
        notes: decryptField(updated.notes),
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

    const existing = await prisma.company.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Company not found.");
    }

    const deleted = await prisma.company.update({
      where: { id, tenantId: ctx.tenantId },
      data: { deletedAt: new Date() },
    });

    return NextResponse.json({
      success: true,
      data: deleted,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
