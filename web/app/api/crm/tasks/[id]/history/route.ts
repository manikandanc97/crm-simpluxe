import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function asStringField(details: unknown, key: string): string | undefined {
  if (typeof details === "object" && details !== null && !Array.isArray(details)) {
    const val = (details as Record<string, unknown>)[key];
    return typeof val === "string" && val.length > 0 ? val : undefined;
  }
  return undefined;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id: taskId } = await context.params;

    const events = await prisma.timelineEvent.findMany({
      where: {
        tenantId: ctx.tenantId,
        taskId,
        action: {
          in: [
            "TASK_CREATED",
            "TASK_ASSIGNED",
            "TASK_REASSIGNED",
            "TASK_UNASSIGNED",
          ],
        },
      },
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });

    const userIds = new Set<string>();
    for (const ev of events) {
      const assignedToId = asStringField(ev.metadata, "assignedToId");
      const previousAssigneeId = asStringField(ev.metadata, "previousAssigneeId");
      if (assignedToId) userIds.add(assignedToId);
      if (previousAssigneeId) userIds.add(previousAssigneeId);
    }

    const users =
      userIds.size > 0
        ? await prisma.user.findMany({
            where: { id: { in: Array.from(userIds) } },
            select: { id: true, name: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.id, u.name]));

    const history = events.map((ev) => {
      const assignedToId = asStringField(ev.metadata, "assignedToId");
      const previousAssigneeId = asStringField(ev.metadata, "previousAssigneeId");
      return {
        id: ev.id,
        action: ev.action,
        actor: ev.user ? ev.user.name : "System",
        assignedTo: assignedToId ? (userMap.get(assignedToId) ?? null) : null,
        previousAssignee: previousAssigneeId
          ? (userMap.get(previousAssigneeId) ?? null)
          : null,
        createdAt: ev.createdAt.toISOString(),
      };
    });

    return NextResponse.json({
      success: true,
      data: history,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
