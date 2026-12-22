import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { listProjectActivityForTenant } from "@/lib/server/crm/projects";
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
    const limitParam = request.nextUrl.searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : 50;

    const activity = await listProjectActivityForTenant(
      ctx,
      id,
      Number.isFinite(limit) ? limit : 50
    );

    return NextResponse.json({
      success: true,
      data: activity,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
