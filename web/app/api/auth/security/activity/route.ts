import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await requireAuthContext(request);
    const sp = request.nextUrl.searchParams;
    const page = Math.max(1, Number(sp.get("page")) || 1);
    const limit = Math.min(50, Math.max(1, Number(sp.get("limit")) || 20));

    // AuditLog model was removed from /web/prisma/schema.prisma
    return NextResponse.json({
      success: true,
      data: {
        activity: [],
        total: 0,
        page,
        limit,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
