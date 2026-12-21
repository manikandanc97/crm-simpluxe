import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { queryTasksForTenant } from "@/lib/server/crm/tasks";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const result = await queryTasksForTenant(ctx.tenantId, { limit: 1000 });

    return NextResponse.json({
      success: true,
      data: {
        stats: result.stats,
        dashboardStats: result.dashboardStats,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
