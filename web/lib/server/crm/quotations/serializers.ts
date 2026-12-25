import crypto from "node:crypto";
import { Prisma, QuotationStatus } from "@prisma/client";
import { z } from "zod";
import type { AuthContext } from "@/lib/server/auth-context";
import { getEffectiveModuleScope, hasPermission } from "@/lib/server/auth/permissions";
import { formatCurrency, formatDate, toNumber } from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { getRolePermissions } from "@/shared/lib/auth/rbac/permissions";
import type {
  QuotationCommonScope,
  QuotationProjectItem,
  QuotationStructuredPayload,
} from "@/shared/types/quotation";
import {
  filterActiveScopeSections,
  isStructuredQuotationPayload,
  normalizeQuotationStructure,
  quotationCommonScopeSchema,
  quotationFields,
  quotationProjectSchema,
  quotationProjectTotals,
} from "@/shared/validations/quotation";

export const writeSchema = quotationFields.partial().extend({
  leadId: z.string().nullish(),
  customerId: z.string().nullish(),
  dealId: z.string().nullish(),
  assignedToId: z.string().min(1).optional(),
  quoteNumber: z.string().trim().min(1).max(80).optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  status: z.enum(QuotationStatus).optional(),
  validTill: z.union([z.iso.date(), z.iso.datetime({ offset: true }), z.literal("")]).nullish(),
  customerPhone: z
    .string()
    .trim()
    .max(30, "Enter a valid phone number.")
    .refine(
      (value) => value === "" || /^[+\d\s\-()]{7,30}$/.test(value),
      "Enter a valid phone number."
    )
    .nullish(),
  industry: z.string().trim().max(150, "Industry must be 150 characters or fewer.").nullish(),
  items: z.array(quotationFields.shape.items.element).max(100).optional(),
  projects: z.array(quotationProjectSchema).min(1, "Add at least one project.").max(25).optional(),
  commonScope: quotationCommonScopeSchema.optional(),
  notes: z.string().max(12000).optional(),
  createRevision: z.boolean().optional(),
  startNegotiation: z.boolean().optional(),
});

export async function readQuotationInput(request: Request) {
  const result = writeSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) {
    const issue = result.error.issues[0];
    throw new ApiError(400, `${issue.path.join(".")}: ${issue.message}`);
  }
  return result.data;
}

function moduleAccess(ctx: AuthContext, feature: "quotations" | "deals", action: string) {
  const explicit = ctx.role.permissions.filter(({ module }) =>
    module.toLowerCase() === feature || module.toLowerCase().startsWith(`${feature}.`)
  );
  const defaults = getRolePermissions(ctx.role.name.trim().toUpperCase());
  const ruleFor = (name: string) =>
    explicit.find(({ module }) => module.toLowerCase() === `${feature}.${name}`);
  const allowed = (name: string) => {
    if (ctx.user.isSuperAdmin || ctx.tenantUser.isOrgOwner) return true;
    const rule = ruleFor(name);
    return rule
      ? rule.hasAccess
      : hasPermission(ctx, feature, name) ||
        (explicit.length === 0 && defaults.includes(`${feature}.${name}`));
  };
  const full = allowed(action);
  const assigned = (action === "read" || action === "update") && allowed(`${action}_assigned`);
  if (!full && !assigned) throw new ApiError(403, "You do not have permission for this action.");
  const scope = ruleFor(action)?.scope ?? getEffectiveModuleScope(ctx, feature);
  const own = !full || scope === "OWN";
  return { own };
}

export function quotationScope(
  ctx: AuthContext,
  action: "read" | "create" | "update" | "delete" | "approve"
) {
  const { own } = moduleAccess(ctx, "quotations", action);
  return {
    tenantId: ctx.tenantId,
    deletedAt: null,
    ...(own ? { assignedToId: ctx.user.id } : {}),
  };
}

export function quotationDealScope(ctx: AuthContext) {
  const { own } = moduleAccess(ctx, "deals", "read");
  return { tenantId: ctx.tenantId, deletedAt: null, ...(own ? { ownerId: ctx.user.id } : {}) };
}

export const quotationInclude = {
  lead: { select: { name: true, company: true, email: true, phone: true, tenantId: true } },
  deal: { select: { name: true, stage: true, value: true, tenantId: true } },
} satisfies Prisma.QuotationInclude;

export function serializeQuotation(
  q: Prisma.QuotationGetPayload<{ include: typeof quotationInclude }>,
  currency: string,
  dealStageMap?: Map<string, string>
) {
  const client = decryptField(q.client) || "";
  const lead = q.lead?.tenantId === q.tenantId ? q.lead : null;
  const status =
    (q.status === "DRAFT" || q.status === "SENT") && q.validTill && q.validTill < new Date()
      ? QuotationStatus.EXPIRED
      : q.status;
  const amountValue = toNumber(q.amount);
  const projectTitle = decryptField(q.projectTitle) || "";
  const projectDescription = decryptField(q.projectDescription) || "";
  const dealName = q.deal?.tenantId === q.tenantId ? q.deal.name : undefined;
  const dealStage = q.deal?.tenantId === q.tenantId ? q.deal.stage : undefined;

  const normalized = normalizeQuotationStructure({
    id: q.id,
    projectTitle,
    projectDescription,
    dealId: q.dealId,
    dealName,
    dealStage,
    amountValue,
    items: q.items,
  });

  const hydratedProjects: QuotationProjectItem[] = normalized.projects.map((p) => ({
    ...p,
    dealStage:
      (p.dealId && dealStageMap?.get(p.dealId)) ??
      (p.dealId && p.dealId === q.dealId ? dealStage : undefined) ??
      p.dealStage ??
      null,
  }));

  return {
    id: q.id,
    quoteId: q.quoteNumber,
    client,
    leadId: q.leadId,
    dealId: q.dealId,
    customerId: q.customerId,
    dealName,
    dealStage,
    projectTitle,
    projectDescription,
    customerPhone: decryptField(q.customerPhone) || "",
    industry: q.industry || "",
    quotationDate: (q.quotationDate || q.createdAt).toISOString().slice(0, 10),
    leadName: lead?.name ? decryptField(lead.name) || "" : client,
    leadDetails: lead
      ? {
          name: decryptField(lead.name) || "",
          company: decryptField(lead.company) || "",
          email: decryptField(lead.email) || "",
          phone: decryptField(lead.phone),
        }
      : undefined,
    amount: formatCurrency(amountValue, currency),
    amountValue,
    currency,
    status,
    validTill: q.validTill ? formatDate(q.validTill) : "",
    validTillValue: q.validTill?.toISOString() ?? null,
    items: q.items,
    projects: hydratedProjects,
    commonScope: normalized.commonScope,
    notes: decryptField(q.notes) || "",
    discount: toNumber(q.discount),
    tax: toNumber(q.tax),
  };
}

export async function loadDealStageMap(
  tenantId: string,
  items: Prisma.JsonValue | null | undefined
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (!isStructuredQuotationPayload(items)) return map;
  const dealIds = Array.from(
    new Set(
      items.projects
        .map((p) => p.dealId)
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    )
  );
  if (dealIds.length === 0) return map;
  const deals = await prisma.deal.findMany({
    where: { tenantId, deletedAt: null, id: { in: dealIds } },
    select: { id: true, stage: true },
  });
  for (const deal of deals) {
    map.set(deal.id, deal.stage);
  }
  return map;
}

export function buildStructuredPayload(
  projects: QuotationProjectItem[],
  commonScope: QuotationCommonScope | undefined,
  discount: number,
  tax: number
): { payload: QuotationStructuredPayload; subtotal: bigint; total: bigint } {
  const { subtotal, total, allocations } = quotationProjectTotals(projects, discount, tax);
  const enrichedProjects: QuotationProjectItem[] = projects.map((project, index) => {
    const alloc = allocations[index];
    return {
      id: project.id || crypto.randomUUID(),
      name: project.name.trim(),
      description: (project.description || "").trim(),
      amount: alloc.amount,
      services: project.services.map((s) => ({
        id: s.id || crypto.randomUUID(),
        name: s.name.trim(),
        description: (s.description || "").trim(),
      })),
      dealId: project.dealId ?? null,
      dealStage: project.dealStage ?? null,
      allocatedDiscount: alloc.allocatedDiscount,
      allocatedTax: alloc.allocatedTax,
      finalAmount: alloc.finalAmount,
    };
  });

  const cleanedSections = filterActiveScopeSections(commonScope);
  const cleanedScope: QuotationCommonScope = {
    enabled: Boolean(commonScope?.enabled) && cleanedSections.length > 0,
    sections: cleanedSections,
  };

  return {
    payload: {
      version: 2,
      projects: enrichedProjects,
      commonScope: cleanedScope,
    },
    subtotal,
    total,
  };
}
