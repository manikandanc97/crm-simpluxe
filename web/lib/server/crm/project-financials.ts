import { Prisma, ProjectTaxBasis } from "@prisma/client";

const Decimal = Prisma.Decimal;
type DecimalValue = Prisma.Decimal;

const ZERO = new Decimal(0);

const EXCLUDED_INVOICE_STATUSES = new Set(["CANCELLED", "VOID", "REFUNDED"]);
const DRAFT_INVOICE_STATUS = "DRAFT";

export type DerivedProjectPaymentStatus =
  | "UNSPECIFIED_TAX_BASIS"
  | "UNBILLED"
  | "PENDING"
  | "PARTIALLY_PAID"
  | "PAID";

export interface ProjectInvoiceFinancialInput {
  id: string;
  status: string;
  totalAmount: DecimalValue | string | number;
  amount: DecimalValue | string | number;
  taxableAmount: DecimalValue | string | number;
  cgstAmount: DecimalValue | string | number;
  sgstAmount: DecimalValue | string | number;
  igstAmount: DecimalValue | string | number;
  otherTaxAmount: DecimalValue | string | number;
  payments: Array<{
    id?: string;
    amount: DecimalValue | string | number;
    status: string;
    reversedAt?: Date | null;
  }>;
  paymentAllocations?: Array<{ id?: string; paymentId: string; amount: DecimalValue | string | number; invoiceId?: string | null; scheduleId?: string | null; payment: { amount?: DecimalValue | string | number; status: string; reversedAt?: Date | null; invoiceId?: string | null } }>;
}

export interface ProjectFinancialAggregationInput {
  contractValue: DecimalValue | string | number;
  taxBasis: ProjectTaxBasis;
  currency: string;
  invoices: ProjectInvoiceFinancialInput[];
  receipts?: Array<{ id: string; amount: DecimalValue | string | number; status: string; reversedAt?: Date | null }>;
  allocationRows?: Array<{ id?: string; paymentId: string; invoiceId?: string | null; scheduleId?: string | null; amount: DecimalValue | string | number; payment?: { amount?: DecimalValue | string | number; invoiceId?: string | null; status?: string; reversedAt?: Date | null } }>;
}

export interface ProjectFinancialSummary {
  currency: string;
  taxBasis: ProjectTaxBasis;
  contractValue: string;
  invoicedTaxableAmount: string;
  invoicedTaxAmount: string;
  invoicedTotalAmount: string;
  basisInvoicedAmount: string | null;
  draftInvoicedAmount: string;
  receivedAmount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  invoiceAllocatedAmount: string;
  invoiceUnallocatedAmount: string;
  scheduleAllocatedAmount: string;
  scheduleUnallocatedAmount: string;
  excludedPaymentsAmount: string;
  outstandingAmount: string;
  unbilledAmount: string | null;
  remainingContractAmount: string | null;
  paymentStatus: DerivedProjectPaymentStatus;
  taxBasisAmbiguous: boolean;
  isSettled: boolean;
  issuedInvoiceCount: number;
  draftInvoiceCount: number;
  outstandingInvoiceCount: number;
  warnings: string[];
}

function asMoney(value: DecimalValue | string | number | null | undefined): DecimalValue {
  if (value === null || value === undefined) return ZERO;
  try {
    return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } catch {
    return ZERO;
  }
}

export function computeProjectFinancials(
  input: ProjectFinancialAggregationInput
): ProjectFinancialSummary {
  const contractValue = Decimal.max(ZERO, asMoney(input.contractValue));
  const taxBasis = input.taxBasis;
  const warnings: string[] = [];

  let invoicedTaxableAmount = ZERO;
  let invoicedTaxAmount = ZERO;
  let invoicedTotalAmount = ZERO;
  let draftInvoicedAmount = ZERO;
  let receivedAmount = ZERO;
  let allocatedAmount = ZERO;
  let invoiceAllocatedAmount = ZERO;
  let scheduleAllocatedAmount = ZERO;
  let excludedPaymentsAmount = ZERO;
  let outstandingAmount = ZERO;
  let receivedTaxableEquivalent = ZERO;

  let issuedInvoiceCount = 0;
  let draftInvoiceCount = 0;
  let outstandingInvoiceCount = 0;
  let invoiceCreditedTotal = ZERO;

  for (const inv of input.invoices) {
    const status = String(inv.status || "").toUpperCase();
    const invoiceReceipts = new Map<string, DecimalValue>();
    inv.payments.forEach((payment, index) => {
      if (String(payment.status || "").toUpperCase() === "SUCCESS" && !payment.reversedAt) {
        invoiceReceipts.set(payment.id ?? `${inv.id}:${index}`, asMoney(payment.amount));
      }
    });
    let successfulPaymentSum = Array.from(invoiceReceipts.values()).reduce((sum, value) => sum.plus(value), ZERO);
    const seenAllocationIds = new Set<string>();
    for (const allocation of inv.paymentAllocations ?? []) {
      if (String(allocation.payment.status || "").toUpperCase() !== "SUCCESS" || allocation.payment.reversedAt) continue;
      if (allocation.payment.invoiceId || invoiceReceipts.has(allocation.paymentId)) continue;
      if (allocation.id && seenAllocationIds.has(allocation.id)) continue;
      if (allocation.id) seenAllocationIds.add(allocation.id);
      successfulPaymentSum = successfulPaymentSum.plus(asMoney(allocation.amount));
    }

    const rawTotal = asMoney(inv.totalAmount);
    const invoiceTotal = rawTotal.gt(ZERO) ? rawTotal : Decimal.max(ZERO, asMoney(inv.amount));

    if (status === DRAFT_INVOICE_STATUS) {
      draftInvoiceCount += 1;
      draftInvoicedAmount = draftInvoicedAmount.plus(invoiceTotal);
      if (successfulPaymentSum.gt(ZERO)) {
        excludedPaymentsAmount = excludedPaymentsAmount.plus(successfulPaymentSum);
        warnings.push(`Draft invoice ${inv.id} has recorded SUCCESS payments.`);
      }
      continue;
    }

    if (EXCLUDED_INVOICE_STATUSES.has(status)) {
      if (successfulPaymentSum.gt(ZERO)) {
        excludedPaymentsAmount = excludedPaymentsAmount.plus(successfulPaymentSum);
        warnings.push(
          `Excluded (${status}) invoice ${inv.id} still has recorded SUCCESS payments.`
        );
      }
      continue;
    }

    issuedInvoiceCount += 1;

    const invoiceTax = asMoney(inv.cgstAmount)
      .plus(asMoney(inv.sgstAmount))
      .plus(asMoney(inv.igstAmount))
      .plus(asMoney(inv.otherTaxAmount))
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    const storedTaxable = asMoney(inv.taxableAmount);
    const invoiceTaxable = storedTaxable.gt(ZERO)
      ? storedTaxable
      : Decimal.max(ZERO, invoiceTotal.minus(invoiceTax));

    const invoiceOutstanding = Decimal.max(ZERO, invoiceTotal.minus(successfulPaymentSum));
    if (invoiceOutstanding.gt(ZERO)) {
      outstandingInvoiceCount += 1;
    }

    invoicedTaxableAmount = invoicedTaxableAmount.plus(invoiceTaxable);
    invoicedTaxAmount = invoicedTaxAmount.plus(invoiceTax);
    invoicedTotalAmount = invoicedTotalAmount.plus(invoiceTotal);
    outstandingAmount = outstandingAmount.plus(invoiceOutstanding);
    invoiceCreditedTotal = invoiceCreditedTotal.plus(successfulPaymentSum);

    if (invoiceTotal.gt(ZERO) && successfulPaymentSum.gt(ZERO)) {
      const cappedPaid = Decimal.min(invoiceTotal, successfulPaymentSum);
      const proportionalTaxable = invoiceTaxable
        .times(cappedPaid)
        .dividedBy(invoiceTotal)
        .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
      receivedTaxableEquivalent = receivedTaxableEquivalent.plus(proportionalTaxable);
    }
  }

  // Receipts are the cash ledger source of truth. Dedupe by payment ID because
  // legacy invoice payments may also be surfaced by invoice joins.
  const receiptsById = new Map<string, DecimalValue>();
  for (const inv of input.invoices) {
    const invoiceStatus = String(inv.status || "").toUpperCase();
    if (invoiceStatus === DRAFT_INVOICE_STATUS || EXCLUDED_INVOICE_STATUSES.has(invoiceStatus)) continue;
    // Include historical invoice receipts whose projectId was not backfilled.
    inv.payments.forEach((p, i) => {
      if (String(p.status).toUpperCase() === "SUCCESS" && !p.reversedAt) receiptsById.set(p.id ?? `${inv.id}:${i}`, asMoney(p.amount));
    });
    for (const allocation of inv.paymentAllocations ?? []) {
      if (String(allocation.payment.status).toUpperCase() === "SUCCESS" && !allocation.payment.reversedAt) {
        receiptsById.set(allocation.paymentId, asMoney(allocation.payment.amount ?? allocation.amount));
      }
    }
  }
  for (const receipt of input.receipts ?? []) {
    if (String(receipt.status).toUpperCase() === "SUCCESS" && !receipt.reversedAt) {
      receiptsById.set(receipt.id, asMoney(receipt.amount));
    }
  }
  const directInvoiceReceipts = new Map<string, DecimalValue>();
  const activeInvoiceIds = new Set(input.invoices.filter((invoice) => !EXCLUDED_INVOICE_STATUSES.has(String(invoice.status).toUpperCase()) && String(invoice.status).toUpperCase() !== DRAFT_INVOICE_STATUS).map((invoice) => invoice.id));
  for (const inv of input.invoices) {
    if (EXCLUDED_INVOICE_STATUSES.has(String(inv.status).toUpperCase()) || String(inv.status).toUpperCase() === DRAFT_INVOICE_STATUS) continue;
    for (const payment of inv.payments) {
      const id = payment.id;
      if (id && String(payment.status).toUpperCase() === "SUCCESS" && !payment.reversedAt) directInvoiceReceipts.set(id, asMoney(payment.amount));
    }
  }
  const invoiceByPayment = new Map(directInvoiceReceipts);
  const invoiceAllocationRowsByPayment = new Map<string, DecimalValue>();
  const seenInvoiceAllocationRows = new Set<string>();
  const scheduleByPayment = new Map<string, DecimalValue>();
  const addInvoiceAllocation = (rowId: string, paymentId: string, amount: DecimalValue | string | number) => {
    if (seenInvoiceAllocationRows.has(rowId) || directInvoiceReceipts.has(paymentId)) return;
    seenInvoiceAllocationRows.add(rowId);
    invoiceAllocationRowsByPayment.set(paymentId, (invoiceAllocationRowsByPayment.get(paymentId) ?? ZERO).plus(asMoney(amount)));
  };
  for (const row of input.allocationRows ?? []) {
    if (row.payment && (String(row.payment.status ?? "SUCCESS").toUpperCase() !== "SUCCESS" || row.payment.reversedAt)) continue;
    const amount = asMoney(row.amount);
    if (row.invoiceId && activeInvoiceIds.has(row.invoiceId)) {
      addInvoiceAllocation(row.id ?? `${row.paymentId}:${row.invoiceId}:${amount.toFixed(2)}`, row.paymentId, amount);
    }
    if (row.scheduleId) scheduleByPayment.set(row.paymentId, (scheduleByPayment.get(row.paymentId) ?? ZERO).plus(amount));
  }
  for (const inv of input.invoices) {
    if (EXCLUDED_INVOICE_STATUSES.has(String(inv.status).toUpperCase()) || String(inv.status).toUpperCase() === DRAFT_INVOICE_STATUS) continue;
    for (const allocation of inv.paymentAllocations ?? []) {
      if (String(allocation.payment.status).toUpperCase() !== "SUCCESS" || allocation.payment.reversedAt) continue;
      addInvoiceAllocation(allocation.id ?? `${allocation.paymentId}:${inv.id}:${asMoney(allocation.amount).toFixed(2)}`, allocation.paymentId, allocation.amount);
    }
  }
  for (const [paymentId, amount] of invoiceAllocationRowsByPayment) invoiceByPayment.set(paymentId, amount);
  invoiceAllocatedAmount = Array.from(invoiceByPayment.values()).reduce((sum, value) => sum.plus(value), ZERO);
  scheduleAllocatedAmount = Array.from(scheduleByPayment.values()).reduce((sum, value) => sum.plus(value), ZERO);
  // Invoice and schedule plans are independent dimensions. For cash allocation,
  // count the larger per-receipt domain once; a dual-target row is not new cash.
  const allAllocatedPaymentIds = new Set([...invoiceByPayment.keys(), ...scheduleByPayment.keys()]);
  for (const paymentId of allAllocatedPaymentIds) {
    const allocatedInEitherDomain = Decimal.max(invoiceByPayment.get(paymentId) ?? ZERO, scheduleByPayment.get(paymentId) ?? ZERO);
    const receiptAmount = receiptsById.get(paymentId);
    allocatedAmount = allocatedAmount.plus(receiptAmount ? Decimal.min(receiptAmount, allocatedInEitherDomain) : allocatedInEitherDomain);
  }
  receivedAmount = Array.from(receiptsById.values()).reduce((sum, amount) => sum.plus(amount), ZERO);
  receivedTaxableEquivalent = receivedTaxableEquivalent.plus(Decimal.max(ZERO, receivedAmount.minus(invoiceCreditedTotal)));

  invoicedTaxableAmount = asMoney(invoicedTaxableAmount);
  invoicedTaxAmount = asMoney(invoicedTaxAmount);
  invoicedTotalAmount = asMoney(invoicedTotalAmount);
  draftInvoicedAmount = asMoney(draftInvoicedAmount);
  receivedAmount = asMoney(receivedAmount);
  allocatedAmount = asMoney(allocatedAmount);
  invoiceAllocatedAmount = asMoney(invoiceAllocatedAmount);
  scheduleAllocatedAmount = asMoney(scheduleAllocatedAmount);
  excludedPaymentsAmount = asMoney(excludedPaymentsAmount);
  outstandingAmount = asMoney(outstandingAmount);
  receivedTaxableEquivalent = asMoney(receivedTaxableEquivalent);

  const taxBasisAmbiguous = taxBasis === ProjectTaxBasis.UNSPECIFIED;
  let basisInvoicedAmount: DecimalValue | null = null;
  let unbilledAmount: DecimalValue | null = null;
  let remainingContractAmount: DecimalValue | null = null;
  let isSettled = false;
  let paymentStatus: DerivedProjectPaymentStatus;

  if (taxBasisAmbiguous) {
    warnings.push(
      "Project GST tax basis is UNSPECIFIED. Set EXCLUSIVE_OF_TAX or INCLUSIVE_OF_TAX before marking settled or closing."
    );
    isSettled = false;
    paymentStatus = "UNSPECIFIED_TAX_BASIS";
  } else if (taxBasis === ProjectTaxBasis.EXCLUSIVE_OF_TAX) {
    basisInvoicedAmount = invoicedTaxableAmount;
    unbilledAmount = Decimal.max(ZERO, contractValue.minus(invoicedTaxableAmount));
    const taxableRemaining = Decimal.max(ZERO, contractValue.minus(receivedTaxableEquivalent));
    remainingContractAmount =
      outstandingAmount.gt(ZERO) && taxableRemaining.eq(ZERO)
        ? outstandingAmount
        : taxableRemaining;

    isSettled =
      contractValue.gt(ZERO)
        ? unbilledAmount.eq(ZERO) &&
          outstandingAmount.eq(ZERO) &&
          receivedAmount.gte(invoicedTotalAmount) &&
          invoicedTaxableAmount.gte(contractValue)
        : issuedInvoiceCount > 0 && outstandingAmount.eq(ZERO);

    if (issuedInvoiceCount === 0 && contractValue.gt(ZERO)) {
      paymentStatus = "UNBILLED";
    } else if (isSettled) {
      paymentStatus = "PAID";
    } else if (receivedAmount.gt(ZERO)) {
      paymentStatus = "PARTIALLY_PAID";
    } else {
      paymentStatus = issuedInvoiceCount === 0 ? "UNBILLED" : "PENDING";
    }
  } else {
    // INCLUSIVE_OF_TAX
    basisInvoicedAmount = invoicedTotalAmount;
    unbilledAmount = Decimal.max(ZERO, contractValue.minus(invoicedTotalAmount));
    remainingContractAmount = Decimal.max(ZERO, contractValue.minus(receivedAmount));

    isSettled =
      contractValue.gt(ZERO)
        ? unbilledAmount.eq(ZERO) &&
          outstandingAmount.eq(ZERO) &&
          receivedAmount.gte(contractValue)
        : issuedInvoiceCount > 0 && outstandingAmount.eq(ZERO);

    if (issuedInvoiceCount === 0 && contractValue.gt(ZERO)) {
      paymentStatus = "UNBILLED";
    } else if (isSettled) {
      paymentStatus = "PAID";
    } else if (receivedAmount.gt(ZERO)) {
      paymentStatus = "PARTIALLY_PAID";
    } else {
      paymentStatus = issuedInvoiceCount === 0 ? "UNBILLED" : "PENDING";
    }
  }

  return {
    currency: input.currency,
    taxBasis,
    contractValue: contractValue.toFixed(2),
    invoicedTaxableAmount: invoicedTaxableAmount.toFixed(2),
    invoicedTaxAmount: invoicedTaxAmount.toFixed(2),
    invoicedTotalAmount: invoicedTotalAmount.toFixed(2),
    basisInvoicedAmount: basisInvoicedAmount ? basisInvoicedAmount.toFixed(2) : null,
    draftInvoicedAmount: draftInvoicedAmount.toFixed(2),
    receivedAmount: receivedAmount.toFixed(2),
    allocatedAmount: allocatedAmount.toFixed(2),
    unallocatedAmount: Decimal.max(ZERO, receivedAmount.minus(allocatedAmount)).toFixed(2),
    invoiceAllocatedAmount: invoiceAllocatedAmount.toFixed(2),
    invoiceUnallocatedAmount: Decimal.max(ZERO, receivedAmount.minus(invoiceAllocatedAmount)).toFixed(2),
    scheduleAllocatedAmount: scheduleAllocatedAmount.toFixed(2),
    scheduleUnallocatedAmount: Decimal.max(ZERO, receivedAmount.minus(scheduleAllocatedAmount)).toFixed(2),
    excludedPaymentsAmount: excludedPaymentsAmount.toFixed(2),
    outstandingAmount: outstandingAmount.toFixed(2),
    unbilledAmount: unbilledAmount ? unbilledAmount.toFixed(2) : null,
    remainingContractAmount: remainingContractAmount ? remainingContractAmount.toFixed(2) : null,
    paymentStatus,
    taxBasisAmbiguous,
    isSettled,
    issuedInvoiceCount,
    draftInvoiceCount,
    outstandingInvoiceCount,
    warnings,
  };
}

export async function getProjectFinancialSummaryForTenant(
  tx: Prisma.TransactionClient,
  tenantId: string,
  projectId: string
): Promise<ProjectFinancialSummary> {
  const project = await tx.project.findFirst({
    where: { id: projectId, tenantId, deletedAt: null },
    select: {
      id: true,
      contractValue: true,
      taxBasis: true,
      currency: true,
    },
  });

  if (!project) {
    throw new Error("Project not found for financial summary.");
  }

  const [invoices, receipts, allocationRows] = await Promise.all([tx.invoice.findMany({
    where: { tenantId, projectId },
    select: {
      id: true,
      status: true,
      totalAmount: true,
      amount: true,
      taxableAmount: true,
      cgstAmount: true,
      sgstAmount: true,
      igstAmount: true,
      otherTaxAmount: true,
      payments: {
        select: {
          id: true,
          amount: true,
          status: true,
          reversedAt: true,
        },
      },
      paymentAllocations: {
        where: { tenantId },
        select: { id: true, paymentId: true, invoiceId: true, scheduleId: true, amount: true, payment: { select: { id: true, amount: true, invoiceId: true, status: true, reversedAt: true } } },
      },
    },
  }), tx.payment.findMany({ where: { tenantId, projectId, status: "SUCCESS", reversedAt: null }, select: { id: true, amount: true, status: true, reversedAt: true } }), tx.projectPaymentAllocation.findMany({ where: { tenantId, payment: { projectId, status: "SUCCESS", reversedAt: null } }, select: { id: true, paymentId: true, invoiceId: true, scheduleId: true, amount: true, payment: { select: { amount: true, invoiceId: true, status: true, reversedAt: true } } } })]);

  return computeProjectFinancials({
    contractValue: project.contractValue,
    taxBasis: project.taxBasis,
    currency: project.currency,
    invoices,
    receipts,
    allocationRows,
  });
}
