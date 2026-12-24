import { DealStage, Prisma, QuotationStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { formatCurrency, parsePagination, toNumber } from "@/lib/server/crm/formatters";
import {
  generateQuoteNumber,
  loadDealStageMap,
  quotationInclude,
  quotationScope,
  quotationWriteData,
  readQuotationInput,
  resolveOrCreateQuotationCustomer,
  serializeQuotation,
  syncDealFromQuotation,
} from "@/lib/server/crm/quotations";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { parseQuotationTheme } from "@/shared/lib/quotation-theme";
import type { QuotationStructuredPayload } from "@/shared/types/quotation";
import { isStructuredQuotationPayload } from "@/shared/validations/quotation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const scope = quotationScope(ctx, "read");
    const { page, limit, skip, search } = parsePagination(request.nextUrl.searchParams, 10, 500);
    const where: Prisma.QuotationWhereInput = {
      ...scope,
      ...(search ? { OR: [
        { quoteNumber: { contains: search, mode: "insensitive" } },
        { client: { contains: search, mode: "insensitive" } },
      ] } : {}),
    };
    const currency = ctx.tenantUser.tenant.currency || "INR";
    const [quotations, total, stats] = await Promise.all([
      prisma.quotation.findMany({
        where, include: quotationInclude, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take: limit,
      }),
      prisma.quotation.count({ where }),
      prisma.quotation.groupBy({ by: ["status"], where: scope, _count: { id: true }, _sum: { amount: true } }),
    ]);
    const totalValue = stats.reduce((sum, row) => sum + toNumber(row._sum.amount), 0);
    const count = (status: QuotationStatus) => String(stats.find((row) => row.status === status)?._count.id ?? 0);
    return NextResponse.json({ success: true, data: {
      stats: [
        { title: "Total Quotations", value: String(stats.reduce((sum, row) => sum + row._count.id, 0)) },
        { title: "Total Quote Value", value: formatCurrency(totalValue, currency), valueAmount: totalValue },
        { title: "Sent Quotes", value: count("SENT") },
        { title: "Accepted Quotes", value: count("APPROVED") },
      ],
      quotations: quotations.map((quote) => serializeQuotation(quote, currency)),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    quotationScope(ctx, "create");
    const body = await readQuotationInput(request);
    if (body.status === "APPROVED") quotationScope(ctx, "approve");

    const currency = ctx.tenantUser.tenant.currency || "INR";

    const quotation = await prisma.$transaction(async (tx) => {
      const tenantThemeRow = await tx.tenant.findUnique({
        where: { id: ctx.tenantId },
        select: { quotationTheme: true },
      });
      const activeTheme = parseQuotationTheme(tenantThemeRow?.quotationTheme);
      const brandingSnapshot = activeTheme
        ? (activeTheme as unknown as Prisma.InputJsonValue)
        : undefined;

      const data = await quotationWriteData(tx, ctx, body);
      if (!data.client) throw new ApiError(400, "Enter the company or customer name.");

      const ownerId = body.assignedToId || ctx.user.id;
      let resolvedDealId: string | null = data.dealId ?? body.dealId ?? null;
      let resolvedCustomerId: string | null = data.customerId ?? body.customerId ?? null;
      const resolvedLeadId: string | null = data.leadId ?? body.leadId ?? null;
      let autoCreatedCustomer = false;

      // Preserve existing Lead-to-Customer linkage if a Lead was supplied.
      if (resolvedLeadId && !resolvedCustomerId) {
        const lead = await tx.lead.findFirst({
          where: { id: resolvedLeadId, tenantId: ctx.tenantId, deletedAt: null },
          select: { customerId: true },
        });
        if (lead?.customerId) resolvedCustomerId = lead.customerId;
      }

      // Quotation-first: reuse selected/matched customer or create ONE customer.
      if (!resolvedCustomerId) {
        const customerResult = await resolveOrCreateQuotationCustomer(tx, ctx, {
          customerId: body.customerId,
          client: body.client || decryptField(data.client) || "",
          customerCompany: body.customerCompany,
          customerEmail: body.customerEmail,
          assignedToId: ownerId,
        });
        resolvedCustomerId = customerResult.customerId;
        autoCreatedCustomer = customerResult.created;
      }

      // Take the numbering lock for manual numbers too so they cannot race the sequence.
      const generated = await generateQuoteNumber(tx, ctx.tenantId);
      const quoteNumber = body.quoteNumber ?? generated;
      if (body.quoteNumber && await tx.quotation.count({ where: { tenantId: ctx.tenantId, quoteNumber } })) {
        throw new ApiError(409, "That quotation number already exists.");
      }

      const structuredItems = "items" in data && isStructuredQuotationPayload(data.items)
        ? (data.items as QuotationStructuredPayload)
        : null;

      let createdDealsCount = 0;

      if (structuredItems) {
        // Multi-project & structured single-project: ONE Deal per project, starting in PROPOSAL.
        const linkedProjects = [];
        for (let i = 0; i < structuredItems.projects.length; i += 1) {
          const project = structuredItems.projects[i];
          const existingDealId =
            project.dealId || (i === 0 && resolvedDealId ? resolvedDealId : null);

          if (existingDealId) {
            const existingDeal = await tx.deal.findFirst({
              where: { id: existingDealId, tenantId: ctx.tenantId, deletedAt: null },
              select: { id: true, stage: true },
            });
            if (!existingDeal) throw new ApiError(404, "Linked deal not found.");
            linkedProjects.push({
              ...project,
              dealId: existingDeal.id,
              dealStage: existingDeal.stage,
            });
          } else {
            const createdDeal = await tx.deal.create({
              data: {
                tenantId: ctx.tenantId,
                name: project.name.slice(0, 200),
                customerId: resolvedCustomerId,
                leadId: resolvedLeadId,
                value: project.finalAmount ?? project.amount,
                stage: body.startNegotiation ? DealStage.NEGOTIATION : DealStage.PROPOSAL,
                probability: body.startNegotiation ? 50 : 25,
                ownerId,
                source: "Quotation",
                description: project.description || null,
                status: "OPEN",
              },
              select: { id: true, name: true, stage: true },
            });
            createdDealsCount += 1;
            linkedProjects.push({
              ...project,
              dealId: createdDeal.id,
              dealStage: createdDeal.stage,
            });
          }
        }

        resolvedDealId = linkedProjects[0]?.dealId ?? null;
        const finalPayload: QuotationStructuredPayload = {
          version: 2,
          projects: linkedProjects,
          commonScope: structuredItems.commonScope,
        };

        const created = await tx.quotation.create({
          data: {
            ...data,
            client: data.client,
            items: finalPayload as unknown as Prisma.InputJsonValue,
            tenantId: ctx.tenantId,
            assignedToId: ownerId,
            dealId: resolvedDealId,
            customerId: resolvedCustomerId,
            leadId: resolvedLeadId,
            quoteNumber,
            ...(brandingSnapshot !== undefined ? { brandingSnapshot } : {}),
          },
          include: quotationInclude,
        });

        for (const project of linkedProjects) {
          if (!project.dealId) continue;
          const isNew = createdDealsCount > 0 && project.dealId !== body.dealId;
          await tx.timelineEvent.create({
            data: {
              tenantId: ctx.tenantId,
              userId: ctx.user.id,
              dealId: project.dealId,
              customerId: resolvedCustomerId,
              leadId: resolvedLeadId,
              action: isNew ? "DEAL_AUTO_CREATED" : "QUOTATION_PROJECT_LINKED",
              description: isNew
                ? `Deal "${project.name}" created automatically in ${project.dealStage} from quotation ${quoteNumber}.`
                : `Project "${project.name}" linked from quotation ${quoteNumber}.`,
              metadata: {
                source: "QUOTATION_FIRST",
                quotationId: created.id,
                quoteNumber,
                quotationProjectId: project.id,
                projectName: project.name,
                finalAmount: project.finalAmount ?? project.amount,
                autoCreatedCustomer,
              },
            },
          });

          if (body.dealId && project.dealId === body.dealId) {
            await syncDealFromQuotation(tx, ctx.tenantId, ctx.user.id, project.dealId, {
              ...created,
              amount: project.finalAmount ?? project.amount,
            }, {
              nextStage: body.startNegotiation ? DealStage.NEGOTIATION : undefined,
              reason: "Quotation created for existing deal",
              overrideName: project.name,
              overrideDescription: project.description || null,
              quotationProjectId: project.id,
            });
          }
        }

        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            userId: ctx.user.id,
            dealId: resolvedDealId,
            customerId: resolvedCustomerId,
            leadId: resolvedLeadId,
            action: "QUOTATION_CREATED",
            description: `Quotation ${quoteNumber} created (${linkedProjects.length} ${linkedProjects.length === 1 ? "project" : "projects"}) for ${formatCurrency(toNumber(created.amount), currency)}.`,
            metadata: {
              quotationId: created.id,
              quoteNumber,
              amount: toNumber(created.amount),
              status: created.status,
              projectCount: linkedProjects.length,
              createdDealsCount,
              autoCreatedCustomer,
            },
          },
        });

        return created;
      }

      // Legacy flat-items quotation path
      let autoCreatedDeal = false;
      if (!resolvedDealId) {
        const dealName = (body.projectTitle?.trim() || body.client?.trim() || decryptField(data.client) || "Untitled Opportunity").slice(0, 200);
        const dealDescription = body.projectDescription?.trim() || null;
        const createdDeal = await tx.deal.create({
          data: {
            tenantId: ctx.tenantId,
            name: dealName,
            customerId: resolvedCustomerId,
            leadId: resolvedLeadId,
            value: "amount" in data ? data.amount : 0,
            stage: body.startNegotiation ? DealStage.NEGOTIATION : DealStage.PROPOSAL,
            probability: body.startNegotiation ? 50 : 25,
            ownerId,
            source: "Quotation",
            description: dealDescription,
            status: "OPEN",
          },
          select: { id: true, name: true, stage: true },
        });
        resolvedDealId = createdDeal.id;
        autoCreatedDeal = true;

        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            userId: ctx.user.id,
            dealId: createdDeal.id,
            customerId: resolvedCustomerId,
            leadId: resolvedLeadId,
            action: "DEAL_AUTO_CREATED",
            description: `Deal "${createdDeal.name}" created automatically in ${createdDeal.stage} from quotation.`,
            metadata: { source: "QUOTATION_FIRST", autoCreatedCustomer },
          },
        });
      }

      const created = await tx.quotation.create({
        data: {
          ...data,
          client: data.client,
          tenantId: ctx.tenantId,
          assignedToId: ownerId,
          dealId: resolvedDealId,
          customerId: resolvedCustomerId,
          leadId: resolvedLeadId,
          quoteNumber,
          ...(brandingSnapshot !== undefined ? { brandingSnapshot } : {}),
        },
        include: quotationInclude,
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          dealId: resolvedDealId,
          customerId: resolvedCustomerId,
          leadId: resolvedLeadId,
          action: "QUOTATION_CREATED",
          description: `Quotation ${quoteNumber} created for ${formatCurrency(toNumber(created.amount), currency)}.`,
          metadata: {
            quotationId: created.id,
            quoteNumber,
            amount: toNumber(created.amount),
            status: created.status,
            autoCreatedDeal,
            autoCreatedCustomer,
          },
        },
      });

      if (!autoCreatedDeal && resolvedDealId) {
        await syncDealFromQuotation(tx, ctx.tenantId, ctx.user.id, resolvedDealId, created, {
          nextStage: body.startNegotiation ? DealStage.NEGOTIATION : undefined,
          reason: "Quotation created for existing deal",
        });
      }

      return tx.quotation.findFirstOrThrow({
        where: { id: created.id, tenantId: ctx.tenantId },
        include: quotationInclude,
      });
    });

    const stageMap = await loadDealStageMap(ctx.tenantId, quotation.items);
    return NextResponse.json({
      success: true,
      data: serializeQuotation(quotation, currency, stageMap),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
