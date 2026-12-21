import { NextResponse, type NextRequest } from "next/server";
import { decodeJwtClaimsFromRequest } from "@/lib/server/auth/mfa";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { sessionId: currentSessionId } = decodeJwtClaimsFromRequest(request);

    const sessions = await prisma.userSession.findMany({
      where: { userId: ctx.user.id },
      orderBy: { lastActiveAt: "desc" },
    });

    const formatted = sessions.map((session) => ({
      id: session.id,
      deviceType: session.deviceType || "unknown",
      browser: session.browser || "Unknown Browser",
      operatingSystem: session.operatingSystem || "Unknown OS",
      ipAddress: session.ipAddress,
      createdAt: session.createdAt,
      lastActiveAt: session.lastActiveAt,
      isCurrent: Boolean(currentSessionId && session.sessionId === currentSessionId),
      isRevoked: Boolean(session.revokedAt),
      revokedAt: session.revokedAt,
      rememberMe: Boolean(session.rememberMe),
    }));

    return NextResponse.json({
      success: true,
      data: {
        sessions: formatted,
        count: formatted.length,
        activeCount: formatted.filter((s) => !s.isRevoked).length,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
