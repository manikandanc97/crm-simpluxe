import { DealStage, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { parsePagination } from "@/lib/server/crm/formatters";
import { ensureProjectForWonDeal } from "@/lib/server/crm/projects";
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

    const [deals, total] = await Promise.all([
      prisma.deal.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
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
      }),
      prisma.deal.count({ where }),
    ]);

    const decryptedDeals = deals.map((d) => ({
      ...d,
      company: d.company
        ? { ...d.company, name: decryptField(d.company.name) || "" }
        : null,
      customer: d.customer
        ? { ...d.customer, name: decryptField(d.customer.name) || "" }
        : null,
    }));

    const filteredDeals = search
      ? decryptedDeals.filter((d) => {
          const q = search.toLowerCase();
          return (
            d.name.toLowerCase().includes(q) ||
            (d.company?.name || "").toLowerCase().includes(q) ||
            (d.customer?.name || "").toLowerCase().includes(q)
          );
        })
      : decryptedDeals;

    return NextResponse.json({
      success: true,
      data: {
        deals: filteredDeals,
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

    const deal = await prisma.$transaction(async (tx) => {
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
          value: body.value ?? 0,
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
        await ensureProjectForWonDeal(tx, {
          tenantId: ctx.tenantId,
          dealId: created.id,
          userId: ctx.user.id,
          companyId: created.companyId,
          customerId: created.customerId,
          ownerId: created.ownerId,
          name: created.name,
          description: created.description,
          contractValue: created.value,
          sourcePath: "DEAL_CREATE_WON",
        });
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
