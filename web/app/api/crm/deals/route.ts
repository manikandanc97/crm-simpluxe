import { DealStage, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertDealRelationsBelongToTenant,
  ensureCustomerForWonDeal,
  parseDealAmount,
} from "@/lib/server/crm/deals";
import { parsePagination } from "@/lib/server/crm/formatters";
import { ensureProjectForWonDeal } from "@/lib/server/crm/projects";
import { searchPage } from "@/lib/server/crm/search-page";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const { page, limit, skip, search } = parsePagination(
      request.nextUrl.searchParams,
      20,
      100
    );

    const where: Prisma.DealWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: null,
    };

    const fetchRows = (take: number, offset: number, after?: string) => prisma.deal.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      cursor: after ? { id: after } : undefined,
      skip: offset,
      take,
      select: {
        id: true,
        name: true,
        value: true,
        stage: true,
        probability: true,
        expectedCloseDate: true,
        source: true,
        description: true,
        status: true,
        lostReason: true,
        companyId: true,
        customerId: true,
        leadId: true,
        ownerId: true,
        createdAt: true,
        updatedAt: true,
        company: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        owner: { select: { id: true, name: true } },
      },
    });
    const query = search.toLowerCase();
    const [deals, total] = query
      ? await searchPage(
          (take, after) => fetchRows(take, after ? 1 : 0, after),
          (row) => row.name.toLowerCase().includes(query) ||
            (decryptField(row.company?.name) || "").toLowerCase().includes(query) ||
            (decryptField(row.customer?.name) || "").toLowerCase().includes(query),
          skip,
          limit
        ).then((result) => [result.rows, result.total] as const)
      : await Promise.all([fetchRows(limit, skip), prisma.deal.count({ where })]);

    const decryptedDeals = deals.map((d) => ({
      ...d,
      company: d.company
        ? { ...d.company, name: decryptField(d.company.name) || "" }
        : null,
      customer: d.customer
        ? { ...d.customer, name: decryptField(d.customer.name) || "" }
        : null,
    }));

    return NextResponse.json({
      success: true,
      data: {
        deals: decryptedDeals,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      companyId?: string | null;
      customerId?: string | null;
      leadId?: string | null;
      value?: number | string;
      stage?: DealStage;
      probability?: number;
      expectedCloseDate?: string | null;
      ownerId?: string;
      source?: string;
      description?: string | null;
    };

    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      throw new ApiError(400, "Deal name is required.");
    }

    const value = parseDealAmount(body.value ?? 0, "Deal value");
    const deal = await prisma.$transaction(async (tx) => {
      await assertDealRelationsBelongToTenant(tx, ctx.tenantId, body);
      if (body.ownerId && body.ownerId !== ctx.user.id) {
        const isValidOwner = await tx.tenantUser.findFirst({
          where: {
            userId: body.ownerId,
            tenantId: ctx.tenantId,
            status: "ACTIVE",
          },
        });
        if (!isValidOwner) {
          throw new ApiError(400, "Invalid deal owner.");
        }
      }

      const validStages: DealStage[] = [
        DealStage.PROPOSAL,
        DealStage.NEGOTIATION,
        DealStage.WON,
        DealStage.LOST,
      ];
      if (body.stage && !validStages.includes(body.stage)) {
        throw new ApiError(
          400,
          "Invalid deal stage. Allowed stages: PROPOSAL, NEGOTIATION, WON, LOST."
        );
      }

      const created = await tx.deal.create({
        data: {
          tenantId: ctx.tenantId,
          name: body.name!.trim(),
          companyId: body.companyId ?? null,
          customerId: body.customerId ?? null,
          value,
          stage: body.stage || DealStage.PROPOSAL,
          probability: body.probability ?? 0,
          expectedCloseDate: body.expectedCloseDate
            ? new Date(body.expectedCloseDate)
            : null,
          ownerId: body.ownerId || ctx.user.id,
          source: body.source || "Direct",
          description: body.description ?? null,
          status: "OPEN",
          leadId: body.leadId ?? null,
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          action: "DEAL_CREATED",
          description: `Deal created: ${created.name}`,
          userId: ctx.user.id,
          dealId: created.id,
        },
      });

      if (created.stage === DealStage.WON) {
        const resolvedCustomerId = await ensureCustomerForWonDeal(tx, {
          tenantId: ctx.tenantId,
          dealId: created.id,
          dealName: created.name,
          leadId: created.leadId,
          companyId: created.companyId,
          customerId: created.customerId,
        });

        await ensureProjectForWonDeal(tx, {
          tenantId: ctx.tenantId,
          dealId: created.id,
          userId: ctx.user.id,
          companyId: created.companyId,
          customerId: resolvedCustomerId,
          ownerId: created.ownerId,
          name: created.name,
          description: created.description,
          contractValue: created.value,
          sourcePath: "DEAL_CREATE_WON",
        });

        created.customerId = resolvedCustomerId;
      }

      return created;
    });

    return NextResponse.json({
      success: true,
      data: deal,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
