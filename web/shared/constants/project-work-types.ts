export const PROJECT_WORK_TYPES = [
  "Websites",
  "Web Applications",
  "E-commerce",
  "Mobile Apps",
  "SaaS Products",
  "Branding",
  "UI/UX Design",
  "Custom Software",
] as const;

export type ProjectWorkType = (typeof PROJECT_WORK_TYPES)[number];
