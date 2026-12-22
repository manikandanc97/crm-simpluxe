import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  parseJsonBody,
  updateMilestoneSchema,
} from "@/lib/server/crm/project-schemas";
import {
  deleteProjectMilestoneForTenant,
  updateProjectMilestoneForTenant,
} from "@/lib/server/crm/projects";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string; milestoneId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id, milestoneId } = await context.params;
    const body = await parseJsonBody(request, updateMilestoneSchema);

    const updated = await updateProjectMilestoneForTenant(
      ctx,
      id,
      milestoneId,
      body
    );

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; milestoneId: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id, milestoneId } = await context.params;

    const deleted = await deleteProjectMilestoneForTenant(ctx, id, milestoneId);

    return NextResponse.json({
      success: true,
      data: deleted,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
