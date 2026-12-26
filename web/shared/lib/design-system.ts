/**
 * Simpluxe CRM Design System — Token Reference
 *
 * Canonical primitive class compositions built from design tokens.
 * Components should import from here instead of composing ad-hoc class strings.
 *
 * IMPORTANT: All classes here must use semantic tokens (bg-primary, text-primary,
 * border-border, etc.) NOT hardcoded Tailwind color families.
 */

// ---------------------------------------------------------------------------
// Radius
// ---------------------------------------------------------------------------
export const crmRadius = {
  card: "rounded-xl",     // 12px — cards, tables, floating menus
  modal: "rounded-2xl",   // 16px — modals, drawers
  panel: "rounded-lg",    // 10px — secondary panels, icon boxes
  control: "rounded-md",  // 8px  — buttons, inputs, selects, textareas, menu items
  item: "rounded-md",     // 8px  — secondary controls
  tag: "rounded-sm",      // 6px  — sub-controls, segment inner items
  micro: "rounded-xs",    // 4px  — checkboxes, micro-badges
  pill: "rounded-full",   // 9999px — avatars, status pills, badges
} as const;

// ---------------------------------------------------------------------------
// Surface compositions
// ---------------------------------------------------------------------------
export const crmSurface = {
  card:
    "rounded-xl border border-border bg-card text-card-foreground",
  interactive:
    "transition-colors duration-150 hover:bg-muted/20",
  mutedPanel: "rounded-xl border border-border bg-muted/40",
  elevated:
    "rounded-2xl border border-border bg-surface-elevated shadow-elevated",
  /** Canonical data table & module card wrapper */
  tableContainer:
    "rounded-xl border border-border bg-card overflow-hidden flex flex-col flex-1 min-h-0",
} as const;

// ---------------------------------------------------------------------------
// Spacing compositions — aligned to spacing.md & canonical 4pt spatial scale
// ---------------------------------------------------------------------------
export const crmSpacing = {
  /** Page lateral breathing room: 16px mobile, 24px desktop */
  pagePadding: "px-4 sm:px-6",
  /** Page top alignment under flush 56px Topbar */
  pageTop: "pt-4 sm:pt-5",
  /** Page vertical flow rhythm: 16px mobile, 20px desktop */
  pageGap: "gap-4 sm:gap-5",
  /** Page terminal bottom padding: 16px mobile, 20px sm, 24px desktop (nav offset owned by DashboardShell) */
  pageBottom: "pb-4 sm:pb-5 md:pb-6",
  /** Standard CRM card padding: 16px mobile, 20px desktop */
  cardPadding: "p-4 sm:p-5",
  /** Toolbar / filter bar padding: 12px mobile, 14px desktop */
  toolbarPadding: "p-3 sm:p-3.5",
  /** Modal / dialog / drawer body padding: 20px mobile, 24px desktop */
  modalPadding: "p-5 sm:p-6",
  /** Section stack vertical rhythm */
  sectionGap: "gap-4 sm:gap-5",
  /** Form row / field vertical rhythm */
  formGap: "gap-4 sm:gap-5",
  /** Card interior section separator */
  dividerTop: "pt-4 border-t border-border/60",
} as const;

// ---------------------------------------------------------------------------
// Layout compositions — aligned to layout.md
// ---------------------------------------------------------------------------
export const crmLayout = {
  /** Canonical PageShell base class */
  pageShell: "mx-auto w-full flex flex-col gap-4 sm:gap-5 px-4 sm:px-6 pt-4 sm:pt-5 pb-4 sm:pb-5 md:pb-6 relative",
  /** Canonical data table card container */
  tableContainer: "bg-card border border-border rounded-xl overflow-hidden flex flex-col flex-1 min-h-0",
  /** Page header flex container */
  header: "flex flex-col justify-between gap-3 sm:flex-row sm:items-center",
  /** Action group flex container */
  actionGroup: "flex items-center gap-2",
  /** Filter group flex container */
  filterGroup: "flex flex-wrap items-center gap-2 sm:gap-2.5",
  toolbarSearch: "flex w-full items-center gap-2 sm:w-auto sm:flex-1 sm:max-w-xs md:max-w-sm sm:min-w-[200px]",
  toolbarControls: "flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:flex-1",
  toolbarFilters: "flex flex-1 min-w-0 flex-wrap items-center gap-2 sm:w-auto sm:flex-none has-[>.w-full]:w-full has-[>.w-full]:flex-none sm:has-[>.w-full]:w-auto",
  pagination: "px-3.5 py-2.5 min-h-12 flex flex-col items-stretch justify-between gap-2.5 border-t border-border bg-card @min-[40rem]:flex-row @min-[40rem]:items-center @min-[40rem]:gap-4 @min-[40rem]:px-4",
  paginationRange: "flex w-full items-center justify-between gap-2 @min-[40rem]:w-auto @min-[40rem]:justify-start",
  paginationControls: "flex w-full items-center justify-between gap-3 @min-[40rem]:w-auto @min-[40rem]:justify-end @min-[40rem]:gap-4",
  paginationPages: "flex w-full items-center justify-between gap-2.5 @min-[40rem]:w-auto @min-[40rem]:justify-end @min-[40rem]:gap-3",
} as const;

// ---------------------------------------------------------------------------
// Control sizing — aligned to tokens.md component sizing table
// ---------------------------------------------------------------------------
export const crmControl = {
  /** h-7 — inline table actions */
  xs: "h-7 rounded-md border border-input bg-background px-2 text-xs font-medium transition-colors",
  /** h-8 — toolbar buttons, header secondary actions */
  sm: "h-8 rounded-md border border-input bg-background px-3 text-xs font-medium transition-colors",
  /** h-9 — CRM standard: primary page CTAs, form submits */
  base: "h-9 rounded-md border border-input bg-background px-3.5 text-xs font-medium transition-colors",
  /** h-10 — onboarding / billing upgrade CTAs */
  lg: "h-10 rounded-md border border-input bg-background px-4 text-sm font-medium transition-colors",
  /** Icon box — 36px */
  iconBox:
    "flex size-9 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground",
} as const;

// ---------------------------------------------------------------------------
// State classes — reusable interactive state tokens
// ---------------------------------------------------------------------------
export const crmState = {
  resting: "border-border bg-card",
  hover: "hover:border-primary/40 hover:bg-muted/20",
  active: "active:bg-muted/80",
  focusVisible:
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
  disabled: "disabled:opacity-50 disabled:pointer-events-none disabled:cursor-not-allowed",
  invalid: "aria-invalid:border-destructive aria-invalid:ring-destructive/20",
  selected: "data-[state=selected]:bg-primary/[0.04]",
} as const;

// ---------------------------------------------------------------------------
// Table sizing tokens
// ---------------------------------------------------------------------------
export const crmTable = {
  headerRow: "h-10 text-xs font-bold",
  dataRowCompact: "h-12 text-xs",
  dataRowDefault: "h-14 sm:h-16 text-xs",
} as const;

// ---------------------------------------------------------------------------
// Badge sizing tokens
// ---------------------------------------------------------------------------
export const crmBadge = {
  sm: "h-5 text-[10px] px-2",
  default: "h-6 text-[10px] px-2.5",
} as const;

// ---------------------------------------------------------------------------
// Avatar sizing tokens
// ---------------------------------------------------------------------------
export const crmAvatar = {
  sm: "size-6 text-[10px]",
  default: "size-8 text-xs",
  lg: "size-10 text-sm",
} as const;
