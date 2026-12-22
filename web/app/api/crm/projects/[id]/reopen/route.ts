import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  parseJsonBody,
  reopenProjectSchema,
} from "@/lib/server/crm/project-schemas";
import {
  reopenProjectForTenant,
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
    const body = await parseJsonBody(request, reopenProjectSchema);

    const reopened = await reopenProjectForTenant(ctx, id, body);

    return NextResponse.json({
      success: true,
      data: serializeProject(reopened),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
