export { LOCKED_STAGES } from "@/features/quotations/utils/quotation-status";

export function formatDisplayDate(value?: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

export function parseDeliverables(description?: string | null): string[] {
  if (!description) return [];
  return description
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•*]\s+/, ""))
    .filter(Boolean);
}
