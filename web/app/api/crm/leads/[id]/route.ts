import { DealStage, LeadPriority, LeadStage, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ensureProjectForWonDeal } from "@/lib/server/crm/projects";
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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const lead = await prisma.lead.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      include: {
        companyRecord: true,
        assignedTo: {
          select: { id: true, name: true, email: true },
        },
        _count: {
          select: {
            notes: true,
            meetings: true,
            attachments: true,
            timelineEvents: true,
          },
        },
      },
    });

    if (!lead) {
      throw new ApiError(404, "Lead not found.");
    }

    return NextResponse.json({
      success: true,
      data: decryptFields(
        lead as unknown as Record<string, unknown>,
        ["name", "email", "phone", "company"]
      ),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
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
      followUpAt?: string | null;
      serviceRequired?: string | null;
      tags?: string[];
      assignedToId?: string;
      actualRevenue?: number | string;
      wonReason?: string;
      lostReason?: string;
      competitor?: string;
      notes?: string;
    };

    const updatedLead = await prisma.$transaction(async (tx) => {
      // Serialize conversion before checking whether this lead already has a customer.
      await tx.$queryRaw`
        SELECT "id" FROM "Lead"
        WHERE "id" = ${id} AND "tenantId" = ${ctx.tenantId} AND "deletedAt" IS NULL
        FOR UPDATE
      `;
      const existingLead = await tx.lead.findFirst({
        where: { id, tenantId: ctx.tenantId, deletedAt: null },
        select: {
          id: true,
          stage: true,
          name: true,
          company: true,
          companyId: true,
          email: true,
          emailHash: true,
          phone: true,
          assignedToId: true,
          customerId: true,
          isConverted: true,
          value: true,
        },
      });
      if (!existingLead) {
        throw new ApiError(404, "Lead not found.");
      }

      const targetStage = body.stage || existingLead.stage;
      const isWon = targetStage === LeadStage.WON;
      const wasWon = existingLead.stage === LeadStage.WON;
      const stageChanged = Boolean(
        body.stage && existingLead.stage !== body.stage
      );

      let finalCompanyId: string | null | undefined = undefined;
      let finalCompanyName: string | undefined = undefined;

      const existingCompanyPlain = decryptField(existingLead.company);

      if (body.company !== undefined && body.company !== existingCompanyPlain) {
        finalCompanyName = body.company.trim();
        if (finalCompanyName) {
          const companyNameHash = hashField(finalCompanyName);
          let company = await tx.company.findFirst({
            where: {
              tenantId: ctx.tenantId,
              nameHash: companyNameHash,
              deletedAt: null,
            },
          });
          if (!company) {
            const { encrypted: encName, hash: nameHash } =
              encryptWithHash(finalCompanyName);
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
          finalCompanyId = company.id;
        } else {
          finalCompanyId = null;
          finalCompanyName = "";
        }
      }

      if (
        body.assignedToId &&
        body.assignedToId !== existingLead.assignedToId &&
        body.assignedToId !== ctx.user.id
      ) {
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

      let customerId = existingLead.customerId;
      if (isWon && !wasWon && !customerId) {
        const plainName = body.name || decryptField(existingLead.name) || "";
        const plainEmail = body.email || decryptField(existingLead.email) || "";
        const plainCompany = finalCompanyName || existingCompanyPlain || "";

        const customer = await tx.customer.create({
          data: {
            tenantId: ctx.tenantId,
            name: encryptField(plainName)!,
            email: encryptField(plainEmail),
            emailHash: hashField(plainEmail),
            company: encryptField(plainCompany)!,
            companyId: finalCompanyId === undefined ? existingLead.companyId : finalCompanyId,
            status: "ACTIVE",
          },
        });
        customerId = customer.id;
      }

      const updateData: Prisma.LeadUncheckedUpdateInput = {};
      if (body.name) {
        updateData.name = encryptField(body.name.trim()) ?? undefined;
      }
      if (finalCompanyName !== undefined) {
        updateData.company = encryptField(finalCompanyName) ?? "";
      }
      if (finalCompanyId !== undefined) updateData.companyId = finalCompanyId;

      const existingEmailPlain = decryptField(existingLead.email) || "";
      const existingPhonePlain = decryptField(existingLead.phone) || "";
      const nextEmailPlain =
        body.email !== undefined ? body.email.trim() : existingEmailPlain.trim();
      const nextPhonePlain =
        body.phone !== undefined ? (body.phone || "").trim() : existingPhonePlain.trim();

      if (body.email !== undefined || body.phone !== undefined) {
        if (!nextEmailPlain && !nextPhonePlain) {
          throw new ApiError(400, "Either email address or phone number is required.");
        }
        if (nextEmailPlain && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmailPlain)) {
          throw new ApiError(400, "Invalid email address.");
        }
      }

      if (body.email !== undefined) {
        const { encrypted, hash } = encryptWithHash(nextEmailPlain);
        updateData.email = encrypted ?? "";
        updateData.emailHash = hash;
      }
      if (body.phone !== undefined) {
        updateData.phone = nextPhonePlain ? encryptField(nextPhonePlain) : null;
      }
      if (typeof body.source === "string" && body.source.trim()) {
        updateData.source = body.source.trim();
      }
      if (body.serviceRequired !== undefined) {
        updateData.serviceRequired =
          typeof body.serviceRequired === "string" && body.serviceRequired.trim()
            ? body.serviceRequired.trim()
            : null;
      }
      if (body.value !== undefined) updateData.value = body.value;
      if (body.valueAmount !== undefined && body.value === undefined) {
        updateData.value = body.valueAmount;
      }
      if (body.stage) updateData.stage = body.stage;
      if (body.priority) updateData.priority = body.priority;
      if (body.expectedCloseDate !== undefined) {
        updateData.expectedCloseDate = body.expectedCloseDate
          ? new Date(body.expectedCloseDate)
          : null;
      }
      if (body.followUpAt !== undefined) {
        if (body.followUpAt) {
          const parsedFollowUp = new Date(body.followUpAt);
          if (Number.isNaN(parsedFollowUp.getTime())) {
            throw new ApiError(400, "Invalid follow-up date.");
          }
          updateData.followUpAt = parsedFollowUp;
        } else {
          updateData.followUpAt = null;
        }
      }
      if (body.tags) updateData.tags = body.tags;
      if (body.assignedToId) updateData.assignedToId = body.assignedToId;
      if (isWon && !wasWon) {
        updateData.isConverted = true;
        updateData.convertedAt = new Date();
        updateData.customerId = customerId;
      }
      updateData.updatedById = ctx.user.id;
      updateData.lastActivityAt = new Date();

      const lead = await tx.lead.update({
        where: { id, tenantId: ctx.tenantId },
        data: updateData,
      });

      if (typeof body.notes === "string" && body.notes.trim()) {
        await tx.note.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: lead.id,
            userId: ctx.user.id,
            message: body.notes.trim(),
            isInternal: true,
          },
        });
      }

      const valueUpdated = body.value !== undefined || body.valueAmount !== undefined;
      if (valueUpdated) {
        const syncedLeadValue = lead.value;
        const linkedDeals = await tx.deal.findMany({
          where: {
            leadId: id,
            tenantId: ctx.tenantId,
            deletedAt: null,
          },
          select: { id: true },
        });
        if (linkedDeals.length > 0) {
          const dealIds = linkedDeals.map((d) => d.id);
          await tx.deal.updateMany({
            where: {
              id: { in: dealIds },
              tenantId: ctx.tenantId,
              deletedAt: null,
            },
            data: { value: syncedLeadValue },
          });
          await tx.project.updateMany({
            where: {
              dealId: { in: dealIds },
              tenantId: ctx.tenantId,
              deletedAt: null,
              status: { not: "CLOSED" },
            },
            data: { contractValue: syncedLeadValue },
          });
        }
      }

      if (stageChanged) {
        const dealStageMap: Record<LeadStage, DealStage> = {
          [LeadStage.NEW]: DealStage.PROPOSAL,
          [LeadStage.PROPOSAL_SENT]: DealStage.PROPOSAL,
          [LeadStage.CONTACTED]: DealStage.NEGOTIATION,
          [LeadStage.WON]: DealStage.WON,
          [LeadStage.LOST]: DealStage.LOST,
        };
        const syncedDealStage = dealStageMap[body.stage!];
        if (syncedDealStage) {
          await tx.deal.updateMany({
            where: {
              leadId: id,
              tenantId: ctx.tenantId,
              deletedAt: null,
            },
            data: {
              stage: syncedDealStage,
              ...(syncedDealStage === DealStage.WON
                ? { status: "WON", probability: 100 }
                : syncedDealStage === DealStage.LOST
                  ? { status: "LOST", probability: 0 }
                  : { status: "OPEN" }),
            },
          });

          if (syncedDealStage === DealStage.WON) {
            const syncedDeals = await tx.deal.findMany({
              where: {
                leadId: id,
                tenantId: ctx.tenantId,
                deletedAt: null,
              },
              select: {
                id: true,
                name: true,
                description: true,
                value: true,
                companyId: true,
                customerId: true,
                ownerId: true,
              },
            });
            for (const syncedDeal of syncedDeals) {
              const dealCustomerId = syncedDeal.customerId ?? customerId;
              if (!syncedDeal.customerId && dealCustomerId) {
                await tx.deal.update({
                  where: { id: syncedDeal.id, tenantId: ctx.tenantId },
                  data: { customerId: dealCustomerId },
                });
              }
              await ensureProjectForWonDeal(tx, {
                tenantId: ctx.tenantId,
                dealId: syncedDeal.id,
                userId: ctx.user.id,
                companyId: syncedDeal.companyId,
                customerId: dealCustomerId,
                ownerId: syncedDeal.ownerId,
                name: syncedDeal.name,
                description: syncedDeal.description,
                contractValue: syncedDeal.value,
                sourcePath: "LEAD_SYNC_WON",
              });
            }
          }
        }

        let description = `Moved from ${existingLead.stage} to ${body.stage}`;
        if (body.stage === LeadStage.WON) {
          description +=
            ". Revenue: " +
            String(body.actualRevenue || body.value || existingLead.value || 0) +
            ". Reason: " +
            (body.wonReason || "Not specified") +
            ". " +
            (body.notes ? `Notes: ${body.notes}` : "");
        } else if (body.stage === LeadStage.LOST) {
          description +=
            ". Reason: " +
            (body.lostReason || "Not specified") +
            ". Competitor: " +
            (body.competitor || "None") +
            ". " +
            (body.notes ? `Notes: ${body.notes}` : "");
        }

        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: id,
            action: "Stage Changed",
            description,
            userId: ctx.user.id,
          },
        });
      }

      return decryptFields(
        lead as unknown as Record<string, unknown>,
        ["name", "email", "phone", "company"]
      );
    });

    return NextResponse.json({
      success: true,
      data: updatedLead,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    await prisma.$transaction(async (tx) => {
      const existing = await tx.lead.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: { id: true },
      });
      if (!existing) {
        throw new ApiError(404, "Lead not found.");
      }

      await tx.lead.update({
        where: { id, tenantId: ctx.tenantId },
        data: {
          deletedAt: new Date(),
          updatedById: ctx.user.id,
          lastActivityAt: new Date(),
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          leadId: id,
          action: "Lead Deleted",
          description: "Lead was softly deleted",
          userId: ctx.user.id,
        },
      });
    });

    return NextResponse.json({
      success: true,
      data: { id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
