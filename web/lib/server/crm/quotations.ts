import crypto from "node:crypto";
import { CustomerStatus, DealStage, Prisma, QuotationStatus } from "@prisma/client";
import { z } from "zod";
import type { AuthContext } from "@/lib/server/auth-context";
import { getEffectiveModuleScope, hasPermission } from "@/lib/server/auth/permissions";
import { formatCurrency, formatDate, toNumber } from "@/lib/server/crm/formatters";
import {
  isDealLockedForQuotationSync,
  selectActiveQuotation,
} from "@/lib/server/crm/lifecycle-rules";
import { decryptField, encryptField, encryptWithHash, hashField } from "@/lib/server/encryption";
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
  lineAmount,
  normalizeQuotationStructure,
  quotationCommonScopeSchema,
  quotationFields,
  quotationProjectSchema,
  quotationProjectTotals,
  quotationTotals,
  scaled,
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
  const ruleFor = (name: string) => explicit.find(({ module }) => module.toLowerCase() === `${feature}.${name}`);
  const allowed = (name: string) => {
    if (ctx.user.isSuperAdmin || ctx.tenantUser.isOrgOwner) return true;
    const rule = ruleFor(name);
    return rule ? rule.hasAccess : hasPermission(ctx, feature, name) ||
      (explicit.length === 0 && defaults.includes(`${feature}.${name}`));
  };
  const full = allowed(action);
  const assigned = (action === "read" || action === "update") && allowed(`${action}_assigned`);
  if (!full && !assigned) throw new ApiError(403, "You do not have permission for this action.");
  const scope = ruleFor(action)?.scope ?? getEffectiveModuleScope(ctx, feature);
  const own = !full || scope === "OWN";
  return { own };
}

export function quotationScope(ctx: AuthContext, action: "read" | "create" | "update" | "delete" | "approve") {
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
  const status = (q.status === "DRAFT" || q.status === "SENT") && q.validTill && q.validTill < new Date()
    ? QuotationStatus.EXPIRED : q.status;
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
    leadDetails: lead ? {
      name: decryptField(lead.name) || "",
      company: decryptField(lead.company) || "",
      email: decryptField(lead.email) || "",
      phone: decryptField(lead.phone),
    } : undefined,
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

export async function quotationWriteData(
  tx: Prisma.TransactionClient,
  ctx: AuthContext,
  body: z.infer<typeof writeSchema>,
  existing?: {
    items: Prisma.JsonValue;
    discount: Prisma.Decimal | null;
    tax: Prisma.Decimal | null;
    quotationDate: Date | null;
    validTill: Date | null;
    createdAt: Date;
    projectTitle?: string | null;
    projectDescription?: string | null;
  }
) {
  const scope = { tenantId: ctx.tenantId, deletedAt: null };
  const deal = body.dealId ? await tx.deal.findFirst({
    where: { ...quotationDealScope(ctx), id: body.dealId },
    select: { customerId: true, leadId: true },
  }) : null;
  if (body.dealId && !deal) throw new ApiError(404, "Deal not found.");
  const leadId = deal ? deal.leadId : body.leadId;
  const customerId = deal ? deal.customerId : body.customerId;
  if (leadId && !await tx.lead.count({ where: { ...scope, id: leadId } })) {
    throw new ApiError(404, "Lead not found.");
  }
  if (customerId && !await tx.customer.count({ where: { ...scope, id: customerId } })) {
    throw new ApiError(404, "Customer not found.");
  }
  if (body.assignedToId && (ctx.user.id !== body.assignedToId &&
      (!hasPermission(ctx, "quotations", "update") ||
       !await tx.tenantUser.count({ where: { tenantId: ctx.tenantId, userId: body.assignedToId } })))) {
    throw new ApiError(403, "Quotation cannot be assigned to that user.");
  }

  const validTill = body.validTill === undefined ? existing?.validTill : body.validTill
    ? new Date(body.validTill.length === 10 ? `${body.validTill}T23:59:59.999Z` : body.validTill)
    : null;
  const quotationDate = body.quotationDate ? new Date(body.quotationDate) : existing?.quotationDate;
  if ((body.validTill !== undefined || body.quotationDate) && validTill && quotationDate && validTill < quotationDate) {
    throw new ApiError(400, "Validity must end on or after the quotation date.");
  }

  const normalizedClient = body.client?.trim() || body.customerCompany?.trim() || undefined;
  const effectiveProjectTitle =
    body.projectTitle !== undefined
      ? (body.projectTitle.trim() || (body.projects?.length === 1 ? body.projects[0].name.trim() : ""))
      : undefined;

  const data = {
    ...(normalizedClient !== undefined ? { client: encryptField(normalizedClient)! } : {}),
    ...(effectiveProjectTitle !== undefined ? { projectTitle: encryptField(effectiveProjectTitle) } : {}),
    ...(body.projectDescription !== undefined ? { projectDescription: encryptField(body.projectDescription) } : {}),
    ...(body.customerPhone !== undefined
      ? { customerPhone: body.customerPhone?.trim() ? encryptField(body.customerPhone.trim()) : null }
      : {}),
    ...(body.industry !== undefined
      ? { industry: body.industry?.trim() || null }
      : {}),
    ...(body.quotationDate ? { quotationDate } : {}),
    ...(body.validTill !== undefined ? { validTill } : {}),
    ...(body.notes !== undefined ? { notes: encryptField(body.notes) } : {}),
    ...(body.dealId !== undefined ? { dealId: body.dealId || null } : {}),
    ...(leadId !== undefined ? { leadId: leadId || null } : {}),
    ...(customerId !== undefined ? { customerId: customerId || null } : {}),
    ...(body.assignedToId ? { assignedToId: body.assignedToId } : {}),
    ...(body.status ? { status: body.status } : {}),
  };

  // Structured v2 path (single-project and multi-project quotations)
  const useStructured =
    body.projects !== undefined ||
    body.commonScope !== undefined ||
    (body.items === undefined && isStructuredQuotationPayload(existing?.items));

  if (useStructured) {
    if (
      body.projects === undefined &&
      body.commonScope === undefined &&
      body.discount === undefined &&
      body.tax === undefined &&
      existing
    ) {
      return data;
    }

    const existingStructured = isStructuredQuotationPayload(existing?.items)
      ? existing.items
      : null;
    const projectsInput = body.projects ?? existingStructured?.projects ?? [];
    if (projectsInput.length === 0) {
      throw new ApiError(400, "Add at least one project.");
    }
    const commonScopeInput = body.commonScope ?? existingStructured?.commonScope;
    const discount = body.discount ?? toNumber(existing?.discount);
    const tax = body.tax ?? toNumber(existing?.tax);

    const { payload, subtotal, total } = buildStructuredPayload(
      projectsInput,
      commonScopeInput,
      discount,
      tax
    );

    if (
      total < BigInt(0) ||
      scaled(discount) > subtotal ||
      subtotal > BigInt(999999999999) ||
      total > BigInt(999999999999)
    ) {
      throw new ApiError(400, "Check the quotation discount and total.");
    }

    const computedTitle =
      effectiveProjectTitle !== undefined
        ? effectiveProjectTitle
        : payload.projects.length === 1
          ? payload.projects[0].name
          : decryptField(existing?.projectTitle ?? null) || payload.projects[0].name;

    return {
      ...data,
      projectTitle: encryptField(computedTitle),
      items: payload as unknown as Prisma.InputJsonValue,
      amount: Number(total) / 100,
      discount,
      tax,
    };
  }

  // Legacy flat items path (backward compatibility)
  if (body.items === undefined && body.discount === undefined && body.tax === undefined && existing) return data;
  const items = body.items ?? z.array(quotationFields.shape.items.element).parse(existing?.items ?? []);
  const discount = body.discount ?? toNumber(existing?.discount);
  const tax = body.tax ?? toNumber(existing?.tax);
  const { subtotal, total } = quotationTotals(items, discount, tax);
  if (items.length === 0 && body.projectTitle) throw new ApiError(400, "Add at least one service.");
  if (total < BigInt(0) || discount > Number(subtotal) / 100 || subtotal > BigInt(999999999999) || total > BigInt(999999999999)) {
    throw new ApiError(400, "Check the quotation discount and total.");
  }
  const legacyAmount = items.length === 0 && !body.projectTitle && !discount && !tax && body.amount !== undefined
    ? Number(body.amount) : undefined;
  if (legacyAmount !== undefined && !quotationFields.shape.discount.safeParse(legacyAmount).success) {
    throw new ApiError(400, "Invalid quotation amount.");
  }
  return {
    ...data,
    ...(body.items !== undefined ? { items: items.map((item) => ({ ...item, total: Number(lineAmount(item)) / 100 })) } : {}),
    amount: legacyAmount ?? Number(total) / 100,
    discount,
    tax,
  };
}

export async function generateQuoteNumber(tx: Prisma.TransactionClient, tenantId: string) {
  await tx.$queryRaw`SELECT id FROM "Tenant" WHERE id = ${tenantId} FOR UPDATE`;
  const [row] = await tx.$queryRaw<{ sequence: string }[]>`
    SELECT COALESCE(MAX(substring("quoteNumber" FROM 4)::numeric), 0)::text AS sequence
    FROM "Quotation" WHERE "tenantId" = ${tenantId} AND "quoteNumber" ~ '^QT-[0-9]+$'
  `;
  return `QT-${String(BigInt(row.sequence) + BigInt(1)).padStart(4, "0")}`;
}

/**
 * Resolves an existing Customer by ID or emailHash (never silently merges by name alone),
 * or creates a new tenant-scoped Customer for quotation-first workflows.
 */
export async function resolveOrCreateQuotationCustomer(
  tx: Prisma.TransactionClient,
  ctx: AuthContext,
  input: {
    customerId?: string | null;
    client: string;
    customerCompany?: string | null;
    customerEmail?: string | null;
    assignedToId?: string | null;
  }
): Promise<{ customerId: string; created: boolean }> {
  const scope = { tenantId: ctx.tenantId, deletedAt: null };

  if (input.customerId) {
    const existing = await tx.customer.findFirst({
      where: { ...scope, id: input.customerId },
      select: { id: true },
    });
    if (!existing) throw new ApiError(404, "Customer not found.");
    return { customerId: existing.id, created: false };
  }

  const normalizedEmail = input.customerEmail?.trim().toLowerCase() || "";
  if (normalizedEmail) {
    const emailHash = hashField(normalizedEmail);
    if (emailHash) {
      const matched = await tx.customer.findFirst({
        where: { ...scope, emailHash },
        select: { id: true },
      });
      if (matched) {
        return { customerId: matched.id, created: false };
      }
    }
  }

  const { encrypted: encryptedEmail, hash: emailHash } = encryptWithHash(
    normalizedEmail || null
  );
  const company = input.customerCompany?.trim() || input.client.trim();
  const name = input.client.trim() || company;

  const created = await tx.customer.create({
    data: {
      tenantId: ctx.tenantId,
      name: encryptField(name)!,
      company: encryptField(company)!,
      email: encryptedEmail,
      emailHash,
      status: CustomerStatus.ACTIVE,
      revenue: 0,
      assignedToId: input.assignedToId || ctx.user.id,
    },
    select: { id: true },
  });

  await tx.timelineEvent.create({
    data: {
      tenantId: ctx.tenantId,
      userId: ctx.user.id,
      customerId: created.id,
      action: "CUSTOMER_AUTO_CREATED",
      description: `Customer created automatically from quotation for ${name}.`,
    },
  });

  return { customerId: created.id, created: true };
}

/**
 * Synchronizes a Deal's commercial value and optional description/stage from its
 * active quotation. Never overwrites a WON/LOST deal and never allows stale
 * quotation revisions to overwrite the current Deal value.
 */
export async function syncDealFromQuotation(
  tx: Prisma.TransactionClient,
  tenantId: string,
  userId: string,
  dealId: string,
  quotation: {
    id: string;
    quoteNumber: string;
    amount: Prisma.Decimal | number | string;
    projectTitle?: string | null;
    projectDescription?: string | null;
    customerId?: string | null;
  },
  options?: {
    nextStage?: DealStage;
    forceActiveCheck?: boolean;
    reason?: string;
    overrideName?: string;
    overrideDescription?: string | null;
    quotationProjectId?: string;
  }
): Promise<{ synced: boolean; dealStage?: DealStage }> {
  const deal = await tx.deal.findFirst({
    where: { id: dealId, tenantId, deletedAt: null },
    select: {
      id: true,
      name: true,
      stage: true,
      value: true,
      customerId: true,
      description: true,
    },
  });
  if (!deal) return { synced: false };

  if (isDealLockedForQuotationSync(deal.stage)) {
    return { synced: false, dealStage: deal.stage };
  }

  if (options?.forceActiveCheck !== false) {
    const candidates = await tx.quotation.findMany({
      where: { dealId, tenantId, deletedAt: null },
      select: {
        id: true,
        quoteNumber: true,
        status: true,
        amount: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    const active = selectActiveQuotation(
      candidates.map((c) => ({ ...c, amount: c.amount.toString() }))
    );
    if (candidates.length > 0 && active && active.id !== quotation.id) {
      return { synced: false, dealStage: deal.stage };
    }
  }

  const nextValue = new Prisma.Decimal(quotation.amount).toDecimalPlaces(2);
  const updateData: Prisma.DealUncheckedUpdateInput = {
    value: nextValue,
  };

  if (options?.overrideName?.trim()) {
    updateData.name = options.overrideName.trim().slice(0, 200);
  }
  if (options?.nextStage && options.nextStage !== deal.stage && !isDealLockedForQuotationSync(options.nextStage)) {
    updateData.stage = options.nextStage;
  }
  if (!deal.customerId && quotation.customerId) {
    updateData.customerId = quotation.customerId;
  }
  const plainDesc = options?.overrideDescription !== undefined
    ? options.overrideDescription
    : (quotation.projectDescription ? decryptField(quotation.projectDescription) : null);
  if (plainDesc && plainDesc.trim()) {
    updateData.description = plainDesc.trim();
  }

  await tx.deal.update({
    where: { id: dealId, tenantId },
    data: updateData,
  });

  const stageChanged = updateData.stage !== undefined && updateData.stage !== deal.stage;
  await tx.timelineEvent.create({
    data: {
      tenantId,
      userId,
      dealId,
      customerId: deal.customerId ?? quotation.customerId ?? undefined,
      action: stageChanged ? "STAGE_CHANGED" : "DEAL_SYNCED_FROM_QUOTATION",
      description: stageChanged
        ? `Deal moved to ${String(updateData.stage)} and updated to ${nextValue.toFixed(2)} from quotation ${quotation.quoteNumber}.`
        : `Deal value synced to ${nextValue.toFixed(2)} from quotation ${quotation.quoteNumber}.`,
      metadata: {
        quotationId: quotation.id,
        quoteNumber: quotation.quoteNumber,
        quotationProjectId: options?.quotationProjectId ?? null,
        previousValue: toNumber(deal.value),
        newValue: toNumber(nextValue),
        previousStage: deal.stage,
        newStage: updateData.stage ?? deal.stage,
        reason: options?.reason ?? null,
      },
    },
  });

  return { synced: true, dealStage: (updateData.stage as DealStage) ?? deal.stage };
}
