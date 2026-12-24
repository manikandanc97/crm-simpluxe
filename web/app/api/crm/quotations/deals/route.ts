import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { quotationDealScope, quotationScope } from "@/lib/server/crm/quotations";
import { decryptField } from "@/lib/server/encryption";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { searchParams } = request.nextUrl;
    const current = searchParams.get("current");
    quotationScope(ctx, searchParams.get("edit") === "true" ? "update" : "create");
    const search = searchParams.get("search")?.trim().slice(0, 100);
    const scope = quotationDealScope(ctx);
    const select = {
      id: true, name: true,
      company: { select: { name: true, tenantId: true, deletedAt: true } },
      customer: { select: { name: true, company: true, tenantId: true, deletedAt: true } },
      lead: { select: { name: true, company: true, tenantId: true, deletedAt: true } },
    } as const;
    const [deals, selected] = await Promise.all([
      prisma.deal.findMany({
        where: { ...scope, ...(search ? { name: { contains: search, mode: "insensitive" } } : {}) },
        select, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], take: 50,
      }),
      current ? prisma.deal.findFirst({ where: { ...scope, id: current }, select }) : null,
    ]);
    const rows = selected && !deals.some((deal) => deal.id === selected.id) ? [selected, ...deals] : deals;
    const inTenant = (record: { tenantId: string; deletedAt: Date | null } | null) =>
      record?.tenantId === ctx.tenantId && !record.deletedAt;
    return NextResponse.json({ success: true, data: rows.map((deal) => ({
      id: deal.id,
      name: deal.name,
      client: (inTenant(deal.customer) && (decryptField(deal.customer?.company) || decryptField(deal.customer?.name)))
        || (inTenant(deal.company) && decryptField(deal.company?.name))
        || (inTenant(deal.lead) && (decryptField(deal.lead?.company) || decryptField(deal.lead?.name)))
        || "",
    })) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

