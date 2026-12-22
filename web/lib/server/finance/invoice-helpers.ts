import { Prisma } from "@prisma/client";
import { formatCurrency, toNumber } from "@/lib/server/crm/formatters";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export function checkIsInvoiceOverdue(
  dueDate: Date | string | null,
  balanceAmount: number,
  status: string
): boolean {
  if (!dueDate || balanceAmount <= 0) return false;
  const normalized = String(status || "").toUpperCase();
  if (
    normalized === "PAID" ||
    normalized === "CANCELLED" ||
    normalized === "VOID" ||
    normalized === "REFUNDED" ||
    normalized === "DRAFT"
  ) {
    return false;
  }
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  return new Date(dueDate) < todayUtc;
}

export interface InvoiceTenantRelationInput {
  customerId?: string | null;
  companyId?: string | null;
  dealId?: string | null;
  projectId?: string | null;
  quotationId?: string | null;
  productIds?: Array<string | null | undefined>;
}

export async function assertRelatedRecordsBelongToTenant(
  tx: Prisma.TransactionClient,
  tenantId: string,
  relations: InvoiceTenantRelationInput
): Promise<void> {
  const productIds = Array.from(
    new Set((relations.productIds || []).filter((id): id is string => Boolean(id)))
  );

  const [customer, company, deal, project, quotation, products] = await Promise.all([
    relations.customerId
      ? tx.customer.findFirst({
          where: { id: relations.customerId, tenantId },
          select: { id: true },
        })
      : null,
    relations.companyId
      ? tx.company.findFirst({
          where: { id: relations.companyId, tenantId },
          select: { id: true },
        })
      : null,
    relations.dealId
      ? tx.deal.findFirst({
          where: { id: relations.dealId, tenantId },
          select: { id: true },
        })
      : null,
    relations.projectId
      ? tx.project.findFirst({
          where: { id: relations.projectId, tenantId, deletedAt: null },
          select: { id: true },
        })
      : null,
    relations.quotationId
      ? tx.quotation.findFirst({
          where: { id: relations.quotationId, tenantId },
          select: { id: true },
        })
      : null,
    productIds.length
      ? tx.product.findMany({
          where: { id: { in: productIds }, tenantId },
          select: { id: true },
        })
      : [],
  ]);

  const invalidRelation =
    (relations.customerId && !customer) ||
    (relations.companyId && !company) ||
    (relations.dealId && !deal) ||
    (relations.projectId && !project) ||
    (relations.quotationId && !quotation) ||
    products.length !== productIds.length;

  if (invalidRelation) {
    throw new ApiError(
      404,
      "Related record not found in organization or access denied."
    );
  }
}

export async function allocateInvoiceNumber(
  tenantId: string,
  tx: Prisma.TransactionClient,
  prefixOverride?: string
): Promise<string> {
  let prefix = prefixOverride?.trim();
  if (!prefix) {
    const settings = await tx.tenantInvoiceSettings.findUnique({
      where: { tenantId },
      select: { invoicePrefix: true },
    });
    prefix = settings?.invoicePrefix?.trim() || "INV";
  }

  const year = new Date().getFullYear();

  const result = await tx.$queryRaw<Array<{ current: number }>>`
    INSERT INTO "InvoiceCounter" ("id", "tenantId", "current")
    VALUES (gen_random_uuid()::text, ${tenantId}, 1)
    ON CONFLICT ("tenantId")
    DO UPDATE SET "current" = "InvoiceCounter"."current" + 1
    RETURNING "current"
  `;

  const seq = result[0]?.current || 1;
  return `${prefix}-${year}-${String(seq).padStart(6, "0")}`;
}

export const INVOICE_LIST_SELECT = {
  id: true,
  tenantId: true,
  customerId: true,
  companyId: true,
  dealId: true,
  projectId: true,
  quotationId: true,
  invoiceNumber: true,
  invoiceDate: true,
  dueDate: true,
  currency: true,
  paymentTerms: true,
  status: true,
  subtotal: true,
  discountAmount: true,
  taxableAmount: true,
  cgstAmount: true,
  sgstAmount: true,
  igstAmount: true,
  roundOff: true,
  totalAmount: true,
  amount: true,
  paidAmount: true,
  balanceAmount: true,
  notes: true,
  createdAt: true,
  updatedAt: true,
  customer: { select: { id: true, name: true, email: true, company: true } },
  company: { select: { id: true, name: true } },
  deal: { select: { id: true, name: true } },
  quotation: { select: { id: true, quoteNumber: true } },
  _count: { select: { payments: true } },
} satisfies Prisma.InvoiceSelect;

export async function getInvoiceByIdForTenant(tenantId: string, id: string) {
  const invoice = await prisma.invoice.findFirst({
    where: { id, tenantId },
    include: {
      items: { orderBy: { sortOrder: "asc" } },
      customer: true,
      company: true,
      deal: true,
      quotation: true,
      payments: { orderBy: { paymentDate: "desc" } },
      timelineEvents: { orderBy: { createdAt: "desc" }, take: 20 },
    },
  });

  if (!invoice) return null;

  const currency = invoice.currency || "INR";
  const tot = toNumber(invoice.totalAmount) || toNumber(invoice.amount);
  const pd = toNumber(invoice.paidAmount);
  const normalizedStatus = String(invoice.status || "").toUpperCase();
  const bal =
    normalizedStatus === "PAID" ||
    normalizedStatus === "CANCELLED" ||
    normalizedStatus === "VOID" ||
    normalizedStatus === "REFUNDED"
      ? 0
      : invoice.balanceAmount !== null && invoice.balanceAmount !== undefined
        ? Math.max(0, toNumber(invoice.balanceAmount))
        : Math.max(0, tot - pd);
  const isOverdue = checkIsInvoiceOverdue(invoice.dueDate, bal, invoice.status);

  return {
    ...invoice,
    status:
      isOverdue &&
      normalizedStatus !== "CANCELLED" &&
      normalizedStatus !== "VOID" &&
      normalizedStatus !== "DRAFT"
        ? "OVERDUE"
        : invoice.status,
    amount: tot,
    subtotal: toNumber(invoice.subtotal),
    discountValue: toNumber(invoice.discountValue),
    discountAmount: toNumber(invoice.discountAmount),
    taxableAmount: toNumber(invoice.taxableAmount),
    cgstAmount: toNumber(invoice.cgstAmount),
    sgstAmount: toNumber(invoice.sgstAmount),
    igstAmount: toNumber(invoice.igstAmount),
    otherTaxAmount: toNumber(invoice.otherTaxAmount),
    roundOff: toNumber(invoice.roundOff),
    totalAmount: tot,
    totalAmountFormatted: formatCurrency(tot, currency),
    paidAmount: pd,
    paidAmountFormatted: formatCurrency(pd, currency),
    balanceAmount: bal,
    balanceAmountFormatted: formatCurrency(bal, currency),
    items: invoice.items.map((it) => ({
      ...it,
      quantity: toNumber(it.quantity),
      unitPrice: toNumber(it.unitPrice),
      discountValue: toNumber(it.discountValue),
      discountAmount: toNumber(it.discountAmount),
      taxRate: toNumber(it.taxRate),
      taxAmount: toNumber(it.taxAmount),
      lineTotal: toNumber(it.lineTotal),
    })),
    payments: invoice.payments.map((p) => ({
      ...p,
      amount: toNumber(p.amount),
      amountFormatted: formatCurrency(
        toNumber(p.amount),
        p.currency || currency
      ),
    })),
  };
}
