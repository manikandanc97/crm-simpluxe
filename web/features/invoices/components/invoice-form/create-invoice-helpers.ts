import type { CustomerType } from "@/shared/types/customer";
import type { InvoiceType } from "@/shared/types/invoice";
import type { PipelineLeadType } from "@/shared/types/pipeline";
import type {
  QuotationProjectItem,
  QuotationStructuredPayload,
  QuotationType,
} from "@/shared/types/quotation";
import type { InvoiceTotals, LineItemState } from "./invoice-types";

export interface CompanyOption {
  id: string;
  name: string;
}

export interface InvoiceSettingsLike {
  invoicePrefix?: string | null;
  nextInvoiceNumber?: number | null;
  billingAddress?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  legalName?: string | null;
  gstin?: string | null;
  pan?: string | null;
  defaultNotes?: string | null;
  defaultTerms?: string | null;
  defaultTaxRate?: number | null;
}

export function resolveCompanyId(
  companies: CompanyOption[],
  preferredCompanyId?: string | null,
  companyName?: string | null
): string {
  if (preferredCompanyId && companies.some((c) => c.id === preferredCompanyId)) {
    return preferredCompanyId;
  }
  const normalized = companyName?.trim().toLowerCase();
  if (normalized) {
    const byName = companies.find((c) => c.name.trim().toLowerCase() === normalized);
    if (byName) return byName.id;
  }
  return "";
}

export function resolveDealId(
  deals: PipelineLeadType[],
  preferredDealId?: string | null,
  dealName?: string | null
): string {
  if (preferredDealId && deals.some((d) => d.id === preferredDealId)) {
    return preferredDealId;
  }
  const normalized = dealName?.trim().toLowerCase();
  if (normalized) {
    const byName = deals.find((d) => d.name.trim().toLowerCase() === normalized);
    if (byName) return byName.id;
  }
  return preferredDealId || "";
}

export function mapQuotationToInvoiceDraft(
  found: QuotationType,
  params: {
    customers: CustomerType[];
    companies: CompanyOption[];
    deals: PipelineLeadType[];
    defaultTax: number;
    explicitCustomerId?: string;
  }
): {
  quotationId: string;
  customerId: string;
  companyId: string;
  dealId: string;
  currency?: string;
  notes?: string;
  items?: LineItemState[];
} {
  const { customers, companies, deals, defaultTax, explicitCustomerId } = params;

  const leadEmail = (found.leadDetails?.email || found.customerEmail || "")
    .trim()
    .toLowerCase();
  const companyLabel = (
    found.customerCompany ||
    found.leadDetails?.company ||
    found.client ||
    ""
  )
    .trim()
    .toLowerCase();

  const matchedCustomer =
    (explicitCustomerId
      ? customers.find((c) => c.id === explicitCustomerId)
      : undefined) ||
    (found.customerId
      ? customers.find((c) => c.id === found.customerId)
      : undefined) ||
    (leadEmail
      ? customers.find((c) => (c.email || "").trim().toLowerCase() === leadEmail)
      : undefined) ||
    (companyLabel
      ? customers.find(
          (c) =>
            (c.company || "").trim().toLowerCase() === companyLabel ||
            (c.name || "").trim().toLowerCase() === companyLabel
        )
      : undefined);

  const structuredProjects: QuotationProjectItem[] =
    Array.isArray(found.projects) && found.projects.length > 0
      ? found.projects
      : !Array.isArray(found.items) &&
          found.items &&
          Array.isArray((found.items as QuotationStructuredPayload).projects)
        ? (found.items as QuotationStructuredPayload).projects
        : [];

  const firstProjectDealId = structuredProjects.find((p) => p.dealId)?.dealId;

  const quoteTaxRate =
    typeof found.tax === "number" && found.tax > 0 && found.tax <= 100
      ? found.tax
      : undefined;
  const fallbackTaxRate = quoteTaxRate ?? defaultTax;

  let items: LineItemState[] | undefined;
  if (Array.isArray(found.items) && found.items.length > 0) {
    items = found.items.map((it: Record<string, unknown>, idx: number) => {
      const itemTax = Number(it.taxRate);
      const resolvedTax =
        Number.isFinite(itemTax) && itemTax > 0 ? itemTax : fallbackTaxRate;
      const itemDisc = Number(it.discount ?? it.discountValue);
      return {
        id: `quote_item_${idx}`,
        name: String(it.name || it.item || "Quotation Item"),
        description: String(it.description || ""),
        quantity: Number(it.quantity || it.qty) || 1,
        unit: String(it.unit || "unit"),
        unitPrice: Number(it.rate || it.unitPrice || it.price) || 0,
        discountType: "PERCENTAGE" as const,
        discountValue:
          Number.isFinite(itemDisc) && itemDisc > 0 ? Math.min(100, itemDisc) : 0,
        taxRate: resolvedTax,
      };
    });
  } else if (structuredProjects.length > 0) {
    items = structuredProjects.map((proj, idx) => {
      const amount = Number(proj.amount) || 0;
      const allocDisc = Number(proj.allocatedDiscount) || 0;
      const discPct =
        amount > 0 && allocDisc > 0
          ? Math.min(100, Math.round((allocDisc / amount) * 10000) / 100)
          : 0;

      const serviceNames = Array.isArray(proj.services)
        ? proj.services
            .map((s) => s.name)
            .filter(Boolean)
            .join(", ")
        : "";

      return {
        id: `quote_proj_${idx}`,
        name: proj.name || "Quotation Item",
        description: proj.description?.trim() || serviceNames,
        quantity: 1,
        unit: "project",
        unitPrice: amount,
        discountType: "PERCENTAGE" as const,
        discountValue: discPct,
        taxRate: fallbackTaxRate,
      };
    });
  }

  return {
    quotationId: found.id,
    customerId: explicitCustomerId || matchedCustomer?.id || found.customerId || "",
    companyId: resolveCompanyId(
      companies,
      matchedCustomer?.companyId,
      found.customerCompany ||
        found.leadDetails?.company ||
        matchedCustomer?.company ||
        found.client
    ),
    dealId: resolveDealId(deals, found.dealId || firstProjectDealId, found.dealName),
    currency: found.currency || undefined,
    notes: found.notes?.trim() || undefined,
    items,
  };
}

export function findBestMatchingQuoteForCustomer(
  quotations: QuotationType[],
  customer: CustomerType
): QuotationType | undefined {
  const custEmail = (customer.email || "").trim().toLowerCase();
  const custCompany = (customer.company || "").trim().toLowerCase();
  const custName = (customer.name || "").trim().toLowerCase();

  const matchingQuotes = quotations.filter((q) => {
    if (q.customerId && q.customerId === customer.id) return true;
    const qEmail = (q.customerEmail || q.leadDetails?.email || "")
      .trim()
      .toLowerCase();
    if (custEmail && qEmail && qEmail === custEmail) return true;
    const qCompany = (
      q.customerCompany ||
      q.leadDetails?.company ||
      q.client ||
      ""
    )
      .trim()
      .toLowerCase();
    if (custCompany && qCompany && qCompany === custCompany) return true;
    if (custName && qCompany && qCompany === custName) return true;
    return false;
  });

  if (matchingQuotes.length === 0) return undefined;

  const statusRank = (status: string) => {
    switch (status.toUpperCase()) {
      case "ACCEPTED":
        return 0;
      case "SENT":
        return 1;
      case "DRAFT":
        return 2;
      default:
        return 3;
    }
  };

  return [...matchingQuotes].sort(
    (a, b) => statusRank(a.status || "") - statusRank(b.status || "")
  )[0];
}

export function findMatchingDealForCustomer(
  deals: PipelineLeadType[],
  customer: CustomerType
): PipelineLeadType | undefined {
  const custCompany = (customer.company || "").trim().toLowerCase();
  const custName = (customer.name || "").trim().toLowerCase();
  return deals.find((d) => {
    const dCompany = (d.company || "").trim().toLowerCase();
    return (
      (custCompany && dCompany && dCompany === custCompany) ||
      (custName && dCompany && dCompany === custName)
    );
  });
}

export function calculateInvoiceDraftTotals(items: LineItemState[]): InvoiceTotals {
  const itemCalculations = items.map((it) => {
    const qty = Math.max(0, Number(it.quantity) || 0);
    const rate = Math.max(0, Number(it.unitPrice) || 0);
    const gross = qty * rate;
    let discAmt = 0;
    if (it.discountType === "PERCENTAGE") {
      discAmt =
        gross * (Math.min(100, Math.max(0, Number(it.discountValue) || 0)) / 100);
    } else {
      discAmt = Math.min(gross, Math.max(0, Number(it.discountValue) || 0));
    }
    const lineTaxable = Math.max(0, gross - discAmt);
    const taxRate = Math.max(0, Number(it.taxRate) || 0);
    const taxAmt = lineTaxable * (taxRate / 100);
    const lineTotal = lineTaxable + taxAmt;
    return { gross, discAmt, lineTaxable, taxAmt, lineTotal };
  });

  const totals = itemCalculations.reduce(
    (acc, curr) => ({
      subtotal: acc.subtotal + curr.gross,
      totalDiscount: acc.totalDiscount + curr.discAmt,
      taxable: acc.taxable + curr.lineTaxable,
      totalTax: acc.totalTax + curr.taxAmt,
    }),
    { subtotal: 0, totalDiscount: 0, taxable: 0, totalTax: 0 }
  );

  const cgst = totals.totalTax / 2;
  const sgst = totals.totalTax / 2;
  const rawTotal = totals.taxable + totals.totalTax;
  const roundedTotal = Math.round(rawTotal);
  const roundOff = Math.round((roundedTotal - rawTotal) * 100) / 100;

  return {
    subtotal: totals.subtotal,
    totalDiscount: totals.totalDiscount,
    taxable: totals.taxable,
    cgst,
    sgst,
    totalTax: totals.totalTax,
    roundOff,
    totalAmount: roundedTotal,
    itemCalculations,
  };
}

export interface InvoicePreviewBrandingInput {
  logo?: string | null;
  accent?: string | null;
  template?: string | null;
  showCompanyLogo?: boolean;
  showCompanyAddress?: boolean;
  showGSTIN?: boolean;
}

export function buildPreviewInvoice(params: {
  customers: CustomerType[];
  companies: CompanyOption[];
  deals: PipelineLeadType[];
  quotations: QuotationType[];
  customerId: string;
  companyId: string;
  dealId: string;
  quotationId: string;
  settings?: InvoiceSettingsLike | null;
  quotationBranding?: InvoicePreviewBrandingInput | null;
  workspace?: { name?: string | null; logo?: string | null } | null;
  invoiceDate: string;
  dueDate: string;
  currency: string;
  paymentTerms: string;
  calculatedTotals: InvoiceTotals;
  notes: string;
  termsAndConditions: string;
  items: LineItemState[];
}): InvoiceType {
  const {
    customers,
    companies,
    deals,
    quotations,
    customerId,
    companyId,
    dealId,
    quotationId,
    settings,
    quotationBranding,
    workspace,
    invoiceDate,
    dueDate,
    currency,
    paymentTerms,
    calculatedTotals,
    notes,
    termsAndConditions,
    items,
  } = params;

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;
  const selectedCompany = companies.find((c) => c.id === companyId) || null;
  const selectedDeal = deals.find((d) => d.id === dealId) || null;
  const selectedQuotation = quotations.find((q) => q.id === quotationId) || null;

  const prefix = settings?.invoicePrefix || "INV-";
  const previewNumber = settings?.nextInvoiceNumber
    ? `${prefix}${String(settings.nextInvoiceNumber).padStart(4, "0")}`
    : `${prefix}DRAFT`;

  const companyAddress = [
    settings?.billingAddress,
    settings?.city,
    settings?.state,
    settings?.postalCode,
  ]
    .filter(Boolean)
    .join(", ");

  const nowIso = new Date().toISOString();

  return {
    id: "preview",
    invoiceNumber: previewNumber,
    invoiceDate: invoiceDate ? new Date(invoiceDate).toISOString() : nowIso,
    dueDate: dueDate ? new Date(dueDate).toISOString() : null,
    currency,
    paymentTerms,
    status: "DRAFT",
    subtotal: calculatedTotals.subtotal,
    discountAmount: calculatedTotals.totalDiscount,
    taxableAmount: calculatedTotals.taxable,
    cgstAmount: calculatedTotals.cgst,
    sgstAmount: calculatedTotals.sgst,
    roundOff: calculatedTotals.roundOff,
    totalAmount: calculatedTotals.totalAmount,
    paidAmount: 0,
    balanceAmount: calculatedTotals.totalAmount,
    notes: notes.trim() || null,
    termsAndConditions: termsAndConditions.trim() || null,
    createdAt: nowIso,
    updatedAt: nowIso,
    customer: selectedCustomer
      ? {
          id: selectedCustomer.id,
          name: selectedCustomer.name,
          company: selectedCustomer.company || null,
          email: selectedCustomer.email || null,
        }
      : null,
    company: selectedCompany
      ? { id: selectedCompany.id, name: selectedCompany.name }
      : null,
    deal: selectedDeal
      ? { id: selectedDeal.id, name: selectedDeal.name }
      : null,
    project: selectedQuotation?.dealName
      ? { id: selectedQuotation.id, name: selectedQuotation.dealName }
      : null,
    items: items
      .map((it, idx) => ({ it, calc: calculatedTotals.itemCalculations[idx], idx }))
      .filter(({ it }) => it.name.trim() || Number(it.unitPrice) > 0)
      .map(({ it, calc, idx }) => ({
        id: it.id,
        name: it.name.trim() || "Untitled Item",
        description: it.description?.trim() || null,
        quantity: Number(it.quantity) || 1,
        unit: it.unit || "unit",
        unitPrice: Number(it.unitPrice) || 0,
        discountType: it.discountType,
        discountValue: Number(it.discountValue) || 0,
        discountAmount: calc?.discAmt ?? 0,
        taxRate: Number(it.taxRate) || 0,
        taxAmount: calc?.taxAmt ?? 0,
        lineTotal: calc?.lineTotal ?? 0,
        sortOrder: idx,
      })),
    branding: {
      name: settings?.legalName || workspace?.name || "Simpluxe",
      logo: quotationBranding?.logo || workspace?.logo || null,
      address: companyAddress || null,
      gstin: settings?.gstin || null,
      pan: settings?.pan || null,
      accent: quotationBranding?.accent || null,
      template:
        quotationBranding?.template === "classic" || quotationBranding?.template === "compact"
          ? quotationBranding.template
          : "modern",
      showCompanyLogo: quotationBranding?.showCompanyLogo ?? true,
      showCompanyAddress: quotationBranding?.showCompanyAddress ?? true,
      showGSTIN: quotationBranding?.showGSTIN ?? true,
    },
  };
}
