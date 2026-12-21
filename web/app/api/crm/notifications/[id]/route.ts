import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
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

    const notification = await prisma.notification.findFirst({
      where: {
        id,
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
      },
      select: { id: true },
    });

    if (!notification) {
      throw new ApiError(404, "Notification not found.");
    }

    await prisma.notification.update({
      where: { id: notification.id },
      data: { isRead: true },
    });

    return NextResponse.json({ success: true });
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

    const notification = await prisma.notification.findFirst({
      where: {
        id,
        tenantId: ctx.tenantId,
        userId: ctx.user.id,
      },
      select: { id: true },
    });

    if (!notification) {
      throw new ApiError(404, "Notification not found.");
    }

    await prisma.notification.delete({
      where: { id: notification.id },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
