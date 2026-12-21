import { NextResponse, type NextRequest } from "next/server";
import { decodeJwtClaimsFromRequest } from "@/lib/server/auth/mfa";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { sessionId: targetId } = await context.params;
    const { sessionId: currentSessionId } = decodeJwtClaimsFromRequest(request);

    const session = await prisma.userSession.findFirst({
      where: {
        id: targetId,
        userId: ctx.user.id,
      },
    });

    if (!session) {
      throw new ApiError(404, "Session not found or not owned by the current user.");
    }

    if (session.revokedAt) {
      const result = {
        success: true,
        message: "Session is already revoked",
        sessionId: session.id,
      };
      return NextResponse.json({
        success: true,
        data: result,
        message: result.message,
      });
    }

    const updated = await prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });

    invalidateAuthContextCache(ctx.user.id);

    const isCurrent = Boolean(
      currentSessionId && session.sessionId === currentSessionId
    );
    const result = {
      success: true,
      message: isCurrent
        ? "Current session revoked"
        : "Remote session revoked successfully",
      sessionId: updated.id,
      isCurrent,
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
