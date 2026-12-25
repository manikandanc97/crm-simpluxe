import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertPermission,
  INVOICE_ACTIONS,
  INVOICE_MODULE,
} from "@/lib/server/auth/permissions";
import {
  createInvoiceForTenant,
  type CreateInvoicePayload,
  listInvoicesForTenant,
} from "@/lib/server/finance/invoice-route-service";
import { handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const result = await listInvoicesForTenant(ctx, request.nextUrl.searchParams);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.CREATE);
    const body = (await request.json().catch(() => ({}))) as CreateInvoicePayload;
    const invoice = await createInvoiceForTenant(ctx, body);
    return NextResponse.json({ success: true, data: invoice });
  } catch (error) {
    return handleApiError(error);
  }
}
