import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as {
      event?: string;
      details?: Record<string, unknown>;
    };

    const allowedEvents = ["MFA_ENROLLED", "MFA_VERIFIED", "MFA_CHALLENGE_FAILED"];
    if (!body?.event || !allowedEvents.includes(body.event)) {
      throw new ApiError(400, "Valid MFA audit event name is required.");
    }

    // No-op: AuditLog model was removed from /web/prisma/schema.prisma
    return NextResponse.json({
      success: true,
      data: { success: true },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
