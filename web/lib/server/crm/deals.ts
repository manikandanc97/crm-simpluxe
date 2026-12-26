import { DealStage, LeadStage, Prisma } from "@prisma/client";
import { ensureProjectForWonDeal } from "@/lib/server/crm/projects";
import { decryptField, encryptField, hashField } from "@/lib/server/encryption";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { PROJECT_WORK_TYPES } from "@/shared/constants/project-work-types";
import { capitalizeWords } from "@/shared/utils/formatters";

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

export async function assertDealRelationsBelongToTenant(
  tx: Prisma.TransactionClient,
  tenantId: string,
  input: Pick<UpdateDealPayload, "companyId" | "customerId" | "leadId">
) {
  const active = { tenantId, deletedAt: null };
  const [company, customer, lead] = await Promise.all([
    input.companyId && tx.company.findFirst({ where: { ...active, id: input.companyId }, select: { id: true } }),
    input.customerId && tx.customer.findFirst({ where: { ...active, id: input.customerId }, select: { id: true } }),
    input.leadId && tx.lead.findFirst({ where: { ...active, id: input.leadId }, select: { id: true } }),
  ]);
  if (input.companyId && !company) throw new ApiError(400, "Select an active company in this workspace.");
  if (input.customerId && !customer) throw new ApiError(400, "Select an active customer in this workspace.");
  if (input.leadId && !lead) throw new ApiError(400, "Select an active lead in this workspace.");
}

export function parseDealAmount(value: number | string, label: string): Prisma.Decimal {
  try {
    const amount = new Prisma.Decimal(String(value));
    if (amount.isFinite() && amount.gte(0) && amount.lte("9999999999.99")) return amount;
  } catch {
    // Report malformed numbers and out-of-range values with the same validation error.
  }
  throw new ApiError(400, `${label} must be a non-negative amount up to 9999999999.99.`);
}

export async function ensureCustomerForWonDeal(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string;
    dealId: string;
    dealName: string;
    leadId: string | null;
    companyId: string | null;
    customerId: string | null;
  }
): Promise<string> {
  if (input.customerId) {
    return input.customerId;
  }

  let leadRecord: {
    id: string;
    customerId: string | null;
    name: string;
    email: string | null;
    company: string | null;
    companyId: string | null;
  } | null = null;

  if (input.leadId) {
    leadRecord = await tx.lead.findFirst({
      where: { id: input.leadId, tenantId: input.tenantId },
      select: {
        id: true,
        customerId: true,
        name: true,
        email: true,
        company: true,
        companyId: true,
      },
    });
    if (leadRecord?.customerId) {
      await tx.deal.update({
        where: { id: input.dealId },
        data: { customerId: leadRecord.customerId },
      });
      return leadRecord.customerId;
    }
  }

  const companyRecord = input.companyId
    ? await tx.company.findFirst({
        where: { id: input.companyId, tenantId: input.tenantId },
        select: { id: true, name: true, email: true },
      })
    : null;

  const plainName =
    capitalizeWords(leadRecord ? decryptField(leadRecord.name) : "") ||
    capitalizeWords(companyRecord ? decryptField(companyRecord.name) : "") ||
    capitalizeWords(input.dealName) ||
    "Customer";

  const plainEmail =
    (leadRecord ? decryptField(leadRecord.email) : null) ||
    (companyRecord ? decryptField(companyRecord.email) : null) ||
    "";

  const plainCompany =
    capitalizeWords(leadRecord ? decryptField(leadRecord.company) : "") ||
    capitalizeWords(companyRecord ? decryptField(companyRecord.name) : "") ||
    "";

  const emailHash = hashField(plainEmail);
  const existingCustomer = emailHash
    ? await tx.customer.findFirst({
        where: { tenantId: input.tenantId, emailHash, deletedAt: null },
        select: { id: true },
      })
    : null;

  const customer =
    existingCustomer ??
    (await tx.customer.create({
      data: {
        tenantId: input.tenantId,
        name: encryptField(plainName)!,
        email: encryptField(plainEmail),
        emailHash,
        company: encryptField(plainCompany)!,
        companyId: input.companyId ?? leadRecord?.companyId ?? null,
        status: "ACTIVE",
      },
      select: { id: true },
    }));

  await tx.deal.update({
    where: { id: input.dealId },
    data: { customerId: customer.id },
  });

  if (leadRecord) {
    await tx.lead.updateMany({
      where: { id: leadRecord.id, tenantId: input.tenantId },
      data: { customerId: customer.id },
    });
  }

  return customer.id;
}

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
    await tx.$queryRaw`
      SELECT "id" FROM "Deal"
      WHERE "id" = ${id} AND "tenantId" = ${tenantId} AND "deletedAt" IS NULL
      FOR UPDATE
    `;
    const oldDeal = await tx.deal.findFirst({
      where: { id, tenantId, deletedAt: null },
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
    await assertDealRelationsBelongToTenant(tx, tenantId, cleanData);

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
    if (cleanData.value !== undefined) updateData.value = parseDealAmount(cleanData.value, "Deal value");
    if (cleanData.stage === DealStage.WON && actualRevenue !== undefined && actualRevenue !== null) updateData.value = parseDealAmount(actualRevenue, "Actual revenue");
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
      const resolvedCustomerId = await ensureCustomerForWonDeal(tx, {
        tenantId,
        dealId: updated.id,
        dealName: updated.name,
        leadId: updated.leadId,
        companyId: updated.companyId,
        customerId: updated.customerId,
      });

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

      let resolvedProjectDescription = projectWorkType || updated.description;
      if (!resolvedProjectDescription && updated.leadId) {
        const linkedLead = await tx.lead.findFirst({
          where: { id: updated.leadId, tenantId },
          select: { serviceRequired: true },
        });
        resolvedProjectDescription = linkedLead?.serviceRequired || null;
      }

      await ensureProjectForWonDeal(tx, {
        tenantId,
        dealId: updated.id,
        userId,
        companyId: updated.companyId,
        customerId: resolvedCustomerId,
        ownerId: updated.ownerId,
        name: updated.name,
        description: resolvedProjectDescription,
        contractValue: actualRevenue ?? updated.value,
        quotationId: quotationId ?? null,
        preferQuotationAmount: actualRevenue === undefined || actualRevenue === null,
        sourcePath: "DEAL_UPDATE_WON",
      });

      updated.customerId = resolvedCustomerId;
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
