import prisma from "@/lib/server/prisma";
import { toNumber } from "@/shared/utils/formatters";

export {
  PIPELINE_STAGE_LABELS,
  toNumber,
  formatPercentage,
  calculateTrend,
  formatRelativeDate,
  formatDate,
  getStatusLabel,
} from "@/shared/utils/formatters";

export const LEAD_STATUS_LABELS: Record<string, string> = {
  NEW: "Proposal",
  PROPOSAL_SENT: "Proposal",
  CONTACTED: "Negotiation",
  WON: "Won",
  LOST: "Lost",
};

const CURRENCY_FORMATS: Record<string, { locale: string; currency: string }> = {
  INR: { locale: "en-IN", currency: "INR" },
  USD: { locale: "en-US", currency: "USD" },
  EUR: { locale: "de-DE", currency: "EUR" },
  GBP: { locale: "en-GB", currency: "GBP" },
};

export function formatCurrency(value: unknown, currency?: string): string {
  const fmt = (currency && CURRENCY_FORMATS[currency]) || CURRENCY_FORMATS.INR;
  return new Intl.NumberFormat(fmt.locale, {
    style: "currency",
    currency: fmt.currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(toNumber(value));
}

export function parsePagination(
  searchParams: URLSearchParams,
  defaultLimit = 20,
  maxLimit = 100
) {
  const rawPage = Number(searchParams.get("page") || 1);
  const rawLimit = Number(searchParams.get("limit") || defaultLimit);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(Math.floor(rawLimit), maxLimit)
      : defaultLimit;
  const search = (searchParams.get("search") || "").trim();
  const skip = (page - 1) * limit;

  return { page, limit, skip, search };
}

export async function getTenantCurrency(tenantId: string): Promise<string> {
  const tenant = await prisma.tenant.findUnique({
    where: { id: tenantId },
    select: { currency: true },
  });
  return tenant?.currency || "INR";
}
