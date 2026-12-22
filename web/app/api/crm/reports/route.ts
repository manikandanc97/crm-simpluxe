import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import { getReportsData } from "@/lib/server/insights/reports";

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
      throw new ApiError(403, "You do not have permission to view reports.");
    }

    const sp = request.nextUrl.searchParams;
    const data = await getReportsData(
      ctx.tenantId,
      {
        startDate: sp.get("startDate") || undefined,
        endDate: sp.get("endDate") || undefined,
        assignedToId: sp.get("assignedToId") || undefined,
        teamId: sp.get("teamId") || undefined,
        pipeline: sp.get("pipeline") || undefined,
      },
      ctx.tenantUser.tenant.currency || "INR"
    );

    return NextResponse.json({ success: true, data });
  } catch (error) {
    if (error instanceof ApiError) return handleApiError(error);
    console.error("[Reports API] Request failed", {
      name: error instanceof Error ? error.name : "UnknownError",
      code:
        typeof error === "object" && error !== null && "code" in error &&
        typeof error.code === "string"
          ? error.code
          : undefined,
    });
    return NextResponse.json(
      { success: false, message: "Internal server error.", statusCode: 500 },
      { status: 500 }
    );
  }
}
