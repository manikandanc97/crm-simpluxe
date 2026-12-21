import { NextResponse, type NextRequest } from "next/server";
import { decodeJwtClaimsFromRequest } from "@/lib/server/auth/mfa";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { sessionId: currentSessionId } = decodeJwtClaimsFromRequest(request);
    const excludeSessionId = currentSessionId || "";

    const otherSessions = await prisma.userSession.findMany({
      where: {
        userId: ctx.user.id,
        sessionId: { not: excludeSessionId },
        revokedAt: null,
      },
      select: { id: true },
    });

    if (otherSessions.length === 0) {
      const result = {
        success: true,
        message: "No other active sessions found",
        revokedCount: 0,
      };
      return NextResponse.json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    await prisma.userSession.updateMany({
      where: {
        userId: ctx.user.id,
        sessionId: { not: excludeSessionId },
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    invalidateAuthContextCache(ctx.user.id);

    const result = {
      success: true,
      message: `Successfully revoked ${otherSessions.length} other active session(s)`,
      revokedCount: otherSessions.length,
    };

    return NextResponse.json({
      success: true,
      data: result,
      message: result.message,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
