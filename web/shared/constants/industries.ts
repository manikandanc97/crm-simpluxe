export const OTHER_INDUSTRY_OPTION = "Other" as const;

export const INDUSTRY_OPTIONS = [
  "Travel & Tourism",
  "Construction",
  "Education",
  "Healthcare",
  "Retail & E-commerce",
  "IT & Technology",
  "Manufacturing",
  "Food & Hospitality",
  "Professional Services",
  OTHER_INDUSTRY_OPTION,
] as const;

export type IndustryOption = (typeof INDUSTRY_OPTIONS)[number];

export function isPresetIndustry(value: string | undefined | null): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed || trimmed === OTHER_INDUSTRY_OPTION) return false;
  return (INDUSTRY_OPTIONS as readonly string[]).includes(trimmed);
}
