import { NextResponse, type NextRequest } from "next/server";
import {
  decodeJwtClaimsFromRequest,
  getMfaStatusData,
} from "@/lib/server/auth/mfa";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { aal } = decodeJwtClaimsFromRequest(request);
    const result = await getMfaStatusData(ctx.user.id, ctx.tenantId);

    return NextResponse.json({
      success: true,
      data: {
        ...result,
        currentAal: aal,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
