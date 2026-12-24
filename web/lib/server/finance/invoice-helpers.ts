import { Prisma } from "@prisma/client";
import { formatCurrency, toNumber } from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { parseQuotationTheme } from "@/shared/lib/quotation-theme";
import {
  decryptVerificationToken,
  getPublicVerifyUrl,
} from "@/lib/server/security/document-security";
import { generateVerificationQrDataUrl } from "@/lib/server/security/qr-code";

const ZERO_DEC = new Prisma.Decimal(0);

function asMoneyDec(
  value: Prisma.Decimal | string | number | null | undefined
): Prisma.Decimal {
  if (value === null || value === undefined) return ZERO_DEC;
  try {
    return new Prisma.Decimal(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  } catch {
    return ZERO_DEC;
  }
}

export type DerivedInvoicePaymentStatus =
  | "UNPAID"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE";

export interface InvoicePaymentSummary {
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  lifecycleStatus: string;
  paymentStatus: DerivedInvoicePaymentStatus | null;
  displayStatus: string;
  isOverdue: boolean;
  activePaymentsCount: number;
}

/**
 * Computes authoritative invoice received/balance/payment status using precise
 * Decimal arithmetic and deduplicating direct invoice payments against
 * ProjectPaymentAllocation rows so payments are never double-counted.
 */
export function computeInvoicePaymentSummary(input: {
  status: string;
  totalAmount: Prisma.Decimal | string | number | null | undefined;
  amount?: Prisma.Decimal | string | number | null | undefined;
  dueDate?: Date | string | null;
  payments?: Array<{
    id?: string;
    amount: Prisma.Decimal | string | number;
    status: string;
    reversedAt?: Date | null;
  }>;
  paymentAllocations?: Array<{
    id?: string;
    paymentId: string;
    amount: Prisma.Decimal | string | number;
    payment?: {
      invoiceId?: string | null;
      status: string;
      reversedAt?: Date | null;
    } | null;
  }>;
  fallbackPaidAmount?: Prisma.Decimal | string | number | null;
}): InvoicePaymentSummary {
  const lifecycleStatus = String(input.status || "DRAFT").toUpperCase();
  const rawTotal = asMoneyDec(input.totalAmount);
  const totalDec = rawTotal.gt(ZERO_DEC) ? rawTotal : Prisma.Decimal.max(ZERO_DEC, asMoneyDec(input.amount));

  const seenPaymentIds = new Set<string>();
  let paidDec = ZERO_DEC;
  let activePaymentsCount = 0;
  const hasLedgerRows =
    (input.payments !== undefined && input.payments !== null) ||
    (input.paymentAllocations !== undefined && input.paymentAllocations !== null);

  if (hasLedgerRows) {
    for (const p of input.payments ?? []) {
      if (String(p.status || "").toUpperCase() === "SUCCESS" && !p.reversedAt) {
        const key = p.id || `direct:${activePaymentsCount}`;
        if (!seenPaymentIds.has(key)) {
          seenPaymentIds.add(key);
          paidDec = paidDec.plus(asMoneyDec(p.amount));
          activePaymentsCount += 1;
        }
      }
    }
    const seenAllocationIds = new Set<string>();
    const allocatedReceiptIds = new Set<string>();
    for (const alloc of input.paymentAllocations ?? []) {
      const pStatus = String(alloc.payment?.status || "").toUpperCase();
      if (pStatus !== "SUCCESS" || alloc.payment?.reversedAt) continue;
      if (alloc.payment?.invoiceId || seenPaymentIds.has(alloc.paymentId)) continue;
      if (alloc.id && seenAllocationIds.has(alloc.id)) continue;
      if (alloc.id) seenAllocationIds.add(alloc.id);
      paidDec = paidDec.plus(asMoneyDec(alloc.amount));
      allocatedReceiptIds.add(alloc.paymentId);
    }
    activePaymentsCount += allocatedReceiptIds.size;
  } else {
    paidDec = Prisma.Decimal.max(ZERO_DEC, asMoneyDec(input.fallbackPaidAmount));
  }

  paidDec = paidDec.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
  const isTerminalNonCollectible =
    lifecycleStatus === "CANCELLED" ||
    lifecycleStatus === "VOID" ||
    lifecycleStatus === "REFUNDED";
  const isDraft = lifecycleStatus === "DRAFT";

  const balanceDec = isTerminalNonCollectible
    ? ZERO_DEC
    : Prisma.Decimal.max(ZERO_DEC, totalDec.minus(paidDec)).toDecimalPlaces(
        2,
        Prisma.Decimal.ROUND_HALF_UP
      );

  const isOverdue = checkIsInvoiceOverdue(
    input.dueDate ?? null,
    balanceDec.toNumber(),
    lifecycleStatus
  );

  let paymentStatus: DerivedInvoicePaymentStatus | null = null;
  if (!isDraft && !isTerminalNonCollectible) {
    if (balanceDec.lte(ZERO_DEC) && totalDec.gt(ZERO_DEC)) {
      paymentStatus = "PAID";
    } else if (isOverdue) {
      paymentStatus = "OVERDUE";
    } else if (paidDec.gt(ZERO_DEC)) {
      paymentStatus = "PARTIALLY_PAID";
    } else {
      paymentStatus = "UNPAID";
    }
  }

  const displayStatus = isTerminalNonCollectible
    ? lifecycleStatus
    : isDraft
      ? "DRAFT"
      : paymentStatus === "PAID"
        ? "PAID"
        : paymentStatus === "OVERDUE"
          ? "OVERDUE"
          : paymentStatus === "PARTIALLY_PAID"
            ? "PARTIALLY_PAID"
            : lifecycleStatus;

  return {
    totalAmount: totalDec.toNumber(),
    paidAmount: paidDec.toNumber(),
    balanceAmount: balanceDec.toNumber(),
    lifecycleStatus,
    paymentStatus,
    displayStatus,
    isOverdue,
    activePaymentsCount,
  };
}

function decryptIfString(value: unknown): unknown {
  return typeof value === "string" ? decryptField(value) : value;
}

export function decryptInvoiceRelations<
  T extends {
    customer?: Record<string, unknown> | null;
    company?: Record<string, unknown> | null;
    quotation?: Record<string, unknown> | null;
    customerBillingAddress?: unknown;
  },
>(invoice: T): T {
  const result = { ...invoice } as Record<string, unknown>;

  if (invoice.customer && typeof invoice.customer === "object") {
    const cust = { ...invoice.customer };
    if ("name" in cust) cust.name = decryptIfString(cust.name) ?? "";
    if ("email" in cust) cust.email = decryptIfString(cust.email);
    if ("company" in cust) cust.company = decryptIfString(cust.company) ?? "";
    result.customer = cust;
  }

  if (invoice.company && typeof invoice.company === "object") {
    const comp = { ...invoice.company };
    if ("name" in comp) comp.name = decryptIfString(comp.name) ?? "";
    if ("email" in comp) comp.email = decryptIfString(comp.email);
    if ("phone" in comp) comp.phone = decryptIfString(comp.phone);
    if ("address" in comp) comp.address = decryptIfString(comp.address);
    if ("notes" in comp) comp.notes = decryptIfString(comp.notes);
    result.company = comp;
  }

  if (invoice.quotation && typeof invoice.quotation === "object") {
    const quot = { ...invoice.quotation };
    if ("client" in quot) quot.client = decryptIfString(quot.client) ?? "";
    if ("projectTitle" in quot)
      quot.projectTitle = decryptIfString(quot.projectTitle);
    if ("projectDescription" in quot)
      quot.projectDescription = decryptIfString(quot.projectDescription);
    result.quotation = quot;
  }

  if (
    invoice.customerBillingAddress &&
    typeof invoice.customerBillingAddress === "object" &&
    !Array.isArray(invoice.customerBillingAddress)
  ) {
    const addr = {
      ...(invoice.customerBillingAddress as Record<string, unknown>),
    };
    if ("name" in addr) addr.name = decryptIfString(addr.name);
    if ("email" in addr) addr.email = decryptIfString(addr.email);
    if ("company" in addr) addr.company = decryptIfString(addr.company);
    result.customerBillingAddress = addr;
  }

  return result as T;
}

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
  const [customer, company, deal, project, quotation] = await Promise.all([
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
  ]);

  const invalidRelation =
    (relations.customerId && !customer) ||
    (relations.companyId && !company) ||
    (relations.dealId && !deal) ||
    (relations.projectId && !project) ||
    (relations.quotationId && !quotation);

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
  project: { select: { id: true, name: true } },
  quotation: { select: { id: true, quoteNumber: true } },
  payments: {
    select: { id: true, amount: true, status: true, reversedAt: true },
  },
  paymentAllocations: {
    select: {
      id: true,
      paymentId: true,
      amount: true,
      payment: { select: { invoiceId: true, status: true, reversedAt: true } },
    },
  },
  _count: { select: { payments: true, paymentAllocations: true } },
} satisfies Prisma.InvoiceSelect;

export async function getInvoiceByIdForTenant(tenantId: string, id: string) {
  const [invoice, settings, tenant] = await Promise.all([
    prisma.invoice.findFirst({
      where: { id, tenantId },
      include: {
        items: { orderBy: { sortOrder: "asc" } },
        customer: true,
        company: true,
        deal: true,
        project: { select: { id: true, name: true, contractValue: true, currency: true } },
        quotation: true,
        payments: { orderBy: { paymentDate: "desc" } },
        paymentAllocations: {
          where: { tenantId },
          include: {
            payment: {
              select: {
                id: true,
                invoiceId: true,
                paymentNumber: true,
                amount: true,
                paymentMethod: true,
                paymentDate: true,
                status: true,
                reversedAt: true,
              },
            },
          },
        },
        timelineEvents: { orderBy: { createdAt: "desc" }, take: 20 },
      },
    }),
    prisma.tenantInvoiceSettings.findUnique({ where: { tenantId } }),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        logo: true,
        address: true,
        taxId: true,
        brandPrimaryColor: true,
        quotationTheme: true,
      },
    }),
  ]);

  if (!invoice) return null;

  const currency = invoice.currency || "INR";
  const summary = computeInvoicePaymentSummary({
    status: invoice.status,
    totalAmount: invoice.totalAmount,
    amount: invoice.amount,
    dueDate: invoice.dueDate,
    payments: invoice.payments,
    paymentAllocations: invoice.paymentAllocations,
  });

  const savedTheme = parseQuotationTheme(tenant?.quotationTheme);
  const orgSnapshot =
    invoice.orgBillingAddress &&
    typeof invoice.orgBillingAddress === "object" &&
    !Array.isArray(invoice.orgBillingAddress)
      ? (invoice.orgBillingAddress as Record<string, string | undefined>)
      : null;

  const companyName =
    orgSnapshot?.legalName || settings?.legalName || tenant?.name || "Simpluxe";
  const addressParts = orgSnapshot?.address
    ? [orgSnapshot.address]
    : [
        settings?.billingAddress || tenant?.address,
        settings?.city,
        settings?.state,
        settings?.postalCode,
      ].filter(Boolean);
  const gstin = orgSnapshot?.gstin || settings?.gstin || tenant?.taxId || null;

  const branding = {
    name: companyName,
    logo: savedTheme?.logo || tenant?.logo || null,
    address: addressParts.length > 0 ? addressParts.join(", ") : null,
    gstin,
    pan: orgSnapshot?.pan || settings?.pan || null,
    accent: savedTheme?.accentColor || tenant?.brandPrimaryColor || null,
    template: savedTheme?.template || "modern",
    showCompanyLogo: savedTheme?.showCompanyLogo ?? true,
    showCompanyAddress: savedTheme?.showCompanyAddress ?? true,
    showGSTIN: savedTheme?.showGSTIN ?? true,
  };

  const plainToken = decryptVerificationToken(invoice.verificationToken);
  const verificationQrUrl =
    plainToken && summary.lifecycleStatus !== "DRAFT"
      ? await generateVerificationQrDataUrl(getPublicVerifyUrl(plainToken))
      : null;

  return decryptInvoiceRelations({
    ...invoice,
    verificationToken: undefined,
    verificationTokenHash: undefined,
    status: summary.displayStatus,
    lifecycleStatus: summary.lifecycleStatus,
    paymentStatus: summary.paymentStatus,
    amount: summary.totalAmount,
    subtotal: toNumber(invoice.subtotal),
    discountValue: toNumber(invoice.discountValue),
    discountAmount: toNumber(invoice.discountAmount),
    taxableAmount: toNumber(invoice.taxableAmount),
    cgstAmount: toNumber(invoice.cgstAmount),
    sgstAmount: toNumber(invoice.sgstAmount),
    igstAmount: toNumber(invoice.igstAmount),
    otherTaxAmount: toNumber(invoice.otherTaxAmount),
    roundOff: toNumber(invoice.roundOff),
    totalAmount: summary.totalAmount,
    totalAmountFormatted: formatCurrency(summary.totalAmount, currency),
    paidAmount: summary.paidAmount,
    paidAmountFormatted: formatCurrency(summary.paidAmount, currency),
    balanceAmount: summary.balanceAmount,
    balanceAmountFormatted: formatCurrency(summary.balanceAmount, currency),
    allocationsCount: invoice.paymentAllocations.length,
    paymentsCount: summary.activePaymentsCount,
    branding,
    issuedAt: invoice.issuedAt ? invoice.issuedAt.toISOString() : null,
    verificationQrUrl,
    integrityHash: invoice.integrityHash ?? null,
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
  });
}
