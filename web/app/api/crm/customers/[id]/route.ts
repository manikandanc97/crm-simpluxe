import { CustomerStatus, Prisma } from "@prisma/client";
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      company?: string;
      email?: string | null;
      revenue?: number | string;
      status?: CustomerStatus;
      companyId?: string | null;
      assignedToId?: string | null;
      lastContactAt?: string | null;
    };

    const existing = await prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Customer not found.");
    }

    const updateData: Prisma.CustomerUncheckedUpdateInput = {};
    if (typeof body.name === "string") {
      updateData.name = encryptField(body.name)!;
    }
    if (body.email !== undefined) {
      const { encrypted, hash } = encryptWithHash(body.email);
      updateData.email = encrypted;
      updateData.emailHash = hash;
    }
    if (typeof body.company === "string") {
      updateData.company = encryptField(body.company)!;
    }
    if (body.revenue !== undefined) updateData.revenue = body.revenue;
    if (body.status !== undefined) updateData.status = body.status;
    if (body.companyId !== undefined) updateData.companyId = body.companyId;
    if (body.assignedToId !== undefined) {
      updateData.assignedToId = body.assignedToId;
    }
    if (body.lastContactAt !== undefined) {
      updateData.lastContactAt = body.lastContactAt
        ? new Date(body.lastContactAt)
        : null;
    }

    const updated = await prisma.customer.update({
      where: { id, tenantId: ctx.tenantId },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        name: decryptField(updated.name) || "",
        company: decryptField(updated.company) || "",
        email: decryptField(updated.email),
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

    const existing = await prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Customer not found.");
    }

    const deleted = await prisma.customer.update({
      where: { id, tenantId: ctx.tenantId },
      data: { deletedAt: new Date(), status: CustomerStatus.INACTIVE },
    });

    return NextResponse.json({
      success: true,
      data: { id: deleted.id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
