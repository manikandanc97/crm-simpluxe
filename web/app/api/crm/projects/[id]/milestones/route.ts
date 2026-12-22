import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  createMilestoneSchema,
  parseJsonBody,
} from "@/lib/server/crm/project-schemas";
import {
  createProjectMilestoneForTenant,
  listProjectMilestonesForTenant,
} from "@/lib/server/crm/projects";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const milestones = await listProjectMilestonesForTenant(ctx, id);

    return NextResponse.json({
      success: true,
      data: milestones,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request, createMilestoneSchema);

    const milestone = await createProjectMilestoneForTenant(ctx, id, body);

    return NextResponse.json(
      {
        success: true,
        data: milestone,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
