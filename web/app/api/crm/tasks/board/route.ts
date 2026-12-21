import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { queryTasksForTenant } from "@/lib/server/crm/tasks";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const search = request.nextUrl.searchParams.get("search") || "";

    const result = await queryTasksForTenant(ctx.tenantId, {
      limit: 1000,
      search,
    });

    const columns = {
      PENDING: result.tasks.filter((t) => t.status === "PENDING"),
      IN_PROGRESS: result.tasks.filter((t) => t.status === "IN_PROGRESS"),
      BLOCKED: result.tasks.filter((t) => t.status === "BLOCKED"),
      COMPLETED: result.tasks.filter((t) => t.status === "COMPLETED"),
      CANCELLED: result.tasks.filter((t) => t.status === "CANCELLED"),
      OVERDUE: result.tasks.filter((t) => t.status === "OVERDUE"),
    };

    return NextResponse.json({
      success: true,
      data: columns,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
