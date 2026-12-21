import { Prisma } from "@prisma/client";

const Decimal = Prisma.Decimal;
type DecimalValue = Prisma.Decimal;

export interface CalculatedInvoiceItem {
  id?: string;
  productId?: string | null;
  name: string;
  description?: string | null;
  quantity: number;
  unit?: string | null;
  unitPrice: number;
  discountType?: "PERCENTAGE" | "FIXED" | null;
  discountValue?: number | null;
  discountAmount: number;
  taxRate: number;
  taxAmount: number;
  lineTotal: number;
  sortOrder?: number;
}

export interface InvoiceCalculationInput {
  items: Array<{
    id?: string;
    productId?: string | null;
    name: string;
    description?: string | null;
    quantity: number | string | DecimalValue;
    unit?: string | null;
    unitPrice: number | string | DecimalValue;
    discountType?: string | null;
    discountValue?: number | string | DecimalValue | null;
    taxRate?: number | string | DecimalValue | null;
    sortOrder?: number;
  }>;
  invoiceDiscountType?: "PERCENTAGE" | "FIXED" | null;
  invoiceDiscountValue?: number | string | DecimalValue | null;
  isInterState?: boolean;
  paidAmount?: number | string | DecimalValue | null;
}

export interface InvoiceCalculationResult {
  items: CalculatedInvoiceItem[];
  subtotal: number;
  discountType: "PERCENTAGE" | "FIXED" | null;
  discountValue: number;
  discountAmount: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  otherTaxAmount: number;
  roundOff: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
}

export function roundTo2(value: number): number {
  if (isNaN(value) || !isFinite(value)) return 0;
  return new Decimal(value.toString())
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toNumber();
}

function toDecimal(
  value: number | string | DecimalValue | null | undefined,
  fallback = 0
): DecimalValue {
  try {
    return new Decimal(value ?? fallback);
  } catch {
    return new Decimal(fallback);
  }
}

function roundMoney(value: DecimalValue): DecimalValue {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function toSafeNumber(val: unknown, fallback = 0): number {
  if (val === null || val === undefined) return fallback;
  if (typeof val === "number") return isNaN(val) ? fallback : val;
  if (typeof val === "string") {
    const parsed = parseFloat(val);
    return isNaN(parsed) ? fallback : parsed;
  }
  if (typeof val === "object" && val !== null && "toNumber" in val) {
    const decimalLike = val as { toNumber?: unknown };
    if (typeof decimalLike.toNumber === "function") {
      return (decimalLike.toNumber as () => number)();
    }
  }
  const num = Number(val);
  return isNaN(num) ? fallback : num;
}

export function calculateInvoiceTotals(
  input: InvoiceCalculationInput
): InvoiceCalculationResult {
  const calculatedItems: CalculatedInvoiceItem[] = [];
  let itemsGrossSubtotal = new Decimal(0);
  let itemsDiscountTotal = new Decimal(0);
  let itemsTaxableSubtotal = new Decimal(0);
  let totalCalculatedTax = new Decimal(0);

  const rawItems = input.items || [];

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    const qty = Decimal.max(0, toDecimal(item.quantity, 1));
    const rate = Decimal.max(0, toDecimal(item.unitPrice));
    const discType =
      item.discountType === "PERCENTAGE" || item.discountType === "FIXED"
        ? item.discountType
        : null;
    const discVal = Decimal.max(0, toDecimal(item.discountValue));
    const taxRate = Decimal.max(0, toDecimal(item.taxRate));

    const lineGross = roundMoney(qty.times(rate));
    let itemDiscAmt = new Decimal(0);
    if (discType === "PERCENTAGE") {
      itemDiscAmt = roundMoney(
        lineGross.times(Decimal.min(100, discVal)).dividedBy(100)
      );
    } else if (discType === "FIXED") {
      itemDiscAmt = roundMoney(Decimal.min(lineGross, discVal));
    }

    const lineTaxable = roundMoney(Decimal.max(0, lineGross.minus(itemDiscAmt)));
    const lineTax = roundMoney(lineTaxable.times(taxRate).dividedBy(100));
    const lineTotal = roundMoney(lineTaxable.plus(lineTax));

    itemsGrossSubtotal = itemsGrossSubtotal.plus(lineGross);
    itemsDiscountTotal = itemsDiscountTotal.plus(itemDiscAmt);
    itemsTaxableSubtotal = itemsTaxableSubtotal.plus(lineTaxable);
    totalCalculatedTax = totalCalculatedTax.plus(lineTax);

    calculatedItems.push({
      id: item.id,
      productId: item.productId || null,
      name: item.name || `Item ${i + 1}`,
      description: item.description || null,
      quantity: qty.toNumber(),
      unit: item.unit || "unit",
      unitPrice: rate.toNumber(),
      discountType: discType,
      discountValue: discVal.toNumber(),
      discountAmount: itemDiscAmt.toNumber(),
      taxRate: taxRate.toNumber(),
      taxAmount: lineTax.toNumber(),
      lineTotal: lineTotal.toNumber(),
      sortOrder: item.sortOrder ?? i,
    });
  }

  const invDiscType =
    input.invoiceDiscountType === "PERCENTAGE" ||
    input.invoiceDiscountType === "FIXED"
      ? input.invoiceDiscountType
      : null;
  const invDiscVal = Decimal.max(0, toDecimal(input.invoiceDiscountValue));
  let invDiscAmt = new Decimal(0);
  if (invDiscType === "PERCENTAGE") {
    invDiscAmt = roundMoney(
      itemsTaxableSubtotal.times(Decimal.min(100, invDiscVal)).dividedBy(100)
    );
  } else if (invDiscType === "FIXED") {
    invDiscAmt = roundMoney(Decimal.min(itemsTaxableSubtotal, invDiscVal));
  }

  const finalTaxableAmount = roundMoney(
    Decimal.max(0, itemsTaxableSubtotal.minus(invDiscAmt))
  );

  let cgst = new Decimal(0);
  let sgst = new Decimal(0);
  let igst = new Decimal(0);

  if (input.isInterState) {
    igst = roundMoney(totalCalculatedTax);
  } else {
    cgst = roundMoney(totalCalculatedTax.dividedBy(2));
    sgst = roundMoney(totalCalculatedTax.minus(cgst));
  }

  const otherTax = new Decimal(0);
  const rawGrandTotal = roundMoney(
    finalTaxableAmount.plus(cgst).plus(sgst).plus(igst).plus(otherTax)
  );
  const roundedGrandTotal = rawGrandTotal.toDecimalPlaces(
    0,
    Decimal.ROUND_HALF_UP
  );
  const roundOff = roundMoney(roundedGrandTotal.minus(rawGrandTotal));

  const paidAmount = roundMoney(Decimal.max(0, toDecimal(input.paidAmount)));
  const balanceAmount = roundMoney(
    Decimal.max(0, roundedGrandTotal.minus(paidAmount))
  );

  return {
    items: calculatedItems,
    subtotal: roundMoney(itemsGrossSubtotal).toNumber(),
    discountType: invDiscType,
    discountValue: invDiscVal.toNumber(),
    discountAmount: roundMoney(itemsDiscountTotal.plus(invDiscAmt)).toNumber(),
    taxableAmount: finalTaxableAmount.toNumber(),
    cgstAmount: cgst.toNumber(),
    sgstAmount: sgst.toNumber(),
    igstAmount: igst.toNumber(),
    otherTaxAmount: otherTax.toNumber(),
    roundOff: roundOff.toNumber(),
    totalAmount: roundedGrandTotal.toNumber(),
    paidAmount: paidAmount.toNumber(),
    balanceAmount: balanceAmount.toNumber(),
  };
}
