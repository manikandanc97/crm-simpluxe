import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  listProjectsQuerySchema,
  createProjectSchema,
  parseJsonBody,
  parseWithZod,
} from "@/lib/server/crm/project-schemas";
import {
  createProjectForTenant,
  listProjectsForTenant,
  serializeProject,
} from "@/lib/server/crm/projects";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const sp = request.nextUrl.searchParams;

    const query = parseWithZod(listProjectsQuerySchema, {
      page: sp.get("page") ?? undefined,
      limit: sp.get("limit") ?? undefined,
      search: sp.get("search") || undefined,
      status: sp.get("status")?.toUpperCase() || undefined,
      paymentStatus: sp.get("paymentStatus")?.toUpperCase() || undefined,
      taxBasis: sp.get("taxBasis")?.toUpperCase() || undefined,
      ownerId: sp.get("ownerId") || undefined,
      companyId: sp.get("companyId") || undefined,
      customerId: sp.get("customerId") || undefined,
      dealId: sp.get("dealId") || undefined,
      sortBy: sp.get("sortBy") || undefined,
      sortOrder: sp.get("sortOrder")?.toLowerCase() || undefined,
    });

    const data = await listProjectsForTenant(ctx, query);

    return NextResponse.json({
      success: true,
      ...data,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = await parseJsonBody(request, createProjectSchema);

    const created = await createProjectForTenant(ctx, body);

    return NextResponse.json(
      {
        success: true,
        data: serializeProject(created),
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
