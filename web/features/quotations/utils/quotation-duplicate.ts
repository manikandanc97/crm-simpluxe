import type { QuotationType } from "@/shared/types/quotation";

import type { QuotationInput } from "@/shared/lib/api/quotations.api";

/**
 * Pure canonical payload builder for quotation duplication/cloning.
 * Returns ONLY fields accepted by quotation creation and normalizes values:
 * - Always forces status to "DRAFT"
 * - Normalizes amount to string
 * - Formats validTill as ISO string if present
 * - Explicitly excludes internal/database/UI fields (id, quoteId, timestamps, tenantId, etc.)
 */
export function buildQuotationDuplicatePayload(
  quotation: QuotationType
): QuotationInput {
  const clonedProjects = Array.isArray(quotation.projects) && quotation.projects.length > 0
    ? quotation.projects.map((p) => ({
        ...p,
        id: crypto.randomUUID(),
        dealId: null,
        dealStage: null,
        services: (p.services || []).map((s) => ({ ...s, id: crypto.randomUUID() })),
      }))
    : undefined;

  return {
    client: quotation.client,
    leadId: quotation.leadId,
    customerId: quotation.customerId,
    customerPhone: quotation.customerPhone || null,
    industry: quotation.industry || null,
    projectTitle: quotation.projectTitle || undefined,
    projectDescription: quotation.projectDescription,
    amount: String(quotation.amountValue ?? 0),
    status: "DRAFT",
    validTill: quotation.validTillValue
      ? new Date(quotation.validTillValue).toISOString()
      : undefined,
    ...(clonedProjects
      ? { projects: clonedProjects, commonScope: quotation.commonScope }
      : { items: quotation.items || [] }),
    notes: quotation.notes || "",
    discount: quotation.discount || 0,
    tax: quotation.tax || 0,
  };
}
