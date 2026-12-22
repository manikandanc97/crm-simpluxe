import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { getProjectFinancialsForTenant } from "@/lib/server/crm/projects";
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

    const financials = await getProjectFinancialsForTenant(ctx, id);

    return NextResponse.json({
      success: true,
      data: financials,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
