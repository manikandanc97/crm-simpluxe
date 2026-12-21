import { DealStage, LeadStage, Prisma } from "@prisma/client";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export interface UpdateDealPayload {
  name?: string;
  companyId?: string | null;
  customerId?: string | null;
  leadId?: string | null;
  value?: number | string;
  stage?: DealStage;
  probability?: number;
  expectedCloseDate?: string | Date | null;
  ownerId?: string | null;
  source?: string;
  description?: string | null;
  status?: string;
  lostReason?: string | null;
  wonReason?: string | null;
  actualRevenue?: number | string | null;
  notes?: string | null;
  competitor?: string | null;
}

export async function updateDealForTenant(
  tenantId: string,
  id: string,
  userId: string,
  data: UpdateDealPayload
) {
  return prisma.$transaction(async (tx) => {
    const oldDeal = await tx.deal.findFirst({
      where: { id, tenantId },
    });
    if (!oldDeal) {
      throw new ApiError(404, "Deal not found");
    }

    const { wonReason, actualRevenue, notes, competitor, lostReason, ...cleanData } =
      data;

    if (
      cleanData.ownerId &&
      cleanData.ownerId !== oldDeal.ownerId &&
      cleanData.ownerId !== userId
    ) {
      const isValidOwner = await tx.tenantUser.findFirst({
        where: { userId: cleanData.ownerId, tenantId, status: "ACTIVE" },
      });
      if (!isValidOwner) {
        throw new ApiError(400, "Invalid deal owner");
      }
    }

    const updateData: Prisma.DealUncheckedUpdateInput = {};
    if (cleanData.name !== undefined) updateData.name = cleanData.name;
    if (cleanData.companyId !== undefined) updateData.companyId = cleanData.companyId;
    if (cleanData.customerId !== undefined) updateData.customerId = cleanData.customerId;
    if (cleanData.leadId !== undefined) updateData.leadId = cleanData.leadId;
    if (cleanData.value !== undefined) updateData.value = cleanData.value;
    if (cleanData.stage !== undefined) updateData.stage = cleanData.stage;
    if (cleanData.probability !== undefined) {
      updateData.probability = cleanData.probability;
    }
    if (cleanData.expectedCloseDate !== undefined) {
      updateData.expectedCloseDate = cleanData.expectedCloseDate
        ? new Date(cleanData.expectedCloseDate)
        : null;
    }
    if (cleanData.ownerId !== undefined) updateData.ownerId = cleanData.ownerId;
    if (cleanData.source !== undefined) updateData.source = cleanData.source;
    if (cleanData.description !== undefined) {
      updateData.description = cleanData.description;
    }
    if (cleanData.status !== undefined) updateData.status = cleanData.status;
    if (lostReason !== undefined) updateData.lostReason = lostReason;

    const updated = await tx.deal.update({
      where: { id, tenantId },
      data: updateData,
    });

    if (cleanData.stage && oldDeal.stage !== cleanData.stage) {
      await tx.timelineEvent.create({
        data: {
          tenantId,
          action: "STAGE_CHANGED",
          description: `Stage changed from ${oldDeal.stage} to ${cleanData.stage}`,
          userId,
          dealId: updated.id,
        },
      });

      if (oldDeal.leadId) {
        let leadStage: LeadStage | null = null;
        if (cleanData.stage === DealStage.NEW) leadStage = LeadStage.NEW;
        else if (cleanData.stage === DealStage.PROPOSAL) {
          leadStage = LeadStage.PROPOSAL_SENT;
        } else if (cleanData.stage === DealStage.NEGOTIATION) {
          leadStage = LeadStage.CONTACTED;
        } else if (cleanData.stage === DealStage.WON) leadStage = LeadStage.WON;
        else if (cleanData.stage === DealStage.LOST) leadStage = LeadStage.LOST;

        if (leadStage) {
          await tx.lead.updateMany({
            where: { id: oldDeal.leadId, tenantId },
            data: { stage: leadStage },
          });
        }
      }
    }

    if (cleanData.stage === DealStage.WON && oldDeal.stage !== DealStage.WON) {
      await tx.timelineEvent.create({
        data: {
          tenantId,
          action: "DEAL_WON",
          description: `Deal marked as WON! Revenue: ${String(actualRevenue || updated.value)}. Reason: ${wonReason || "Not specified"}. ${notes ? `Notes: ${notes}` : ""}`,
          userId,
          dealId: updated.id,
        },
      });
    } else if (
      cleanData.stage === DealStage.LOST &&
      oldDeal.stage !== DealStage.LOST
    ) {
      await tx.timelineEvent.create({
        data: {
          tenantId,
          action: "DEAL_LOST",
          description: `Deal marked as LOST. Reason: ${lostReason || "Not specified"}. Competitor: ${competitor || "None"}. ${notes ? `Notes: ${notes}` : ""}`,
          userId,
          dealId: updated.id,
        },
      });
    }

    return updated;
  });
}
