import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import { getAnalyticsData } from "@/lib/server/insights/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const allowed =
      ctx.role.name === "ADMIN" ||
      ctx.role.name === "MANAGER" ||
      ctx.tenantUser.isOrgOwner ||
      ctx.user.isSuperAdmin;
    if (!allowed) {
      throw new ApiError(403, "You do not have permission to view analytics.");
    }

    const filter = request.nextUrl.searchParams.get("filter") || undefined;
    const data = await getAnalyticsData(ctx.tenantId, filter);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
