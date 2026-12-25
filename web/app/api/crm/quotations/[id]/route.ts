import { DealStage, Prisma, QuotationStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { toNumber } from "@/lib/server/crm/formatters";
import {
  hasProjectCommercialChanged,
  isDealLockedForQuotationSync,
  resolveDealStageForQuotationAction,
  shouldCreateQuotationRevision,
} from "@/lib/server/crm/lifecycle-rules";
import {
  generateQuoteNumber,
  loadDealStageMap,
  quotationInclude,
  quotationScope,
  quotationWriteData,
  readQuotationInput,
  serializeQuotation,
  syncDealFromQuotation,
} from "@/lib/server/crm/quotations";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { decryptField } from "@/lib/server/encryption";
import { parseQuotationTheme } from "@/shared/lib/quotation-theme";
import type { QuotationStructuredPayload } from "@/shared/types/quotation";
import { isStructuredQuotationPayload } from "@/shared/validations/quotation";
import {
  decryptVerificationToken,
  getPublicVerifyUrl,
} from "@/lib/server/security/document-security";
import { generateVerificationQrDataUrl } from "@/lib/server/security/qr-code";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const scope = quotationScope(ctx, "read");
    const quotation = await prisma.quotation.findFirst({ where: { ...scope, id }, include: quotationInclude })
      ?? await prisma.quotation.findFirst({ where: { ...scope, quoteNumber: id }, include: quotationInclude });
    if (!quotation) throw new ApiError(404, "Quotation not found.");
    const tenant = ctx.tenantUser.tenant;
    const isSimpluxe = tenant.slug === (process.env.SIMPLUXE_BRAND_TENANT_SLUG || "simpluxe");
    const stageMap = await loadDealStageMap(ctx.tenantId, quotation.items);
    const snapshot = parseQuotationTheme(quotation.brandingSnapshot);

    // If the quotation has a captured brandingSnapshot, use it (overriding
    // SIMPLUXE_QUOTATION_ACCENT). Older quotations without a snapshot keep
    // their legacy branding intact.
    const branding = snapshot
      ? {
          name: tenant.name,
          logo: snapshot.logo ?? tenant.logo,
          accent: snapshot.accentColor,
          website: isSimpluxe ? "simpluxe.in" : undefined,
          email: isSimpluxe ? "connect@simpluxe.in" : undefined,
          phone: isSimpluxe ? (process.env.SIMPLUXE_BUSINESS_PHONE || "+91 86757 48207") : undefined,
          address: decryptField(tenant.address) || undefined,
          gstin: decryptField(tenant.taxId) || undefined,
          filenamePrefix: isSimpluxe ? "Simpluxe-" : "",
          template: snapshot.template,
          showQuoteNumber: snapshot.showQuoteNumber,
          showCompanyLogo: snapshot.showCompanyLogo,
          showCompanyAddress: snapshot.showCompanyAddress,
          showGSTIN: snapshot.showGSTIN,
          showAuthorizedSignatory: snapshot.showAuthorizedSignatory,
          showPageNumber: snapshot.showPageNumber,
          showGeneratedDate: snapshot.showGeneratedDate,
          showQrCode: snapshot.showQrCode,
        }
      : {
          name: tenant.name,
          logo: tenant.logo,
          accent: isSimpluxe ? process.env.SIMPLUXE_QUOTATION_ACCENT : tenant.brandPrimaryColor,
          website: isSimpluxe ? "simpluxe.in" : undefined,
          email: isSimpluxe ? "connect@simpluxe.in" : undefined,
          phone: isSimpluxe ? (process.env.SIMPLUXE_BUSINESS_PHONE || "+91 86757 48207") : undefined,
          address: decryptField(tenant.address) || undefined,
          gstin: decryptField(tenant.taxId) || undefined,
          filenamePrefix: isSimpluxe ? "Simpluxe-" : "",
        };

    const plainToken = decryptVerificationToken(quotation.verificationToken);
    const verificationQrUrl =
      plainToken && quotation.status !== "DRAFT"
        ? await generateVerificationQrDataUrl(getPublicVerifyUrl(plainToken))
        : null;

    return NextResponse.json({
      success: true,
      data: {
        ...serializeQuotation(quotation, tenant.currency, stageMap),
        branding,
        revisionNumber: quotation.revisionNumber ?? 1,
        issuedAt: quotation.issuedAt ? quotation.issuedAt.toISOString() : null,
        verificationQrUrl,
        integrityHash: quotation.integrityHash ?? null,
      },
    }, { headers: { "Cache-Control": "private, no-store, no-cache, must-revalidate", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const scope = quotationScope(ctx, "update");
    const body = await readQuotationInput(request);
    const approval = body.status === "APPROVED" ? quotationScope(ctx, "approve") : {};

    const hasCommercialEdit =
      body.projects !== undefined ||
      body.commonScope !== undefined ||
      body.items !== undefined ||
      body.discount !== undefined ||
      body.tax !== undefined ||
      body.amount !== undefined ||
      body.projectTitle !== undefined ||
      body.projectDescription !== undefined;

    const quotation = await prisma.$transaction(async (tx) => {
      const where = { id, AND: [scope, approval] };
      const existing = await tx.quotation.findFirst({
        where,
        include: { deal: { select: { id: true, stage: true, value: true, tenantId: true } } },
      });
      if (!existing) throw new ApiError(404, "Quotation not found.");

      if (existing.status === "APPROVED" && hasCommercialEdit && !body.createRevision) {
        throw new ApiError(
          400,
          "Accepted quotations are locked and cannot be directly modified. Create a new revision instead."
        );
      }

      const existingStructured = isStructuredQuotationPayload(existing.items)
        ? existing.items
        : null;
      const linkedDeal = existing.deal?.tenantId === ctx.tenantId ? existing.deal : null;

      // Single-project / legacy lock check
      if (!existingStructured && linkedDeal && isDealLockedForQuotationSync(linkedDeal.stage) && hasCommercialEdit) {
        throw new ApiError(
          409,
          `Cannot modify commercial terms of a quotation linked to a ${linkedDeal.stage} deal. Project contract value is locked.`
        );
      }

      const data = await quotationWriteData(tx, ctx, body, existing);
      const nextStructured = "items" in data && isStructuredQuotationPayload(data.items)
        ? (data.items as QuotationStructuredPayload)
        : null;

      // Multi-project per-Deal matching, lock guards, and creation of missing Deals
      if (nextStructured) {
        const prevById = new Map((existingStructured?.projects ?? []).map((p) => [p.id, p]));
        const referencedDealIds = Array.from(
          new Set(
            [
              ...(existingStructured?.projects ?? []).map((p) => p.dealId),
              ...nextStructured.projects.map((p) => p.dealId),
            ].filter((dealId): dealId is string => typeof dealId === "string" && dealId.length > 0)
          )
        );
        const dealRows = referencedDealIds.length > 0
          ? await tx.deal.findMany({
              where: { tenantId: ctx.tenantId, deletedAt: null, id: { in: referencedDealIds } },
              select: { id: true, stage: true, value: true, name: true },
            })
          : [];
        const dealById = new Map(dealRows.map((d) => [d.id, d]));

        // Enforce lock on WON/LOST projects using stable project IDs
        if (existingStructured && hasCommercialEdit) {
          for (const prevProject of existingStructured.projects) {
            const deal = prevProject.dealId ? dealById.get(prevProject.dealId) : null;
            if (!deal || !isDealLockedForQuotationSync(deal.stage)) continue;

            const nextProject = nextStructured.projects.find((p) => p.id === prevProject.id);
            if (!nextProject) {
              throw new ApiError(
                409,
                `Cannot remove project "${prevProject.name}" because its linked deal is ${deal.stage}.`
              );
            }
            if (hasProjectCommercialChanged(prevProject, nextProject)) {
              throw new ApiError(
                409,
                `Cannot modify "${prevProject.name}" because its linked deal is ${deal.stage}. Confirmed project scope and pricing are locked.`
              );
            }
          }
        }

        // Preserve stable dealId links and create new Deals only for newly added projects
        const reconciledProjects = [];
        const newlyCreatedDealIds = new Set<string>();
        for (const project of nextStructured.projects) {
          const prev = prevById.get(project.id);
          const candidateDealId = prev?.dealId ?? project.dealId ?? null;
          if (candidateDealId && dealById.has(candidateDealId)) {
            const deal = dealById.get(candidateDealId)!;
            reconciledProjects.push({
              ...project,
              dealId: deal.id,
              dealStage: deal.stage,
            });
          } else {
            const createdDeal = await tx.deal.create({
              data: {
                tenantId: ctx.tenantId,
                name: project.name.slice(0, 200),
                customerId: data.customerId ?? existing.customerId,
                leadId: data.leadId ?? existing.leadId,
                value: project.finalAmount ?? project.amount,
                stage: body.startNegotiation ? DealStage.NEGOTIATION : DealStage.PROPOSAL,
                probability: body.startNegotiation ? 50 : 25,
                ownerId: data.assignedToId ?? existing.assignedToId ?? ctx.user.id,
                source: "Quotation",
                description: project.description || null,
                status: "OPEN",
              },
              select: { id: true, stage: true },
            });
            newlyCreatedDealIds.add(createdDeal.id);
            reconciledProjects.push({
              ...project,
              dealId: createdDeal.id,
              dealStage: createdDeal.stage,
            });
          }
        }

        const reconciledPayload: QuotationStructuredPayload = {
          version: 2,
          projects: reconciledProjects,
          commonScope: nextStructured.commonScope,
        };
        const reconciledDealId = reconciledProjects[0]?.dealId ?? existing.dealId;
        const writePayload: Prisma.QuotationUncheckedUpdateInput = {
          ...data,
          items: reconciledPayload as unknown as Prisma.InputJsonValue,
          dealId: reconciledDealId,
        };

        // Safe removal audit trail: never delete existing Deals with business history
        const keptProjectIds = new Set(reconciledProjects.map((p) => p.id));
        const removedProjects = (existingStructured?.projects ?? []).filter(
          (p) => !keptProjectIds.has(p.id) && p.dealId
        );

        const createRevision =
          Boolean(body.createRevision) ||
          (hasCommercialEdit && shouldCreateQuotationRevision(existing.status));

        let saved;
        if (createRevision) {
          const quoteNumber = await generateQuoteNumber(tx, ctx.tenantId);
          saved = await tx.quotation.create({
            data: {
              tenantId: ctx.tenantId,
              assignedToId: data.assignedToId ?? existing.assignedToId ?? ctx.user.id,
              dealId: reconciledDealId,
              customerId: data.customerId ?? existing.customerId,
              leadId: data.leadId ?? existing.leadId,
              quoteNumber,
              client: data.client ?? existing.client,
              projectTitle: data.projectTitle ?? existing.projectTitle,
              projectDescription: data.projectDescription ?? existing.projectDescription,
              customerPhone:
                "customerPhone" in data ? data.customerPhone : existing.customerPhone,
              industry:
                "industry" in data ? data.industry : existing.industry,
              quotationDate: data.quotationDate ?? existing.quotationDate,
              validTill: data.validTill !== undefined ? data.validTill : existing.validTill,
              items: reconciledPayload as unknown as Prisma.InputJsonValue,
              amount: "amount" in data ? data.amount : existing.amount,
              discount: "discount" in data ? data.discount : existing.discount,
              tax: "tax" in data ? data.tax : existing.tax,
              notes: data.notes ?? existing.notes,
              status: body.status ?? QuotationStatus.DRAFT,
            },
            include: quotationInclude,
          });

          await tx.timelineEvent.create({
            data: {
              tenantId: ctx.tenantId,
              userId: ctx.user.id,
              dealId: saved.dealId,
              customerId: saved.customerId,
              leadId: saved.leadId,
              action: "QUOTATION_REVISED",
              description: `Quotation revised from ${existing.quoteNumber} (${toNumber(existing.amount).toFixed(2)}) to ${saved.quoteNumber} (${toNumber(saved.amount).toFixed(2)}).`,
              metadata: {
                previousQuotationId: existing.id,
                previousQuoteNumber: existing.quoteNumber,
                previousAmount: toNumber(existing.amount),
                newQuotationId: saved.id,
                newQuoteNumber: saved.quoteNumber,
                newAmount: toNumber(saved.amount),
              },
            },
          });
        } else {
          saved = await tx.quotation.update({ where, data: writePayload, include: quotationInclude });
        }

        // Record explicit lifecycle transitions for removed projects (preserving Deals)
        for (const removed of removedProjects) {
          if (!removed.dealId) continue;
          await tx.timelineEvent.create({
            data: {
              tenantId: ctx.tenantId,
              userId: ctx.user.id,
              dealId: removed.dealId,
              customerId: saved.customerId,
              action: "QUOTATION_PROJECT_REMOVED",
              description: `Project "${removed.name}" was removed from quotation ${saved.quoteNumber}. The linked deal was preserved.`,
              metadata: {
                quotationId: saved.id,
                quoteNumber: saved.quoteNumber,
                quotationProjectId: removed.id,
              },
            },
          });
        }

        // Sync only affected unlocked Deals (independent negotiation!)
        for (const project of reconciledProjects) {
          if (!project.dealId) continue;
          if (newlyCreatedDealIds.has(project.dealId)) {
            await tx.timelineEvent.create({
              data: {
                tenantId: ctx.tenantId,
                userId: ctx.user.id,
                dealId: project.dealId,
                customerId: saved.customerId,
                action: "DEAL_AUTO_CREATED",
                description: `Deal "${project.name}" created from quotation ${saved.quoteNumber}.`,
                metadata: {
                  source: "QUOTATION_FIRST",
                  quotationId: saved.id,
                  quoteNumber: saved.quoteNumber,
                  quotationProjectId: project.id,
                  projectName: project.name,
                  finalAmount: project.finalAmount ?? project.amount,
                },
              },
            });
            continue;
          }

          const deal = dealById.get(project.dealId);
          if (!deal || isDealLockedForQuotationSync(deal.stage)) continue;

          const prev = prevById.get(project.id);
          const changed = !prev || hasProjectCommercialChanged(prev, project);
          if (changed || body.startNegotiation) {
            const nextStage = body.startNegotiation
              ? DealStage.NEGOTIATION
              : resolveDealStageForQuotationAction(deal.stage, "REVISED");
            await syncDealFromQuotation(tx, ctx.tenantId, ctx.user.id, deal.id, {
              ...saved,
              amount: project.finalAmount ?? project.amount,
            }, {
              nextStage,
              forceActiveCheck: false,
              reason: createRevision
                ? `Quotation revised to ${saved.quoteNumber}`
                : `Project "${project.name}" updated in ${saved.quoteNumber}`,
              overrideName: project.name,
              overrideDescription: project.description || null,
              quotationProjectId: project.id,
            });
          } else if (createRevision) {
            // Link unchanged deal to the new revision metadata for Won handoff lookup
            await tx.timelineEvent.create({
              data: {
                tenantId: ctx.tenantId,
                userId: ctx.user.id,
                dealId: deal.id,
                customerId: saved.customerId,
                action: "QUOTATION_PROJECT_LINKED",
                description: `Project "${project.name}" carried forward to revision ${saved.quoteNumber}.`,
                metadata: {
                  quotationId: saved.id,
                  quoteNumber: saved.quoteNumber,
                  quotationProjectId: project.id,
                  finalAmount: project.finalAmount ?? project.amount,
                },
              },
            });
          }
        }

        return saved;
      }

      // Legacy flat-items update / revision path
      const createRevision =
        Boolean(body.createRevision) ||
        (hasCommercialEdit && shouldCreateQuotationRevision(existing.status));

      if (createRevision) {
        const quoteNumber = await generateQuoteNumber(tx, ctx.tenantId);
        const revised = await tx.quotation.create({
          data: {
            tenantId: ctx.tenantId,
            assignedToId: data.assignedToId ?? existing.assignedToId ?? ctx.user.id,
            dealId: data.dealId ?? existing.dealId,
            customerId: data.customerId ?? existing.customerId,
            leadId: data.leadId ?? existing.leadId,
            quoteNumber,
            client: data.client ?? existing.client,
            projectTitle: data.projectTitle ?? existing.projectTitle,
            projectDescription: data.projectDescription ?? existing.projectDescription,
            customerPhone:
              "customerPhone" in data ? data.customerPhone : existing.customerPhone,
            industry:
              "industry" in data ? data.industry : existing.industry,
            quotationDate: data.quotationDate ?? existing.quotationDate,
            validTill: data.validTill !== undefined ? data.validTill : existing.validTill,
            items: ("items" in data ? data.items : existing.items) ?? undefined,
            amount: "amount" in data ? data.amount : existing.amount,
            discount: "discount" in data ? data.discount : existing.discount,
            tax: "tax" in data ? data.tax : existing.tax,
            notes: data.notes ?? existing.notes,
            status: body.status ?? QuotationStatus.DRAFT,
          },
          include: quotationInclude,
        });

        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            userId: ctx.user.id,
            dealId: revised.dealId,
            customerId: revised.customerId,
            leadId: revised.leadId,
            action: "QUOTATION_REVISED",
            description: `Quotation revised from ${existing.quoteNumber} (${toNumber(existing.amount).toFixed(2)}) to ${revised.quoteNumber} (${toNumber(revised.amount).toFixed(2)}).`,
            metadata: {
              previousQuotationId: existing.id,
              previousQuoteNumber: existing.quoteNumber,
              previousAmount: toNumber(existing.amount),
              newQuotationId: revised.id,
              newQuoteNumber: revised.quoteNumber,
              newAmount: toNumber(revised.amount),
            },
          },
        });

        if (revised.dealId && linkedDeal && !isDealLockedForQuotationSync(linkedDeal.stage)) {
          const nextStage = body.startNegotiation
            ? DealStage.NEGOTIATION
            : resolveDealStageForQuotationAction(linkedDeal.stage, "REVISED");
          await syncDealFromQuotation(tx, ctx.tenantId, ctx.user.id, revised.dealId, revised, {
            nextStage,
            reason: `Quotation revised to ${revised.quoteNumber}`,
          });
        }

        return tx.quotation.findFirstOrThrow({
          where: { id: revised.id, tenantId: ctx.tenantId },
          include: quotationInclude,
        });
      }

      const updated = await tx.quotation.update({ where, data, include: quotationInclude });

      if (updated.dealId && linkedDeal && !isDealLockedForQuotationSync(linkedDeal.stage) && (hasCommercialEdit || body.startNegotiation)) {
        const nextStage = body.startNegotiation
          ? DealStage.NEGOTIATION
          : resolveDealStageForQuotationAction(linkedDeal.stage, "REVISED");
        await syncDealFromQuotation(tx, ctx.tenantId, ctx.user.id, updated.dealId, updated, {
          nextStage,
          reason: `Quotation ${updated.quoteNumber} updated`,
        });
      }

      return tx.quotation.findFirstOrThrow({
        where: { id: updated.id, tenantId: ctx.tenantId },
        include: quotationInclude,
      });
    });

    const stageMap = await loadDealStageMap(ctx.tenantId, quotation.items);
    return NextResponse.json({
      success: true,
      data: serializeQuotation(quotation, ctx.tenantUser.tenant.currency, stageMap),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const result = await prisma.quotation.updateMany({
      where: { id, ...quotationScope(ctx, "delete") },
      data: { deletedAt: new Date() },
    });
    if (!result.count) throw new ApiError(404, "Quotation not found.");
    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    return handleApiError(error);
  }
}
