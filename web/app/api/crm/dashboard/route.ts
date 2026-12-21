import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";
import { getDashboardData } from "@/lib/server/insights/dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const timeframe = request.nextUrl.searchParams.get("timeframe") || "month";
    const data = await getDashboardData(
      ctx.tenantId,
      timeframe,
      ctx.tenantUser.tenant.currency || "INR"
    );
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
