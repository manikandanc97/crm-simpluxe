import { QuotationStatus, Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { toNumber } from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import {
  computeSnapshotIntegrityHash,
  generateVerificationCredentials,
  type IssuedDocumentSnapshot,
} from "@/lib/server/security/document-security";
import { isStructuredQuotationPayload } from "@/shared/validations/quotation";
import {
  isDealLockedForQuotationSync,
  resolveDealStageForQuotationAction,
} from "@/lib/server/crm/lifecycle-rules";
import {
  quotationInclude,
  quotationScope,
  serializeQuotation,
  syncDealFromQuotation,
} from "@/lib/server/crm/quotations";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const statusPayloadSchema = z.object({
  status: z.enum(QuotationStatus).optional(),
  action: z.enum(["START_NEGOTIATION"]).optional(),
});

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const raw = await request.json().catch(() => null);
    const normalized = raw?.status === "ACCEPTED" ? { ...raw, status: "APPROVED" } : raw;
    const parsed = statusPayloadSchema.safeParse(normalized);
    if (!parsed.success || (!parsed.data.status && !parsed.data.action)) {
      throw new ApiError(400, "Choose a valid quotation status or action.");
    }

    const scope = quotationScope(ctx, "update");
    const approval = parsed.data.status === "APPROVED" ? quotationScope(ctx, "approve") : {};
    const where = { id, AND: [scope, approval] };

    const quotation = await prisma.$transaction(async (tx) => {
      const existing = await tx.quotation.findFirst({
        where,
        include: { deal: { select: { id: true, stage: true, tenantId: true } } },
      });
      if (!existing) throw new ApiError(404, "Quotation not found.");

      const nextQuotationStatus = parsed.data.status ?? existing.status;
      const isIssuingNow =
        (nextQuotationStatus === "SENT" || nextQuotationStatus === "APPROVED") &&
        !existing.verificationTokenHash;

      let securityUpdate: Prisma.QuotationUncheckedUpdateInput = {};
      if (isIssuingNow) {
        const issuedAt = new Date();
        const creds = generateVerificationCredentials();
        const currency = ctx.tenantUser.tenant.currency || "INR";
        const totalAmt = toNumber(existing.amount);
        const discountAmt = toNumber(existing.discount);
        const taxAmt = toNumber(existing.tax);
        const subtotalAmt = Math.max(0, totalAmt + discountAmt - taxAmt);
        const services: IssuedDocumentSnapshot["services"] = [];
        if (isStructuredQuotationPayload(existing.items)) {
          for (const proj of existing.items.projects) {
            for (const svc of proj.services) {
              services.push({
                name: svc.name,
                description: svc.description || null,
              });
            }
          }
        }
        const issuedSnapshot: IssuedDocumentSnapshot = {
          version: 1,
          documentType: "QUOTATION",
          documentNumber: existing.quoteNumber,
          revisionNumber: existing.revisionNumber ?? 1,
          issuedAt: issuedAt.toISOString(),
          currency,
          customerName: decryptField(existing.client) || null,
          projectName: decryptField(existing.projectTitle) || null,
          services,
          subtotal: subtotalAmt,
          discount: discountAmt,
          tax: taxAmt,
          totalAmount: totalAmt,
        };
        securityUpdate = {
          issuedAt,
          verificationToken: creds.encryptedToken,
          verificationTokenHash: creds.tokenHash,
          issuedSnapshot: issuedSnapshot as unknown as Prisma.InputJsonValue,
          integrityHash: computeSnapshotIntegrityHash(issuedSnapshot),
        };
      }

      const updated = parsed.data.status
        ? await tx.quotation.update({
            where,
            data: { status: nextQuotationStatus, ...securityUpdate },
            include: quotationInclude,
          })
        : await tx.quotation.findFirstOrThrow({ where, include: quotationInclude });

      const linkedDeal = existing.deal?.tenantId === ctx.tenantId ? existing.deal : null;
      if (linkedDeal && !isDealLockedForQuotationSync(linkedDeal.stage)) {
        const lifecycleAction = parsed.data.action === "START_NEGOTIATION"
          ? "START_NEGOTIATION"
          : (nextQuotationStatus === "DRAFT" || nextQuotationStatus === "PENDING" ? "CREATED" : nextQuotationStatus);
        const nextDealStage = resolveDealStageForQuotationAction(linkedDeal.stage, lifecycleAction);

        if (parsed.data.action === "START_NEGOTIATION" || nextQuotationStatus === "APPROVED" || nextDealStage !== linkedDeal.stage) {
          await syncDealFromQuotation(tx, ctx.tenantId, ctx.user.id, linkedDeal.id, updated, {
            nextStage: nextDealStage,
            reason: parsed.data.action === "START_NEGOTIATION"
              ? "Negotiation started from quotation"
              : `Quotation status changed to ${nextQuotationStatus}`,
          });
        }
      }

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          userId: ctx.user.id,
          dealId: updated.dealId,
          customerId: updated.customerId,
          leadId: updated.leadId,
          action: parsed.data.action === "START_NEGOTIATION"
            ? "QUOTATION_NEGOTIATION_STARTED"
            : "QUOTATION_STATUS_CHANGED",
          description: parsed.data.action === "START_NEGOTIATION"
            ? `Negotiation started on quotation ${updated.quoteNumber}.`
            : `Quotation ${updated.quoteNumber} status changed from ${existing.status} to ${nextQuotationStatus}.`,
          metadata: {
            quotationId: updated.id,
            quoteNumber: updated.quoteNumber,
            previousStatus: existing.status,
            newStatus: nextQuotationStatus,
          },
        },
      });

      return tx.quotation.findFirstOrThrow({
        where: { id: updated.id, tenantId: ctx.tenantId },
        include: quotationInclude,
      });
    });

    return NextResponse.json({
      success: true,
      data: serializeQuotation(quotation, ctx.tenantUser.tenant.currency),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
