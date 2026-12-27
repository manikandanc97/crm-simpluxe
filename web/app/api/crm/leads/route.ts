import { DealStage, LeadPriority, LeadStage, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  getStatusLabel,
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
import { ensureProjectForWonDeal } from "@/lib/server/crm/projects";
import { searchPage } from "@/lib/server/crm/search-page";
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

    const currency = ctx.tenantUser.tenant.currency || "INR";

    const where: Prisma.LeadWhereInput = {
      tenantId: ctx.tenantId,
      deletedAt: null,
    };
    if (stageQuery) {
      where.stage = stageQuery as LeadStage;
    }

    const leadSelect = {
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
      followUpAt: true,
      serviceRequired: true,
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
        orderBy: { startTime: "asc" as const },
        take: 1,
        select: { startTime: true, title: true },
      },
    };
    const fetchRows = (take: number, offset: number, after?: string) => prisma.lead.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      cursor: after ? { id: after } : undefined,
      skip: offset,
      take,
      select: leadSelect,
    });
    const query = search.toLowerCase();
    const [leads, total] = query
      ? await searchPage(
          (take, after) => prisma.lead.findMany({
            where,
            orderBy: [{ updatedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
            ...(after ? { cursor: { id: after }, skip: 1 } : {}),
            take,
            select: { id: true, name: true },
          }),
          (row) => (decryptField(row.name) || "").toLowerCase().includes(query),
          skip,
          limit
        ).then(async (result) => {
          const matchedIds = result.rows.map((row) => row.id);
          if (matchedIds.length === 0) {
            return [[], result.total] as const;
          }
          const detailed = await prisma.lead.findMany({
            where: { id: { in: matchedIds }, tenantId: ctx.tenantId },
            select: leadSelect,
          });
          const byId = new Map(detailed.map((row) => [row.id, row]));
          const ordered = matchedIds
            .map((id) => byId.get(id))
            .filter((row): row is NonNullable<typeof row> => Boolean(row));
          return [ordered, result.total] as const;
        })
      : await Promise.all([fetchRows(limit, skip), prisma.lead.count({ where })]);

    const decryptedLeads = leads.map((lead) => ({
      ...lead,
      name: decryptField(lead.name) || "",
      company: decryptField(lead.company) || "",
      email: decryptField(lead.email) || "",
      phone: decryptField(lead.phone),
    }));

    return NextResponse.json({
      success: true,
      data: {
        summary: { total },
        leads: decryptedLeads.map((lead) => {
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
            followUpAt: lead.followUpAt ? lead.followUpAt.toISOString() : null,
            followUp: lead.followUpAt ? lead.followUpAt.toISOString() : "",
            serviceRequired: lead.serviceRequired || null,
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
      customerId?: string | null;
      source?: string;
      stage?: LeadStage;
      priority?: LeadPriority;
      value?: number | string;
      valueAmount?: number | string;
      expectedCloseDate?: string | null;
      followUpAt?: string | null;
      serviceRequired?: string | null;
      notes?: string | null;
      tags?: string[];
      assignedToId?: string;
    };

    if (!body.name || typeof body.name !== "string" || !body.name.trim()) {
      throw new ApiError(400, "Full name is required.");
    }

    const emailValue = typeof body.email === "string" ? body.email.trim() : "";
    const phoneValue = typeof body.phone === "string" ? body.phone.trim() : "";
    if (!emailValue && !phoneValue) {
      throw new ApiError(400, "Either email address or phone number is required.");
    }
    if (emailValue && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailValue)) {
      throw new ApiError(400, "Invalid email address.");
    }

    let parsedFollowUpAt: Date | null = null;
    if (body.followUpAt) {
      const dateVal = new Date(body.followUpAt);
      if (Number.isNaN(dateVal.getTime())) {
        throw new ApiError(400, "Invalid follow-up date.");
      }
      parsedFollowUpAt = dateVal;
    }

    const serviceRequired =
      typeof body.serviceRequired === "string" && body.serviceRequired.trim()
        ? body.serviceRequired.trim()
        : null;
    const initialNote =
      typeof body.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;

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

      let resolvedCustomerId: string | null = null;
      if (typeof body.customerId === "string" && body.customerId.trim()) {
        const existingCustomer = await tx.customer.findFirst({
          where: {
            id: body.customerId.trim(),
            tenantId: ctx.tenantId,
            deletedAt: null,
          },
          select: { id: true, companyId: true },
        });
        if (!existingCustomer) {
          throw new ApiError(400, "Selected existing client was not found.");
        }
        resolvedCustomerId = existingCustomer.id;
        if (!companyId && existingCustomer.companyId) {
          companyId = existingCustomer.companyId;
        }
      }

      const { encrypted: encEmail, hash: emailHash } = encryptWithHash(emailValue);

      if (!resolvedCustomerId && isWon) {
        const matchedCustomer = emailHash
          ? await tx.customer.findFirst({
              where: {
                tenantId: ctx.tenantId,
                emailHash,
                deletedAt: null,
              },
              select: { id: true },
            })
          : null;

        if (matchedCustomer) {
          resolvedCustomerId = matchedCustomer.id;
        } else {
          const createdCustomer = await tx.customer.create({
            data: {
              tenantId: ctx.tenantId,
              name: encryptField(body.name!.trim())!,
              email: encEmail,
              emailHash,
              company: encryptField(companyName || "")!,
              companyId,
              status: "ACTIVE",
            },
            select: { id: true },
          });
          resolvedCustomerId = createdCustomer.id;
        }
      }

      const lead = await tx.lead.create({
        data: {
          tenantId: ctx.tenantId,
          name: encryptField(body.name!.trim())!,
          company: encryptField(companyName || "")!,
          companyId,
          email: encEmail || "",
          emailHash,
          phone: phoneValue ? encryptField(phoneValue) : null,
          source: (typeof body.source === "string" && body.source.trim()) || "Direct",
          stage,
          priority: body.priority || LeadPriority.MEDIUM,
          value: body.valueAmount ?? body.value ?? 0,
          expectedCloseDate: body.expectedCloseDate
            ? new Date(body.expectedCloseDate)
            : null,
          followUpAt: parsedFollowUpAt,
          serviceRequired,
          tags: Array.isArray(body.tags) ? body.tags : [],
          assignedToId: body.assignedToId || ctx.user.id,
          createdById: ctx.user.id,
          customerId: resolvedCustomerId,
          isConverted: isWon,
          convertedAt: isWon ? new Date() : null,
        },
      });

      if (initialNote) {
        await tx.note.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: lead.id,
            userId: ctx.user.id,
            message: initialNote,
            isInternal: true,
          },
        });
      }

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          leadId: lead.id,
          action: "Lead Created",
          description: `Created lead for ${companyName || body.name!.trim()}`,
          userId: ctx.user.id,
        },
      });

      const dealStageMap: Record<string, DealStage> = {
        NEW: DealStage.PROPOSAL,
        CONTACTED: DealStage.NEGOTIATION,
        PROPOSAL_SENT: DealStage.PROPOSAL,
        WON: DealStage.WON,
        LOST: DealStage.LOST,
      };
      const dealStage = dealStageMap[stage] || DealStage.PROPOSAL;
      const dealDisplayName = (companyName || body.name || "Deal").trim();

      const deal = await tx.deal.create({
        data: {
          tenantId: ctx.tenantId,
          name: dealDisplayName,
          companyId: companyId || null,
          customerId: resolvedCustomerId,
          leadId: lead.id,
          value: body.valueAmount ?? body.value ?? 0,
          stage: dealStage,
          ...(isWon ? { status: "WON", probability: 100 } : {}),
          ownerId: body.assignedToId || ctx.user.id,
        },
      });

      if (isWon) {
        await ensureProjectForWonDeal(tx, {
          tenantId: ctx.tenantId,
          dealId: deal.id,
          userId: ctx.user.id,
          companyId: deal.companyId,
          customerId: deal.customerId,
          ownerId: deal.ownerId,
          name: deal.name,
          description: serviceRequired || deal.description,
          contractValue: deal.value,
          sourcePath: "LEAD_CREATE_WON",
        });
      }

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
