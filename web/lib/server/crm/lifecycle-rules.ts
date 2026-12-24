import { DealStage, QuotationStatus } from "@prisma/client";
import type {
  QuotationCommonScope,
  QuotationProjectItem,
} from "@/shared/types/quotation";

export interface QuotationCandidate {
  id: string;
  quoteNumber: string;
  status: QuotationStatus;
  amount: number | string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface QuotationSnapshotItem {
  name: string;
  description?: string;
  quantity?: number;
  price?: number;
  rate?: number;
  unitPrice?: number;
  total?: number;
}

const INACTIVE_QUOTATION_STATUSES = new Set<QuotationStatus>([
  QuotationStatus.REJECTED,
  QuotationStatus.EXPIRED,
]);

/**
 * Returns true when a Deal stage is terminal (WON or LOST),
 * meaning quotations must NOT silently overwrite commercial terms or revert stage.
 */
export function isDealLockedForQuotationSync(stage: DealStage): boolean {
  return stage === DealStage.WON || stage === DealStage.LOST;
}

/**
 * Resolves the next Deal stage based on quotation lifecycle action.
 * Strictly preserves the four supported stages: PROPOSAL, NEGOTIATION, WON, LOST.
 * Never automatically marks a Deal as WON.
 */
export function resolveDealStageForQuotationAction(
  currentStage: DealStage,
  action: "CREATED" | "SENT" | "VIEWED" | "START_NEGOTIATION" | "REVISED" | "APPROVED" | "REJECTED" | "EXPIRED"
): DealStage {
  if (isDealLockedForQuotationSync(currentStage)) {
    return currentStage;
  }

  switch (action) {
    case "START_NEGOTIATION":
      return DealStage.NEGOTIATION;
    case "REVISED":
      return currentStage === DealStage.NEGOTIATION
        ? DealStage.NEGOTIATION
        : DealStage.PROPOSAL;
    case "SENT":
    case "VIEWED":
    case "CREATED":
    case "APPROVED":
    case "REJECTED":
    case "EXPIRED":
    default:
      // Never regress NEGOTIATION back to PROPOSAL, and never auto-WON.
      return currentStage === DealStage.NEGOTIATION
        ? DealStage.NEGOTIATION
        : DealStage.PROPOSAL;
  }
}

/**
 * Selects the authoritative active quotation for a Deal:
 * 1. Explicit quotationId if present in candidates and not rejected/expired
 * 2. Most recently updated APPROVED quotation
 * 3. Most recently updated active (non-REJECTED, non-EXPIRED) quotation
 */
export function selectActiveQuotation<T extends QuotationCandidate>(
  candidates: T[],
  explicitQuotationId?: string | null
): T | null {
  if (candidates.length === 0) return null;

  if (explicitQuotationId) {
    const explicit = candidates.find(
      (c) => c.id === explicitQuotationId && !INACTIVE_QUOTATION_STATUSES.has(c.status)
    );
    if (explicit) return explicit;
  }

  const byUpdatedDesc = (a: T, b: T) => {
    const timeDiff = new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    if (timeDiff !== 0) return timeDiff;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  };

  const approved = candidates
    .filter((c) => c.status === QuotationStatus.APPROVED)
    .sort(byUpdatedDesc);
  if (approved.length > 0) return approved[0];

  const active = candidates
    .filter((c) => !INACTIVE_QUOTATION_STATUSES.has(c.status))
    .sort(byUpdatedDesc);
  return active[0] ?? null;
}

/**
 * Returns true if editing a quotation with this status requires creating
 * a new revision rather than mutating the issued commercial record in place.
 */
export function shouldCreateQuotationRevision(status: QuotationStatus): boolean {
  return (
    status === QuotationStatus.SENT ||
    status === QuotationStatus.VIEWED ||
    status === QuotationStatus.APPROVED
  );
}

/**
 * Formats a concise, human-readable Project description combining the quotation
 * description, scope of work (services), and deliverables (item descriptions).
 */
export function formatProjectDescriptionFromQuotation(
  projectDescription: string | null | undefined,
  items: QuotationSnapshotItem[] | null | undefined,
  fallback?: string | null
): string | null {
  const sections: string[] = [];
  const trimmedDesc = projectDescription?.trim();
  if (trimmedDesc) sections.push(trimmedDesc);

  const validItems = Array.isArray(items)
    ? items.filter((item) => item && typeof item.name === "string" && item.name.trim().length > 0)
    : [];

  if (validItems.length > 0) {
    const scopeLines = validItems.map((item) => {
      const qty = item.quantity !== undefined && Number(item.quantity) > 0 ? ` (x${item.quantity})` : "";
      const detail = item.description?.trim() ? ` — ${item.description.trim()}` : "";
      return `• ${item.name.trim()}${qty}${detail}`;
    });
    sections.push(`Scope & Deliverables:\n${scopeLines.join("\n")}`);
  }

  if (sections.length > 0) return sections.join("\n\n");
  return fallback?.trim() || null;
}

/**
 * Formats a structured quotation project (plus optional Additional/Common Scope)
 * into a stable Project.description snapshot when a Deal is marked WON.
 */
export function formatProjectDescriptionFromStructuredQuotation(
  project: QuotationProjectItem,
  commonScope?: QuotationCommonScope | null,
  scopeHeading: "Additional Scope" | "Common Scope" = "Additional Scope"
): string | null {
  const blocks: string[] = [];
  if (project.description?.trim()) {
    blocks.push(project.description.trim());
  }

  const services = (project.services || []).filter((s) => s.name?.trim());
  if (services.length > 0) {
    const lines = services.map((service) => {
      const desc = service.description?.trim() ? ` — ${service.description.trim()}` : "";
      return `• ${service.name.trim()}${desc}`;
    });
    blocks.push(`Services & Deliverables:\n${lines.join("\n")}`);
  }

  if (commonScope?.enabled && Array.isArray(commonScope.sections)) {
    const scopeBlocks = commonScope.sections
      .filter((section) => section.title?.trim() && section.items?.some((i) => i.title?.trim()))
      .map((section) => {
        const items = section.items
          .filter((i) => i.title?.trim())
          .map((i) => (i.description?.trim() ? `• ${i.title.trim()} — ${i.description.trim()}` : `• ${i.title.trim()}`));
        return `${section.title.trim()}:\n${items.join("\n")}`;
      });
    if (scopeBlocks.length > 0) {
      blocks.push(`${scopeHeading}:\n\n${scopeBlocks.join("\n\n")}`);
    }
  }

  return blocks.length > 0 ? blocks.join("\n\n") : null;
}

/**
 * Returns true if two structured project snapshots differ commercially.
 * Used to protect WON/LOST deals from silent edits or revisions.
 */
export function hasProjectCommercialChanged(
  prev: QuotationProjectItem,
  next: QuotationProjectItem
): boolean {
  if (prev.name.trim() !== next.name.trim()) return true;
  if ((prev.description || "").trim() !== (next.description || "").trim()) return true;
  if (Math.round(prev.amount * 100) !== Math.round(next.amount * 100)) return true;
  if ((prev.finalAmount ?? prev.amount) !== (next.finalAmount ?? next.amount)) return true;
  if (prev.services.length !== next.services.length) return true;
  for (let i = 0; i < prev.services.length; i += 1) {
    const a = prev.services[i];
    const b = next.services[i];
    if (a.name.trim() !== b.name.trim()) return true;
    if ((a.description || "").trim() !== (b.description || "").trim()) return true;
  }
  return false;
}
