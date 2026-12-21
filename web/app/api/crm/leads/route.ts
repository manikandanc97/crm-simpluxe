import { DealStage, LeadPriority, LeadStage, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  getStatusLabel,
  getTenantCurrency,
  LEAD_STATUS_LABELS,
  parsePagination,
  toNumber,
} from "@/lib/server/crm/formatters";
import {
  decryptField,
  decryptFields,
  encryptField,
  encryptWithHash,
  hashField,
} from "@/lib/server/encryption";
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
    const stageQuery =
      request.nextUrl.searchParams.get("stage")?.trim() ||
      request.nextUrl.searchParams.get("status")?.trim() ||
      "";

    const currency = await getTenantCurrency(ctx.tenantId);

    const where: Prisma.LeadWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: null,
    };
    if (stageQuery) {
      where.stage = stageQuery as LeadStage;
    }

    const [leads, total] = await Promise.all([
      prisma.lead.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }],
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          company: true,
          email: true,
          phone: true,
          source: true,
          stage: true,
          priority: true,
          assignedToId: true,
          value: true,
          expectedCloseDate: true,
          tags: true,
          isConverted: true,
          convertedAt: true,
          customerId: true,
          lastActivityAt: true,
          createdAt: true,
          updatedAt: true,
          _count: { select: { notes: true, meetings: true } },
          meetings: {
            where: { startTime: { gte: new Date() } },
            orderBy: { startTime: "asc" },
            take: 1,
            select: { startTime: true, title: true },
          },
        },
      }),
      prisma.lead.count({ where }),
    ]);

    const decryptedLeads = leads.map((lead) => ({
      ...lead,
      name: decryptField(lead.name) || "",
      company: decryptField(lead.company) || "",
      email: decryptField(lead.email) || "",
      phone: decryptField(lead.phone),
    }));

    const filteredLeads = search
      ? decryptedLeads.filter((lead) =>
          lead.name.toLowerCase().includes(search.toLowerCase())
        )
      : decryptedLeads;

    return NextResponse.json({
      success: true,
      data: {
        summary: { total },
        leads: filteredLeads.map((lead) => {
          const customerId = lead.customerId;
          return {
            id: lead.id,
            name: lead.name,
            company: lead.company,
            email: lead.email,
            phone: lead.phone,
            source: lead.source,
            stage: lead.stage,
            status: getStatusLabel(LEAD_STATUS_LABELS, lead.stage),
            priority: lead.priority,
            value: formatCurrency(lead.value, currency),
            valueAmount: toNumber(lead.value),
            expectedCloseDate: lead.expectedCloseDate,
            tags: lead.tags,
            lastActivityAt: lead.lastActivityAt,
            createdAt: lead.createdAt,
            updatedAt: lead.updatedAt,
            customerId,
            isConverted:
              Boolean(customerId) ||
              lead.isConverted ||
              lead.stage === LeadStage.WON,
            notesCount: lead._count?.notes || 0,
            meetingsCount: lead._count?.meetings || 0,
            upcomingMeeting:
              lead.meetings && lead.meetings.length > 0
                ? lead.meetings[0]
                : null,
          };
        }),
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
      company?: string;
      email?: string;
      phone?: string | null;
      source?: string;
      stage?: LeadStage;
      priority?: LeadPriority;
      value?: number | string;
      valueAmount?: number | string;
      expectedCloseDate?: string | null;
      tags?: string[];
      assignedToId?: string;
    };

    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      throw new ApiError(400, "Lead name is required.");
    }

    const createdLead = await prisma.$transaction(async (tx) => {
      if (body.assignedToId && body.assignedToId !== ctx.user.id) {
        const isValidAssignee = await tx.tenantUser.findFirst({
          where: {
            userId: body.assignedToId,
            tenantId: ctx.tenantId,
            status: "ACTIVE",
          },
        });
        if (!isValidAssignee) {
          throw new ApiError(
            400,
            "Invalid assignment: User does not belong to this workspace or is inactive."
          );
        }
      }

      const stage = body.stage || LeadStage.NEW;
      const isWon = stage === LeadStage.WON;
      let companyId: string | null = null;
      const companyName = body.company ? body.company.trim() : null;

      if (companyName) {
        const companyNameHash = hashField(companyName);
        let company = await tx.company.findFirst({
          where: {
            tenantId: ctx.tenantId,
            nameHash: companyNameHash,
            deletedAt: null,
          },
        });
        if (!company) {
          const { encrypted: encName, hash: nameHash } =
            encryptWithHash(companyName);
          company = await tx.company.create({
            data: {
              tenantId: ctx.tenantId,
              name: encName!,
              nameHash,
              ownerId: ctx.user.id,
              status: "ACTIVE",
            },
          });
        }
        companyId = company.id;
      }

      const { encrypted: encEmail, hash: emailHash } = encryptWithHash(
        body.email || ""
      );

      const lead = await tx.lead.create({
        data: {
          tenantId: ctx.tenantId,
          name: encryptField(body.name!.trim())!,
          company: encryptField(companyName || "Unknown Company")!,
          companyId,
          email: encEmail || "",
          emailHash,
          phone: encryptField(body.phone),
          source: body.source || "Direct",
          stage,
          priority: body.priority || LeadPriority.MEDIUM,
          value: body.valueAmount ?? body.value ?? 0,
          expectedCloseDate: body.expectedCloseDate
            ? new Date(body.expectedCloseDate)
            : null,
          tags: Array.isArray(body.tags) ? body.tags : [],
          assignedToId: body.assignedToId || ctx.user.id,
          createdById: ctx.user.id,
          isConverted: isWon,
          convertedAt: isWon ? new Date() : null,
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          leadId: lead.id,
          action: "Lead Created",
          description: `Created lead for ${companyName || "Unknown Company"}`,
          userId: ctx.user.id,
        },
      });

      const dealStageMap: Record<string, DealStage> = {
        NEW: DealStage.NEW,
        CONTACTED: DealStage.NEGOTIATION,
        PROPOSAL_SENT: DealStage.PROPOSAL,
        WON: DealStage.WON,
        LOST: DealStage.LOST,
      };
      const dealStage = dealStageMap[stage] || DealStage.NEW;
      const dealDisplayName = (companyName || body.name || "Deal").trim();

      await tx.deal.create({
        data: {
          tenantId: ctx.tenantId,
          name: dealDisplayName,
          companyId: companyId || null,
          customerId: null,
          leadId: lead.id,
          value: body.valueAmount ?? body.value ?? 0,
          stage: dealStage,
          ownerId: body.assignedToId || ctx.user.id,
        },
      });

      return decryptFields(
        lead as unknown as Record<string, unknown>,
        ["name", "email", "phone", "company"]
      );
    });

    return NextResponse.json({
      success: true,
      data: createdLead,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
