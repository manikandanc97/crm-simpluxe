import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import { getRevenueGrowthData } from "@/lib/server/insights/analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const filter = request.nextUrl.searchParams.get("filter") || "Year";
    const data = await getRevenueGrowthData(ctx.tenantId, filter);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
