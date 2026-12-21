import { LeadStage } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  getTenantCurrency,
  toNumber,
} from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const [currency, leads] = await Promise.all([
      getTenantCurrency(ctx.tenantId),
      prisma.lead.findMany({
        where: {
          tenantId: ctx.tenantId,
          stage: LeadStage.NEW,
          deletedAt: null,
        },
        take: 5,
        orderBy: { createdAt: "desc" },
        select: { id: true, name: true, company: true, value: true },
      }),
    ]);

    return NextResponse.json({
      success: true,
      data: {
        leads: leads.map((l) => ({
          id: l.id,
          name: decryptField(l.name) || "",
          company: decryptField(l.company) || "",
          score: 90,
          value: formatCurrency(toNumber(l.value), currency),
        })),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
