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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const customer = await prisma.customer.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: {
        id: true,
        name: true,
        company: true,
        email: true,
        revenue: true,
        status: true,
        companyId: true,
        assignedToId: true,
        lastContactAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!customer) {
      throw new ApiError(404, "Customer not found.");
    }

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
      phone?: string | null;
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

    let resolvedPhone: string | null = null;
    if (body.phone !== undefined) {
      const encryptedPhone = encryptField(body.phone);
      const [latestQuotation, latestLead] = await Promise.all([
        prisma.quotation.findFirst({
          where: { customerId: id, tenantId: ctx.tenantId, deletedAt: null },
          orderBy: { createdAt: "desc" },
          select: { id: true, customerPhone: true },
        }),
        prisma.lead.findFirst({
          where: { customerId: id, tenantId: ctx.tenantId, deletedAt: null },
          orderBy: { createdAt: "desc" },
          select: { id: true, phone: true },
        }),
      ]);

      const writes: Promise<unknown>[] = [];
      if (latestQuotation) {
        writes.push(
          prisma.quotation.update({
            where: { id: latestQuotation.id, tenantId: ctx.tenantId },
            data: { customerPhone: encryptedPhone },
          })
        );
      }
      if (latestLead) {
        writes.push(
          prisma.lead.update({
            where: { id: latestLead.id, tenantId: ctx.tenantId },
            data: { phone: encryptedPhone },
          })
        );
      }
      if (writes.length > 0) {
        await Promise.all(writes);
        resolvedPhone = decryptField(encryptedPhone);
      }
    } else {
      const [latestQuotation, latestLead] = await Promise.all([
        prisma.quotation.findFirst({
          where: {
            customerId: id,
            tenantId: ctx.tenantId,
            deletedAt: null,
            customerPhone: { not: null },
          },
          orderBy: { createdAt: "desc" },
          select: { customerPhone: true },
        }),
        prisma.lead.findFirst({
          where: {
            customerId: id,
            tenantId: ctx.tenantId,
            deletedAt: null,
            phone: { not: null },
          },
          orderBy: { createdAt: "desc" },
          select: { phone: true },
        }),
      ]);
      resolvedPhone =
        decryptField(latestQuotation?.customerPhone) ||
        decryptField(latestLead?.phone) ||
        null;
    }

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        name: decryptField(updated.name) || "",
        company: decryptField(updated.company) || "",
        email: decryptField(updated.email),
        phone: resolvedPhone,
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
