import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  assertCanAccessProjectRecord,
  assertPermission,
  INVOICE_ACTIONS,
  INVOICE_MODULE,
} from "@/lib/server/auth/permissions";
import { formatCurrency, toNumber } from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import { calculateInvoiceTotals } from "@/lib/server/finance/invoice-calculation";
import { allocateInvoiceNumber } from "@/lib/server/finance/invoice-helpers";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { isStructuredQuotationPayload } from "@/shared/validations/quotation";
import {
  computeSnapshotIntegrityHash,
  generateVerificationCredentials,
  type IssuedDocumentSnapshot,
} from "@/lib/server/security/document-security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ZERO = new Prisma.Decimal(0);

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    assertPermission(ctx, INVOICE_MODULE, INVOICE_ACTIONS.CREATE);
    const { id: projectId } = await context.params;

    const result = await prisma.$transaction(
      async (tx) => {
        const [locked] = await tx.$queryRaw<
          Array<{ id: string; ownerId: string | null }>
        >`
          SELECT "id", "ownerId"
          FROM "Project"
          WHERE "id" = ${projectId} AND "tenantId" = ${ctx.tenantId} AND "deletedAt" IS NULL
          FOR UPDATE
        `;
        if (!locked) {
          throw new ApiError(404, "Project not found.");
        }
        assertCanAccessProjectRecord(ctx, locked);

        // Return existing active invoice if one already exists (idempotent)
        const existingInvoice = await tx.invoice.findFirst({
          where: {
            tenantId: ctx.tenantId,
            projectId,
            status: { notIn: ["CANCELLED", "VOID", "REFUNDED"] },
          },
          orderBy: { createdAt: "desc" },
          select: { id: true, invoiceNumber: true },
        });
        if (existingInvoice) {
          return {
            invoiceId: existingInvoice.id,
            invoiceNumber: existingInvoice.invoiceNumber,
            created: false,
          };
        }

        const project = await tx.project.findFirst({
          where: { id: projectId, tenantId: ctx.tenantId, deletedAt: null },
          include: {
            customer: {
              select: { id: true, name: true, email: true, company: true },
            },
            company: {
              select: { id: true, name: true, address: true },
            },
          },
        });
        if (!project) {
          throw new ApiError(404, "Project not found.");
        }

        const [settings, tenant, latestQuotation, projectPayments] =
          await Promise.all([
            tx.tenantInvoiceSettings.findUnique({
              where: { tenantId: ctx.tenantId },
            }),
            tx.tenant.findUnique({
              where: { id: ctx.tenantId },
              select: { name: true, address: true, taxId: true, currency: true },
            }),
            project.dealId
              ? tx.quotation.findFirst({
                  where: {
                    tenantId: ctx.tenantId,
                    dealId: project.dealId,
                    deletedAt: null,
                  },
                  orderBy: { updatedAt: "desc" },
                  select: {
                    id: true,
                    items: true,
                    projectDescription: true,
                  },
                })
              : null,
            tx.payment.findMany({
              where: {
                tenantId: ctx.tenantId,
                projectId,
                invoiceId: null,
                status: "SUCCESS",
                reversedAt: null,
              },
              orderBy: [{ paymentDate: "asc" }, { createdAt: "asc" }],
              include: {
                allocations: {
                  where: { tenantId: ctx.tenantId, invoiceId: { not: null } },
                  select: { amount: true },
                },
              },
            }),
          ]);

        // Derive service description from project or linked quotation without duplicating pricing
        let serviceDescription = project.description?.trim() || null;
        if (latestQuotation?.items && isStructuredQuotationPayload(latestQuotation.items)) {
          const matchedProject =
            latestQuotation.items.projects.find((p) => p.dealId === project.dealId) ||
            latestQuotation.items.projects[0];
          if (matchedProject && matchedProject.services.length > 0) {
            serviceDescription = matchedProject.services
              .map((s) =>
                s.description?.trim() ? `${s.name}: ${s.description.trim()}` : s.name
              )
              .join("\n");
          }
        }

        const contractValue = toNumber(project.contractValue);
        const calc = calculateInvoiceTotals({
          items: [
            {
              name: project.name,
              description: serviceDescription,
              quantity: 1,
              unit: "project",
              unitPrice: contractValue,
              taxRate: 0,
              sortOrder: 0,
            },
          ],
          paidAmount: 0,
        });

        // Compute how much existing unallocated project payment can be applied to this invoice
        const invoiceTotalDec = new Prisma.Decimal(calc.totalAmount).toDecimalPlaces(
          2,
          Prisma.Decimal.ROUND_HALF_UP
        );
        let remainingToAllocate = invoiceTotalDec;
        const allocationsToCreate: Array<{ paymentId: string; amount: Prisma.Decimal }> = [];

        for (const p of projectPayments) {
          if (remainingToAllocate.lte(ZERO)) break;
          const alreadyAllocated = p.allocations.reduce(
            (sum, a) => sum.plus(a.amount),
            ZERO
          );
          const available = Prisma.Decimal.max(ZERO, p.amount.minus(alreadyAllocated));
          if (available.lte(ZERO)) continue;
          const allocAmt = Prisma.Decimal.min(available, remainingToAllocate).toDecimalPlaces(
            2,
            Prisma.Decimal.ROUND_HALF_UP
          );
          allocationsToCreate.push({ paymentId: p.id, amount: allocAmt });
          remainingToAllocate = remainingToAllocate.minus(allocAmt);
        }

        const paidDec = invoiceTotalDec.minus(remainingToAllocate).toDecimalPlaces(2);
        const balanceDec = Prisma.Decimal.max(ZERO, remainingToAllocate).toDecimalPlaces(2);
        const status =
          invoiceTotalDec.gt(ZERO) && balanceDec.lte(ZERO)
            ? "PAID"
            : paidDec.gt(ZERO)
              ? "PARTIALLY_PAID"
              : "SENT";

        const invoiceNumber = await allocateInvoiceNumber(
          ctx.tenantId,
          tx,
          settings?.invoicePrefix
        );

        const customerBillingSnapshot = project.customer
          ? {
              name: decryptField(project.customer.name),
              email: decryptField(project.customer.email),
              company: decryptField(project.customer.company),
              ...(project.company?.address
                ? { address: decryptField(project.company.address) }
                : {}),
            }
          : project.company
            ? {
                company: decryptField(project.company.name),
                ...(project.company.address
                  ? { address: decryptField(project.company.address) }
                  : {}),
              }
            : null;

        const orgBillingSnapshot = settings
          ? {
              legalName: settings.legalName || tenant?.name || null,
              gstin: settings.gstin || tenant?.taxId || null,
              pan: settings.pan || null,
              address:
                [
                  settings.billingAddress || tenant?.address,
                  settings.city,
                  settings.state,
                  settings.postalCode,
                ]
                  .filter(Boolean)
                  .join(", ") || null,
            }
          : {
              legalName: tenant?.name || null,
              gstin: tenant?.taxId || null,
              address: tenant?.address || null,
            };

        const currency = project.currency || tenant?.currency || "INR";
        const issuedAt = new Date();
        const creds = generateVerificationCredentials();
        const issuedSnapshot: IssuedDocumentSnapshot = {
          version: 1,
          documentType: "INVOICE",
          documentNumber: invoiceNumber,
          revisionNumber: 1,
          issuedAt: issuedAt.toISOString(),
          currency,
          customerName:
            customerBillingSnapshot?.company ||
            (customerBillingSnapshot && "name" in customerBillingSnapshot
              ? customerBillingSnapshot.name
              : null) ||
            null,
          projectName: project.name,
          services: calc.items.map((it) => ({
            name: it.name,
            description: it.description || null,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            amount: it.lineTotal,
          })),
          subtotal: calc.subtotal,
          discount: calc.discountAmount,
          tax: calc.cgstAmount + calc.sgstAmount + calc.igstAmount + calc.otherTaxAmount,
          totalAmount: calc.totalAmount,
        };
        const integrityHash = computeSnapshotIntegrityHash(issuedSnapshot);

        const created = await tx.invoice.create({
          data: {
            tenantId: ctx.tenantId,
            customerId: project.customerId,
            companyId: project.companyId,
            dealId: project.dealId,
            projectId: project.id,
            quotationId: latestQuotation?.id ?? null,
            invoiceNumber,
            invoiceDate: issuedAt,
            dueDate: null,
            currency,
            status,
            issuedAt,
            sentAt: issuedAt,
            paidAt: status === "PAID" ? issuedAt : null,
            verificationToken: creds.encryptedToken,
            verificationTokenHash: creds.tokenHash,
            issuedSnapshot: issuedSnapshot as unknown as Prisma.InputJsonValue,
            integrityHash,
            amount: calc.totalAmount,
            subtotal: calc.subtotal,
            discountAmount: 0,
            taxableAmount: calc.taxableAmount,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            otherTaxAmount: 0,
            roundOff: calc.roundOff,
            totalAmount: calc.totalAmount,
            paidAmount: paidDec.toNumber(),
            balanceAmount: balanceDec.toNumber(),
            customerBillingAddress:
              (customerBillingSnapshot as Prisma.InputJsonValue) ??
              Prisma.JsonNull,
            orgBillingAddress:
              (orgBillingSnapshot as Prisma.InputJsonValue) ?? Prisma.JsonNull,
            createdById: ctx.user.id,
            items: {
              create: calc.items.map((it, idx) => ({
                name: it.name,
                description: it.description || null,
                quantity: it.quantity,
                unit: it.unit || "project",
                unitPrice: it.unitPrice,
                discountAmount: 0,
                taxRate: 0,
                taxAmount: 0,
                lineTotal: it.lineTotal,
                sortOrder: idx,
              })),
            },
          },
          select: { id: true, invoiceNumber: true },
        });

        for (const alloc of allocationsToCreate) {
          await tx.projectPaymentAllocation.create({
            data: {
              tenantId: ctx.tenantId,
              paymentId: alloc.paymentId,
              invoiceId: created.id,
              amount: alloc.amount,
            },
          });
        }

        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            userId: ctx.user.id,
            action: "INVOICE_CREATED",
            description: `Invoice ${invoiceNumber} generated from project for ${formatCurrency(calc.totalAmount, currency)}.`,
            invoiceId: created.id,
            projectId: project.id,
            customerId: project.customerId,
            companyId: project.companyId,
            dealId: project.dealId,
            metadata: {
              invoiceNumber,
              totalAmount: calc.totalAmount,
              paidAmount: paidDec.toNumber(),
              balanceAmount: balanceDec.toNumber(),
              autoGeneratedFromProject: true,
              allocatedPaymentsCount: allocationsToCreate.length,
            },
          },
        });

        return {
          invoiceId: created.id,
          invoiceNumber: created.invoiceNumber,
          created: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );

    return NextResponse.json({ success: true, data: result });
  } catch (error) {
    return handleApiError(error);
  }
}
