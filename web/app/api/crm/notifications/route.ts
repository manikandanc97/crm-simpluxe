import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { tenantId } = ctx;
    const userId = ctx.user.id;

    const notifications = await prisma.notification.findMany({
      where: { tenantId, userId },
      take: 50,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        message: true,
        isRead: true,
        createdAt: true,
        type: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        notifications: notifications.map((n) => ({
          id: n.id,
          title: n.title,
          description: n.message,
          read: n.isRead,
          time: n.createdAt ? n.createdAt.toISOString() : new Date().toISOString(),
          type: n.type.toLowerCase(),
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
