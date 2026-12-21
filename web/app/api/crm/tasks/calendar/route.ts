import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { queryTasksForTenant } from "@/lib/server/crm/tasks";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const startDate = request.nextUrl.searchParams.get("startDate") || undefined;
    const endDate = request.nextUrl.searchParams.get("endDate") || undefined;

    const result = await queryTasksForTenant(ctx.tenantId, {
      limit: 500,
      startDate,
      endDate,
    });

    const calendarEvents = result.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      start: task.dueDateValue || task.createdAt,
      end: task.dueDateValue || task.createdAt,
      status: task.status,
      priority: task.priority,
      assignedTo: task.assignedTo,
      isOverdue: task.isOverdue,
      rawTask: task,
    }));

    return NextResponse.json({
      success: true,
      data: calendarEvents,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
