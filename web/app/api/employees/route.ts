import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    const members = await prisma.tenantUser.findMany({
      where: {
        tenantId: ctx.tenantId,
        status: "ACTIVE",
        user: {
          status: "ACTIVE",
          deletedAt: null,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            status: true,
            createdAt: true,
          },
        },
        role: {
          select: {
            name: true,
          },
        },
      },
      orderBy: { createdAt: "asc" },
      take: 500,
    });

    const employees = members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role?.name || "MEMBER",
      status: m.status,
      createdAt: m.createdAt.toISOString(),
    }));

    return NextResponse.json({
      success: true,
      data: { employees },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
