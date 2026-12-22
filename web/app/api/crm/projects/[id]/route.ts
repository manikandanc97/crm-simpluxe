import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  parseJsonBody,
  updateProjectSchema,
} from "@/lib/server/crm/project-schemas";
import {
  getProjectByIdForTenant,
  serializeProject,
  softDeleteProjectForTenant,
  updateProjectForTenant,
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

    const project = await getProjectByIdForTenant(ctx, id);
    const { invoices: _invoices, financials, canViewFinancials, ...rest } = project;
    void _invoices;

    const serialized = serializeProject(rest);

    return NextResponse.json({
      success: true,
      data: {
        ...serialized,
        contractValue: canViewFinancials ? serialized.contractValue : null,
        milestones: canViewFinancials
          ? serialized.milestones
          : serialized.milestones?.map((m) => ({ ...m, amount: null })),
        canViewFinancials,
        financials,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = await parseJsonBody(request, updateProjectSchema);

    const updated = await updateProjectForTenant(ctx, id, body);

    return NextResponse.json({
      success: true,
      data: serializeProject(updated),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const deleted = await softDeleteProjectForTenant(ctx, id);

    return NextResponse.json({
      success: true,
      data: {
        id: deleted.id,
        deletedAt: deleted.deletedAt ? deleted.deletedAt.toISOString() : null,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
