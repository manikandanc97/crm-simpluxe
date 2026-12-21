import { NextResponse, type NextRequest } from "next/server";
import {
  decodeJwtClaimsFromRequest,
  getMfaStatusData,
} from "@/lib/server/auth/mfa";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function buildSecuritySettings(request: NextRequest, userId: string, tenantId: string) {
  const { sessionId } = decodeJwtClaimsFromRequest(request);
  const [sessions, mfaStatus] = await Promise.all([
    prisma.userSession.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastActiveAt: "desc" },
      select: {
        id: true,
        sessionId: true,
        deviceType: true,
        browser: true,
        operatingSystem: true,
        ipAddress: true,
      },
    }),
    getMfaStatusData(userId, tenantId),
  ]);

  return {
    activeSessions: sessions.map((s) => ({
      id: s.id,
      device: [s.browser, s.operatingSystem].filter(Boolean).join(" · ") || s.deviceType || "Unknown Device",
      location: null,
      ip: s.ipAddress || null,
      current: Boolean(sessionId && s.sessionId === sessionId),
    })),
    // AuditLog model was removed from the Next.js schema
    loginHistory: [],
    twoFactorEnabled: mfaStatus.hasVerifiedFactor,
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const data = await buildSecuritySettings(request, ctx.user.id, ctx.tenantId);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    // Security mutations (MFA enroll/disable, session revocation) are handled by /api/auth/mfa/* and /api/auth/sessions/*.
    // Return current live security settings snapshot for compatibility.
    const data = await buildSecuritySettings(request, ctx.user.id, ctx.tenantId);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
