export interface Stage {
  id: string;
  name: string;
  probability: number;
  slaDays: number;
  color: string;
  type: "OPEN" | "WON" | "LOST";
  isSystem?: boolean;
}

export interface CustomDealField {
  id: string;
  name: string;
  key: string;
  type: "text" | "number" | "date" | "select" | "currency";
  required: boolean;
  options?: string[];
}

export interface StandardFieldConfig {
  id: string;
  name: string;
  type: string;
  required: boolean;
  isSystemRequired: boolean;
  visible: boolean;
  description: string;
}

export interface StageColorClasses {
  dot: string;
  ring: string;
  surface: string;
  header: string;
  badge: string;
  swatch: string;
}

export interface ColorPreset {
  name: string;
  value: string;
  classes: StageColorClasses;
}

/**
 * Standard Simpluxe CRM semantic & palette color presets for pipeline stages.
 * Uses design-system CSS tokens (no raw hex values) for seamless light/dark contrast.
 */
export const COLOR_PRESETS: ColorPreset[] = [
  {
    name: "Blue (Info)",
    value: "info",
    classes: {
      dot: "bg-info",
      ring: "ring-info/35",
      surface: "bg-info/10",
      header: "bg-info/[0.06] border-info/20",
      badge: "bg-info/15 text-info border-info/25",
      swatch: "bg-info",
    },
  },
  {
    name: "Amber (Warning)",
    value: "warning",
    classes: {
      dot: "bg-warning",
      ring: "ring-warning/35",
      surface: "bg-warning/10",
      header: "bg-warning/[0.06] border-warning/20",
      badge: "bg-warning/15 text-warning-foreground border-warning/30",
      swatch: "bg-warning",
    },
  },
  {
    name: "Emerald (Success)",
    value: "success",
    classes: {
      dot: "bg-success",
      ring: "ring-success/35",
      surface: "bg-success/10",
      header: "bg-success/[0.06] border-success/20",
      badge: "bg-success/15 text-success border-success/25",
      swatch: "bg-success",
    },
  },
  {
    name: "Red (Destructive)",
    value: "destructive",
    classes: {
      dot: "bg-destructive",
      ring: "ring-destructive/35",
      surface: "bg-destructive/10",
      header: "bg-destructive/[0.06] border-destructive/20",
      badge: "bg-destructive/15 text-destructive border-destructive/25",
      swatch: "bg-destructive",
    },
  },
  {
    name: "Brand Accent",
    value: "primary",
    classes: {
      dot: "bg-primary",
      ring: "ring-primary/35",
      surface: "bg-primary/10",
      header: "bg-primary/[0.06] border-primary/20",
      badge: "bg-primary/15 text-primary border-primary/25",
      swatch: "bg-primary",
    },
  },
  {
    name: "Indigo (Chart)",
    value: "chart-1",
    classes: {
      dot: "bg-chart-1",
      ring: "ring-chart-1/35",
      surface: "bg-chart-1/10",
      header: "bg-chart-1/[0.06] border-chart-1/20",
      badge: "bg-chart-1/15 text-foreground border-chart-1/25",
      swatch: "bg-chart-1",
    },
  },
  {
    name: "Cyan (Chart)",
    value: "chart-2",
    classes: {
      dot: "bg-chart-2",
      ring: "ring-chart-2/35",
      surface: "bg-chart-2/10",
      header: "bg-chart-2/[0.06] border-chart-2/20",
      badge: "bg-chart-2/15 text-foreground border-chart-2/25",
      swatch: "bg-chart-2",
    },
  },
  {
    name: "Violet (Chart)",
    value: "chart-5",
    classes: {
      dot: "bg-chart-5",
      ring: "ring-chart-5/35",
      surface: "bg-chart-5/10",
      header: "bg-chart-5/[0.06] border-chart-5/20",
      badge: "bg-chart-5/15 text-foreground border-chart-5/25",
      swatch: "bg-chart-5",
    },
  },
  {
    name: "Slate (Neutral)",
    value: "neutral",
    classes: {
      dot: "bg-muted-foreground",
      ring: "ring-border",
      surface: "bg-muted/40",
      header: "bg-card/60 border-border/70",
      badge: "bg-muted text-muted-foreground border-border/50",
      swatch: "bg-muted-foreground",
    },
  },
];

const LEGACY_COLOR_MAP: Record<string, string> = {
  "bg-blue-500": "info",
  "bg-indigo-500": "chart-1",
  "bg-amber-500": "warning",
  "bg-purple-500": "chart-5",
  "bg-emerald-500": "success",
  "bg-cyan-500": "chart-2",
  "bg-rose-500": "destructive",
};

const DEFAULT_STAGE_COLOR_MAP: Record<string, string> = {
  PROPOSAL: "info",
  NEGOTIATION: "warning",
  WON: "success",
  LOST: "destructive",
};

export function normalizeStageColor(color?: string | null, stageKey?: string): string {
  if (color && COLOR_PRESETS.some((p) => p.value === color)) {
    return color;
  }
  if (color && LEGACY_COLOR_MAP[color]) {
    return LEGACY_COLOR_MAP[color];
  }
  if (stageKey && DEFAULT_STAGE_COLOR_MAP[stageKey.toUpperCase()]) {
    return DEFAULT_STAGE_COLOR_MAP[stageKey.toUpperCase()];
  }
  return "neutral";
}

export function resolveStageColorClasses(color?: string | null, stageKey?: string): StageColorClasses {
  const key = normalizeStageColor(color, stageKey);
  const preset = COLOR_PRESETS.find((p) => p.value === key);
  return preset ? preset.classes : COLOR_PRESETS[COLOR_PRESETS.length - 1].classes;
}

export const SYSTEM_DEAL_STAGE_KEYS = ["PROPOSAL", "NEGOTIATION", "WON", "LOST"] as const;

export function isSystemDealStage(key: string): boolean {
  return (SYSTEM_DEAL_STAGE_KEYS as readonly string[]).includes(key.toUpperCase());
}

export function getStageKey(stage: Pick<Stage, "id">): string {
  const upper = stage.id.toUpperCase();
  if (isSystemDealStage(upper)) return upper;
  return stage.id;
}

export function normalizeStages(rawStages: Stage[]): Stage[] {
  return rawStages.map((stage) => {
    const key = getStageKey(stage);
    const isTerminalWon = stage.type === "WON" || key === "WON";
    const isTerminalLost = stage.type === "LOST" || key === "LOST";
    return {
      ...stage,
      id: isSystemDealStage(key) ? key : stage.id,
      color: normalizeStageColor(stage.color, key),
      isSystem: stage.isSystem || isTerminalWon || isTerminalLost,
      type: isTerminalWon ? "WON" : isTerminalLost ? "LOST" : "OPEN",
    };
  });
}

export const DEFAULT_STAGES: Stage[] = [
  { id: "PROPOSAL", name: "Proposal", probability: 50, slaDays: 7, color: "info", type: "OPEN" },
  { id: "NEGOTIATION", name: "Negotiation", probability: 75, slaDays: 4, color: "warning", type: "OPEN" },
  { id: "WON", name: "Won", probability: 100, slaDays: 0, color: "success", type: "WON", isSystem: true },
  { id: "LOST", name: "Lost", probability: 0, slaDays: 0, color: "destructive", type: "LOST", isSystem: true },
];

export const DEFAULT_STANDARD_FIELDS: StandardFieldConfig[] = [
  { id: "name", name: "Deal Name", type: "Text", required: true, isSystemRequired: true, visible: true, description: "Primary title of the opportunity." },
  { id: "value", name: "Deal Amount", type: "Currency", required: true, isSystemRequired: false, visible: true, description: "Estimated total contract or revenue value." },
  { id: "expectedCloseDate", name: "Target Close Date", type: "Date", required: true, isSystemRequired: false, visible: true, description: "Expected closure date for forecasting." },
  { id: "source", name: "Deal Source", type: "Dropdown", required: true, isSystemRequired: false, visible: true, description: "Channel or campaign attribution." },
  { id: "company", name: "Associated Company", type: "Relation", required: false, isSystemRequired: false, visible: true, description: "Organization linked to the opportunity." },
  { id: "customer", name: "Primary Contact", type: "Relation", required: false, isSystemRequired: false, visible: true, description: "Primary decision-maker or contact person." },
  { id: "owner", name: "Deal Owner", type: "User", required: true, isSystemRequired: true, visible: true, description: "Assigned sales executive or representative." },
  { id: "stage", name: "Pipeline Stage", type: "Stage", required: true, isSystemRequired: true, visible: true, description: "Current progression phase in sales pipeline." },
  { id: "probability", name: "Win Probability", type: "Percentage", required: false, isSystemRequired: false, visible: true, description: "Estimated percentage likelihood of winning." },
  { id: "competitor", name: "Competitor", type: "Text", required: false, isSystemRequired: false, visible: true, description: "Key rival vendor competing for the account." },
  { id: "lostReason", name: "Lost Reason", type: "Dropdown", required: true, isSystemRequired: false, visible: true, description: "Classification category when deal is lost." },
];

export const DEFAULT_CUSTOM_FIELDS: CustomDealField[] = [
  { id: "cf_deal_type", name: "Deal Type", key: "deal_type", type: "select", required: false, options: ["New Business", "Renewal", "Upsell / Expansion"] },
  { id: "cf_contract_term", name: "Contract Term (Months)", key: "contract_term", type: "number", required: false },
  { id: "cf_region", name: "Sales Region", key: "sales_region", type: "select", required: false, options: ["North America", "EMEA", "APAC", "Domestic"] },
];

export const PIPELINE_SETTINGS_UPDATED_EVENT = "simpluxe:pipeline-settings-updated";
