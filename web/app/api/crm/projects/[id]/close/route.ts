import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  closeProjectSchema,
  parseJsonBody,
} from "@/lib/server/crm/project-schemas";
import {
  closeProjectForTenant,
  serializeProject,
} from "@/lib/server/crm/projects";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request, closeProjectSchema);

    const result = await closeProjectForTenant(ctx, id, {
      reason: body.reason,
    });

    return NextResponse.json({
      success: true,
      data: {
        project: serializeProject(result.project),
        financials: result.financials,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
