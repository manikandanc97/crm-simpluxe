import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  parseJsonBody,
  transitionProjectStatusSchema,
} from "@/lib/server/crm/project-schemas";
import {
  serializeProject,
  transitionProjectStatusForTenant,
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
    const body = await parseJsonBody(request, transitionProjectStatusSchema);

    const result = await transitionProjectStatusForTenant(ctx, id, body.status, {
      reason: body.reason,
      effectiveDate: body.effectiveDate,
      deliveredAt: body.deliveredAt,
    });

    if ("project" in result && "financials" in result) {
      return NextResponse.json({
        success: true,
        data: {
          project: serializeProject(result.project),
          financials: result.financials,
        },
      });
    }

    return NextResponse.json({
      success: true,
      data: serializeProject(result),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
