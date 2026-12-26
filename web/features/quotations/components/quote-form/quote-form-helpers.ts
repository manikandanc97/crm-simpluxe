import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import type { FieldPath } from "react-hook-form";
import type { z } from "zod";
import type { QuotationType } from "@/shared/types/quotation";
import {
  normalizeQuotationStructure,
  quotationFormSchema,
} from "@/shared/validations/quotation";

export type QuoteValues = z.infer<typeof quotationFormSchema>;

export const QUOTE_CURRENCY = "INR";
export { LOCKED_STAGES } from "@/features/quotations/utils/quotation-status";

export const quotationSteps = [
  {
    headingId: "quotation-info",
    fields: [
      "leadId",
      "customerId",
      "customerCompany",
      "client",
      "customerEmail",
      "customerPhone",
      "industry",
      "quotationDate",
      "validTill",
      "dealId",
    ],
  },
  { headingId: "projects-heading", fields: ["projectTitle", "projectDescription", "projects"] },
  { headingId: "common-scope-heading", fields: ["commonScope"] },
] as const satisfies readonly { headingId: string; fields: readonly FieldPath<QuoteValues>[] }[];

export const lastStep = quotationSteps.length - 1;
export const resolveQuotation = zodResolver(quotationFormSchema);

export const createId = () =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

export const makeService = () => ({ id: createId(), name: "", description: "" });

export function hasServiceContent(
  service?: { name?: string | null; description?: string | null }
): boolean {
  if (!service) return false;
  return Boolean(service.name?.trim() || service.description?.trim());
}

export function hasProjectContent(
  project?: {
    name?: string | null;
    description?: string | null;
    amount?: number | string | null;
    services?: Array<{ name?: string | null; description?: string | null }>;
  }
): boolean {
  if (!project) return false;
  if (project.name?.trim() || project.description?.trim()) return true;
  if (Number(project.amount) > 0) return true;
  return Boolean(project.services?.some((service) => hasServiceContent(service)));
}

export const makeProject = () => ({
  id: createId(),
  name: "",
  description: "",
  amount: 0,
  services: [makeService()],
  dealId: null as string | null,
  dealStage: null as string | null,
});

export const makeScopeItem = () => ({ id: createId(), title: "", description: "" });

export const makeScopeSection = () => ({
  id: createId(),
  title: "",
  items: [makeScopeItem()],
});

export const makeDefaultScopeSection = () => ({
  id: createId(),
  title: "Delivery & handover",
  items: [
    {
      id: createId(),
      title: "Deliverables",
      description: "The services and deliverables listed in each project apply to that project.",
    },
    {
      id: createId(),
      title: "Handover",
      description: "Handover covers the final deliverables agreed for each project.",
    },
    {
      id: createId(),
      title: "Scope changes",
      description: "Requests beyond the agreed scope are reviewed and quoted separately.",
    },
  ],
});

export function buildDefaultQuoteValues(
  initialData?: QuotationType,
  dealId?: string,
  leadId?: string
): QuoteValues {
  if (initialData) {
    const normalized = normalizeQuotationStructure(initialData);
    const projects = normalized.projects.length
      ? normalized.projects.map((p) => ({
          id: p.id || createId(),
          name: p.name || "",
          description: p.description || "",
          amount: Number(p.amount) || 0,
          services: p.services.length
            ? p.services.map((s) => ({
                id: s.id || createId(),
                name: s.name || "",
                description: s.description || "",
              }))
            : [makeService()],
          dealId: p.dealId ?? null,
          dealStage: p.dealStage ?? null,
        }))
      : [makeProject()];

    return {
      dealId: initialData.dealId ?? dealId ?? undefined,
      leadId: initialData.leadId ?? leadId ?? undefined,
      customerId: initialData.customerId ?? undefined,
      customerEmail: initialData.customerEmail ?? "",
      customerPhone: initialData.customerPhone ?? "",
      industry: initialData.industry ?? "",
      customerCompany: initialData.customerCompany || initialData.client || "",
      client: initialData.client ?? "",
      projectTitle: initialData.projectTitle || (projects.length === 1 ? projects[0].name : ""),
      projectDescription: initialData.projectDescription ?? "",
      quotationDate: initialData.quotationDate ?? format(new Date(), "yyyy-MM-dd"),
      validTill: initialData.validTillValue?.slice(0, 10) ?? "",
      projects,
      commonScope: {
        enabled: Boolean(normalized.commonScope.enabled),
        sections: normalized.commonScope.sections.length
          ? normalized.commonScope.sections.map((section) => ({
              id: section.id || createId(),
              title: section.title || "",
              items: section.items.length
                ? section.items.map((item) => ({
                    id: item.id || createId(),
                    title: item.title || "",
                    description: item.description || "",
                  }))
                : [makeScopeItem()],
            }))
          : [],
      },
      discount: initialData.discount ?? 0,
      tax: initialData.tax ?? 0,
    };
  }

  return {
    dealId: dealId ?? undefined,
    leadId: leadId ?? undefined,
    customerId: undefined,
    customerEmail: "",
    customerPhone: "",
    industry: "",
    customerCompany: "",
    client: "",
    projectTitle: "",
    projectDescription: "",
    quotationDate: format(new Date(), "yyyy-MM-dd"),
    validTill: "",
    projects: [makeProject()],
    commonScope: { enabled: true, sections: [makeDefaultScopeSection()] },
    discount: 0,
    tax: 0,
  };
}
