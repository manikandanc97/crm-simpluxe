import type { TargetPeriod } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleUpdate(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const canManage =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canManage) {
      throw new ApiError(403, "Only workspace administrators can update revenue targets.");
    }

    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      periodType?: TargetPeriod;
      value?: number | string;
      currency?: string;
      startDate?: string;
      endDate?: string;
      isActive?: boolean;
    };

    const existing = await prisma.revenueTarget.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Revenue target not found.");
    }

    const target = await prisma.$transaction(async (tx) => {
      if (body.isActive) {
        await tx.revenueTarget.updateMany({
          where: { tenantId: ctx.tenantId, isActive: true, id: { not: id } },
          data: { isActive: false },
        });
      }

      return tx.revenueTarget.update({
        where: { id },
        data: {
          ...(body.periodType ? { periodType: body.periodType } : {}),
          ...(body.value !== undefined ? { value: Number(body.value) } : {}),
          ...(body.currency ? { currency: body.currency } : {}),
          ...(body.startDate ? { startDate: new Date(body.startDate) } : {}),
          ...(body.endDate ? { endDate: new Date(body.endDate) } : {}),
          ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        },
      });
    });

    return NextResponse.json({ success: true, data: target });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleUpdate(request, context);
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return handleUpdate(request, context);
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const canManage =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canManage) {
      throw new ApiError(403, "Only workspace administrators can delete revenue targets.");
    }

    const { id } = await context.params;
    const existing = await prisma.revenueTarget.findFirst({
      where: { id, tenantId: ctx.tenantId },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Revenue target not found.");
    }

    await prisma.revenueTarget.delete({ where: { id } });
    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    return handleApiError(error);
  }
}
