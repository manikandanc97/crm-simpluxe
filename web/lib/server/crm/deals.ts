import { DealStage, LeadStage, Prisma } from "@prisma/client";
import { ensureProjectForWonDeal } from "@/lib/server/crm/projects";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";

export interface UpdateDealPayload {
  name?: string;
  companyId?: string | null;
  customerId?: string | null;
  leadId?: string | null;
  quotationId?: string | null;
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
  wonDate?: string | null;
  projectWorkType?: string | null;
  notes?: string | null;
  competitor?: string | null;
}

const ALLOWED_DEAL_STAGES: DealStage[] = [
  DealStage.PROPOSAL,
  DealStage.NEGOTIATION,
  DealStage.WON,
  DealStage.LOST,
];

const STAGE_DEFAULT_PROBABILITY: Partial<Record<DealStage, number>> = {
  [DealStage.PROPOSAL]: 25,
  [DealStage.NEGOTIATION]: 75,
  [DealStage.WON]: 100,
  [DealStage.LOST]: 0,
};

export async function updateDealForTenant(
  tenantId: string,
  id: string,
  userId: string,
  data: UpdateDealPayload
) {
  if (data.stage !== undefined && !ALLOWED_DEAL_STAGES.includes(data.stage)) {
    throw new ApiError(
      400,
      "Invalid deal stage. Allowed stages: PROPOSAL, NEGOTIATION, WON, LOST."
    );
  }

  return prisma.$transaction(async (tx) => {
    const oldDeal = await tx.deal.findFirst({
      where: { id, tenantId },
    });
    if (!oldDeal) {
      throw new ApiError(404, "Deal not found");
    }

    const { wonReason, actualRevenue, wonDate, projectWorkType, notes, competitor, lostReason, quotationId, ...cleanData } =
      data;

    // Guard against unsafe stage changes away from WON when the linked Project has financial records.
    if (
      oldDeal.stage === DealStage.WON &&
      cleanData.stage !== undefined &&
      cleanData.stage !== DealStage.WON
    ) {
      const linkedProject = await tx.project.findFirst({
        where: { dealId: oldDeal.id, tenantId, deletedAt: null },
        select: { id: true },
      });
      if (linkedProject) {
        const [invoiceCount, paymentCount] = await Promise.all([
          tx.invoice.count({ where: { projectId: linkedProject.id, tenantId } }),
          tx.payment.count({
            where: {
              tenantId,
              status: "SUCCESS",
              reversedAt: null,
              OR: [
                { projectId: linkedProject.id },
                { invoice: { projectId: linkedProject.id } },
              ],
            },
          }),
        ]);
        if (invoiceCount > 0 || paymentCount > 0) {
          throw new ApiError(
            409,
            "Cannot change deal stage from WON because its linked project has existing invoices or payments."
          );
        }
      }
    }

    if (projectWorkType && !PROJECT_WORK_TYPES.some((work) => work === projectWorkType)) {
      throw new ApiError(400, "Select a valid type of work.");
    }
    if (wonDate && (!/^\d{4}-\d{2}-\d{2}$/.test(wonDate) || Number.isNaN(new Date(`${wonDate}T12:00:00Z`).getTime()))) {
      throw new ApiError(400, "Select a valid won date.");
    }
    if (cleanData.stage === DealStage.WON && actualRevenue !== undefined && actualRevenue !== null) {
      try {
        const amount = new Prisma.Decimal(String(actualRevenue));
        if (!amount.isFinite() || amount.lt(0)) throw new Error("Invalid amount");
      } catch {
        throw new ApiError(400, "Actual revenue must be a non-negative amount.");
      }
    }

    if (cleanData.value !== undefined) {
      try {
        const amount = new Prisma.Decimal(String(cleanData.value));
        if (!amount.isFinite() || amount.lt(0)) throw new Error("Invalid amount");
      } catch {
        throw new ApiError(400, "Deal value must be a non-negative amount.");
      }
    }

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
    if (cleanData.stage === DealStage.WON && actualRevenue !== undefined && actualRevenue !== null) updateData.value = actualRevenue;
    if (cleanData.stage !== undefined) updateData.stage = cleanData.stage;
    if (cleanData.probability !== undefined) {
      updateData.probability = cleanData.probability;
    } else if (cleanData.stage !== undefined && cleanData.stage !== oldDeal.stage) {
      const defaultProb = STAGE_DEFAULT_PROBABILITY[cleanData.stage];
      if (defaultProb !== undefined) updateData.probability = defaultProb;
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
      const previousValue = Number(oldDeal.value);
      const nextValue = Number(updated.value);
      const valueChanged = Number.isFinite(nextValue) && nextValue !== previousValue;
      const isEnteringNegotiation =
        oldDeal.stage === DealStage.PROPOSAL && cleanData.stage === DealStage.NEGOTIATION;

      const description = isEnteringNegotiation && valueChanged
        ? `Stage changed from ${oldDeal.stage} to ${cleanData.stage}. Confirmed negotiated price: ${nextValue.toFixed(2)} (was ${previousValue.toFixed(2)}).${notes ? ` Note: ${notes}` : ""}`
        : isEnteringNegotiation
          ? `Stage changed from ${oldDeal.stage} to ${cleanData.stage}. Confirmed negotiated price: ${nextValue.toFixed(2)}.${notes ? ` Note: ${notes}` : ""}`
          : `Stage changed from ${oldDeal.stage} to ${cleanData.stage}`;

      await tx.timelineEvent.create({
        data: {
          tenantId,
          action: "STAGE_CHANGED",
          description,
          userId,
          dealId: updated.id,
          metadata: {
            previousStage: oldDeal.stage,
            nextStage: cleanData.stage,
            previousValue,
            newValue: nextValue,
            reason: notes ?? null,
          },
        },
      });

      if (oldDeal.leadId) {
        let leadStage: LeadStage | null = null;
        if (cleanData.stage === DealStage.PROPOSAL) {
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
          description: `Deal marked as WON! Revenue: ${String(actualRevenue ?? updated.value)}. Reason: ${wonReason || "Not specified"}. ${notes ? `Notes: ${notes}` : ""}`,
          userId,
          dealId: updated.id,
          metadata: { wonDate: wonDate ?? null, projectWorkType: projectWorkType ?? null },
        },
      });

      await ensureProjectForWonDeal(tx, {
        tenantId,
        dealId: updated.id,
        userId,
        companyId: updated.companyId,
        customerId: updated.customerId,
        ownerId: updated.ownerId,
        name: updated.name,
        description: projectWorkType || updated.description,
        contractValue: actualRevenue ?? updated.value,
        quotationId: quotationId ?? null,
        preferQuotationAmount: actualRevenue === undefined || actualRevenue === null,
        sourcePath: "DEAL_UPDATE_WON",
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
