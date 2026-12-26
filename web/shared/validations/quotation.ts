import { z } from "zod";
import type {
  QuotationCommonScope,
  QuotationItemType,
  QuotationProjectItem,
  QuotationStructuredPayload,
} from "@/shared/types/quotation";

const decimal = (max: number) =>
  z
    .number()
    .min(0)
    .max(max)
    .refine(
      (value) => Number.isFinite(value) && /^\d+(\.\d{1,2})?$/.test(String(value)),
      "Use up to two decimal places."
    );

const money = decimal(9_999_999_999.99);

export const quotationPhoneSchema = z
  .string()
  .trim()
  .max(30, "Enter a valid phone number.")
  .refine(
    (value) => value === "" || /^[+\d\s\-()]{7,30}$/.test(value),
    "Enter a valid phone number."
  )
  .optional();

export const quotationIndustrySchema = z
  .string()
  .trim()
  .max(150, "Industry must be 150 characters or fewer.")
  .optional();

export const quotationItemSchema = z.object({
  name: z.string().trim().min(1, "Enter a service name.").max(200),
  description: z.string().trim().max(12000).optional(),
  quantity: decimal(100000).refine((value) => value > 0, "Enter a positive quantity."),
  price: money,
  discount: money.optional(),
});

export const quotationServiceSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1, "Enter a service name.").max(200),
  description: z.string().trim().max(12000).optional(),
});

export const quotationProjectSchema = z.object({
  id: z.string().min(1).max(100),
  name: z.string().trim().min(1, "Enter a project name.").max(250),
  description: z.string().trim().max(12000).optional(),
  amount: money,
  services: z.array(quotationServiceSchema).min(1, "Add at least one service.").max(100),
  dealId: z.string().min(1).nullish(),
  dealStage: z.string().nullish(),
  allocatedDiscount: money.optional(),
  allocatedTax: money.optional(),
  finalAmount: money.optional(),
});

export const quotationScopeItemSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1, "Enter an item title.").max(200),
  description: z.string().trim().max(12000).optional(),
});

export const quotationScopeSectionSchema = z.object({
  id: z.string().min(1).max(100),
  title: z.string().trim().min(1, "Enter a section title.").max(200),
  items: z.array(quotationScopeItemSchema).min(1, "Add at least one item.").max(50),
});

export const quotationCommonScopeSchema = z.object({
  enabled: z.boolean(),
  sections: z.array(quotationScopeSectionSchema).max(30),
});

export const quotationStructuredFields = z.object({
  dealId: z.string().min(1).optional(),
  leadId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  customerEmail: z.union([z.email("Enter a valid email address."), z.literal("")]).optional(),
  customerPhone: quotationPhoneSchema,
  industry: quotationIndustrySchema,
  customerCompany: z.string().trim().min(1, "Enter the company or customer name.").max(250),
  client: z.string().trim().max(250).optional(),
  projectTitle: z.string().trim().max(500).optional(),
  projectDescription: z.string().trim().max(12000).optional(),
  quotationDate: z.iso.date(),
  validTill: z.union([z.iso.date(), z.literal("")]),
  projects: z.array(quotationProjectSchema).min(1, "Add at least one project.").max(25),
  commonScope: quotationCommonScopeSchema,
  discount: money,
  tax: money,
});

export const quotationFields = z.object({
  dealId: z.string().min(1).optional(),
  leadId: z.string().min(1).optional(),
  customerId: z.string().min(1).optional(),
  customerEmail: z.union([z.email("Enter a valid email address."), z.literal("")]).optional(),
  customerPhone: quotationPhoneSchema,
  industry: quotationIndustrySchema,
  customerCompany: z.string().trim().min(1, "Enter the company name.").max(250),
  client: z.string().trim().max(250).optional(),
  projectTitle: z.string().trim().min(1, "Select or enter at least one project title.").max(500),
  projectDescription: z.string().trim().max(12000),
  quotationDate: z.iso.date(),
  validTill: z.union([z.iso.date(), z.literal("")]),
  items: z.array(quotationItemSchema).min(1, "Add a service.").max(100),
  discount: money,
  tax: money,
});

export const scaled = (value: number): bigint => BigInt(Math.round((Number(value) || 0) * 100));

export const paiseToNumber = (paise: bigint): number => Number(paise) / 100;

export const lineAmount = (item: { quantity: number; price: number }) =>
  (scaled(item.quantity) * scaled(item.price) + BigInt(50)) / BigInt(100);

export function quotationTotals(
  items: { quantity: number; price: number }[],
  discount = 0,
  tax = 0
) {
  const subtotal = items.reduce((sum, item) => sum + lineAmount(item), BigInt(0));
  return { subtotal, total: subtotal - scaled(discount) + scaled(tax) };
}

/**
 * Deterministic largest-remainder allocation of a paise target across positive weights.
 * Guarantees the sum of returned allocations equals `targetPaise` exactly.
 */
export function allocatePaiseDeterministically(
  targetPaise: bigint,
  weights: bigint[]
): bigint[] {
  const n = weights.length;
  if (n === 0 || targetPaise === BigInt(0)) {
    return Array.from({ length: n }, () => BigInt(0));
  }
  const safeWeights = weights.map((w) => (w > BigInt(0) ? w : BigInt(0)));
  const totalWeight = safeWeights.reduce((sum, w) => sum + w, BigInt(0));
  if (totalWeight === BigInt(0)) {
    return Array.from({ length: n }, () => BigInt(0));
  }

  const shares = safeWeights.map((weight, index) => {
    const numerator = targetPaise * weight;
    return {
      index,
      floor: numerator / totalWeight,
      remainder: numerator % totalWeight,
    };
  });

  let remaining = targetPaise - shares.reduce((sum, s) => sum + s.floor, BigInt(0));
  const sortedByRemainder = [...shares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder > a.remainder ? 1 : -1;
    return a.index - b.index;
  });

  const result = shares.map((s) => s.floor);
  let cursor = 0;
  while (remaining > BigInt(0) && sortedByRemainder.length > 0) {
    result[sortedByRemainder[cursor % sortedByRemainder.length].index] += BigInt(1);
    remaining -= BigInt(1);
    cursor += 1;
  }
  return result;
}

export interface ProjectAllocationResult {
  id: string;
  basePaise: bigint;
  discountPaise: bigint;
  taxPaise: bigint;
  finalPaise: bigint;
  amount: number;
  allocatedDiscount: number;
  allocatedTax: number;
  finalAmount: number;
}

export function quotationProjectTotals(
  projects: Array<{ id: string; amount: number }>,
  discount = 0,
  tax = 0
): {
  subtotal: bigint;
  discount: bigint;
  tax: bigint;
  total: bigint;
  allocations: ProjectAllocationResult[];
} {
  const weights = projects.map((p) => scaled(p.amount));
  const subtotal = weights.reduce((sum, w) => sum + w, BigInt(0));
  const discountPaise = scaled(discount);
  const taxPaise = scaled(tax);
  const total = subtotal - discountPaise + taxPaise;

  const discountShares = allocatePaiseDeterministically(discountPaise, weights);
  const taxShares = allocatePaiseDeterministically(taxPaise, weights);

  const allocations: ProjectAllocationResult[] = projects.map((project, index) => {
    const basePaise = weights[index];
    const dPaise = discountShares[index];
    const tPaise = taxShares[index];
    const finalPaise = basePaise - dPaise + tPaise;
    return {
      id: project.id,
      basePaise,
      discountPaise: dPaise,
      taxPaise: tPaise,
      finalPaise,
      amount: paiseToNumber(basePaise),
      allocatedDiscount: paiseToNumber(dPaise),
      allocatedTax: paiseToNumber(tPaise),
      finalAmount: paiseToNumber(finalPaise),
    };
  });

  return { subtotal, discount: discountPaise, tax: taxPaise, total, allocations };
}

export const formatQuotationMoney = (paise: bigint, currency = "INR") =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(Number(paise) / 100);

export function isStructuredQuotationPayload(
  raw: unknown
): raw is QuotationStructuredPayload {
  return (
    Boolean(raw) &&
    typeof raw === "object" &&
    !Array.isArray(raw) &&
    (raw as { version?: unknown }).version === 2 &&
    Array.isArray((raw as { projects?: unknown }).projects)
  );
}

/**
 * Normalizes either a structured v2 quotation payload or a legacy flat items array
 * into a unified `{ projects, commonScope, isLegacy }` representation.
 */
export function normalizeQuotationStructure(input: {
  id?: string;
  projectTitle?: string | null;
  projectDescription?: string | null;
  dealId?: string | null;
  dealName?: string | null;
  dealStage?: string | null;
  amountValue?: number;
  items?: QuotationItemType[] | QuotationStructuredPayload | unknown | null;
  commonScope?: QuotationCommonScope | null;
  projects?: QuotationProjectItem[] | null;
}): {
  projects: QuotationProjectItem[];
  commonScope: QuotationCommonScope;
  isLegacy: boolean;
} {
  if (Array.isArray(input.projects) && input.projects.length > 0) {
    return {
      projects: input.projects,
      commonScope: input.commonScope ?? { enabled: false, sections: [] },
      isLegacy: false,
    };
  }

  if (isStructuredQuotationPayload(input.items)) {
    return {
      projects: input.items.projects,
      commonScope: input.items.commonScope ?? { enabled: false, sections: [] },
      isLegacy: false,
    };
  }

  const legacyItems = Array.isArray(input.items)
    ? (input.items as QuotationItemType[])
    : [];
  const computedSubtotalPaise = legacyItems.reduce((sum, item) => {
    const qty = Number(item.quantity) || 1;
    const price = Number(item.price ?? item.rate ?? item.unitPrice) || 0;
    return sum + lineAmount({ quantity: qty, price });
  }, BigInt(0));

  const fallbackAmount =
    computedSubtotalPaise > BigInt(0)
      ? paiseToNumber(computedSubtotalPaise)
      : Number(input.amountValue ?? 0);

  return {
    projects: [
      {
        id: input.id ? `legacy-${input.id}` : "legacy-project-1",
        name: input.projectTitle?.trim() || input.dealName?.trim() || "Project Scope",
        description: input.projectDescription?.trim() || "",
        amount: fallbackAmount,
        services: legacyItems.map((item, idx) => ({
          id: item.id || `legacy-service-${idx}`,
          name: item.name || "",
          description: item.description || "",
        })),
        dealId: input.dealId ?? null,
        dealStage: input.dealStage ?? null,
      },
    ],
    commonScope: { enabled: false, sections: [] },
    isLegacy: true,
  };
}

/**
 * Strips empty scope sections/items so disabled or empty scopes are omitted everywhere.
 */
export function filterActiveScopeSections(
  commonScope: QuotationCommonScope | null | undefined
): QuotationCommonScope["sections"] {
  if (!commonScope?.enabled || !Array.isArray(commonScope.sections)) return [];
  return commonScope.sections
    .map((section) => ({
      ...section,
      title: section.title.trim(),
      items: (section.items || [])
        .map((item) => ({
          ...item,
          title: item.title.trim(),
          description: (item.description || "").trim(),
        }))
        .filter((item) => item.title.length > 0 || item.description.length > 0),
    }))
    .filter((section) => section.title.length > 0 && section.items.length > 0);
}

export const quotationFormSchema = quotationStructuredFields.superRefine((data, ctx) => {
  if (data.validTill && data.validTill < data.quotationDate) {
    ctx.addIssue({
      code: "custom",
      path: ["validTill"],
      message: "Choose a date on or after the quotation date.",
    });
  }
  if (data.projects.length > 1 && !data.projectTitle?.trim()) {
    ctx.addIssue({
      code: "custom",
      path: ["projectTitle"],
      message: "Enter a quotation title for multi-project quotations.",
    });
  }
  const { subtotal, total } = quotationProjectTotals(data.projects, data.discount, data.tax);
  if (scaled(data.discount) > subtotal) {
    ctx.addIssue({
      code: "custom",
      path: ["discount"],
      message: "Discount cannot exceed the subtotal.",
    });
  }
  if (subtotal > BigInt(999999999999) || total > BigInt(999999999999)) {
    ctx.addIssue({
      code: "custom",
      path: ["projects"],
      message: "Quotation exceeds the maximum supported amount.",
    });
  }
});

/**
 * Legacy schema retained for existing flat-item quotation callers and regression tests.
 */
export const legacyQuotationFormSchema = quotationFields.superRefine((data, ctx) => {
  if (data.validTill && data.validTill < data.quotationDate) {
    ctx.addIssue({
      code: "custom",
      path: ["validTill"],
      message: "Choose a date on or after the quotation date.",
    });
  }
  const { subtotal, total } = quotationTotals(data.items, data.discount, data.tax);
  if (scaled(data.discount) > subtotal) {
    ctx.addIssue({
      code: "custom",
      path: ["discount"],
      message: "Discount cannot exceed the subtotal.",
    });
  }
  if (subtotal > BigInt(999999999999) || total > BigInt(999999999999)) {
    ctx.addIssue({
      code: "custom",
      path: ["items"],
      message: "Quotation exceeds the maximum supported amount.",
    });
  }
});
