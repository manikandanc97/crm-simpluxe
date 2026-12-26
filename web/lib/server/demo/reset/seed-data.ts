import {
  addDays as rawAddDays,
  addMinutes as rawAddMinutes,
  calculateQuotationTotals as rawCalculateQuotationTotals,
  DEMO_CATALOG_ITEMS as rawCatalogItems,
  DEMO_COMPANY_SEEDS as rawCompanySeeds,
  DEMO_CUSTOMER_SEEDS as rawCustomerSeeds,
  DEMO_DEAL_SEEDS as rawDealSeeds,
  DEMO_INVOICE_SEEDS as rawInvoiceSeeds,
  DEMO_LEAD_SEEDS as rawLeadSeeds,
  DEMO_MEETING_SEEDS as rawMeetingSeeds,
  DEMO_NOTE_SEEDS as rawNoteSeeds,
  DEMO_PROJECT_SEEDS as rawProjectSeeds,
  DEMO_QUOTATION_SEEDS as rawQuotationSeeds,
  DEMO_REVENUE_TARGET_MONTHLY as rawRevenueTargetMonthly,
  DEMO_ROLE_PERMISSIONS as rawRolePermissions,
  DEMO_TASK_SEEDS as rawTaskSeeds,
  DEMO_TIMELINE_SEEDS as rawTimelineSeeds,
  DEMO_WORKSPACE_FALLBACK_NAME as rawWorkspaceFallbackName,
  formatDemoInvoiceNumber as rawFormatDemoInvoiceNumber,
  getCurrentMonthBounds as rawGetCurrentMonthBounds,
  resolveCatalogItems as rawResolveCatalogItems,
  startOfDay as rawStartOfDay,
} from "@/lib/shared/demo-seed-dataset.mjs";

export interface DemoCatalogItemPreset {
  sku: string;
  name: string;
  description: string;
  unit: string;
  price: number;
  taxRate: number;
}

export interface DemoResolvedLineItem {
  productId: null;
  name: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  taxRate: number;
  sortOrder: number;
}

export interface DemoCompanySeed {
  key: string;
  name: string;
  industry: string;
  website: string;
  email: string;
  phone: string;
  address: string;
  state: string;
  notes: string;
}

export interface DemoCustomerSeed {
  key: string;
  companyKey: string;
  name: string;
  email: string;
  status: "ACTIVE" | "PREMIUM" | "INACTIVE";
  revenue: number;
  lastContactDays: number;
}

export interface DemoLeadSeed {
  key: string;
  companyKey: string;
  name: string;
  email: string;
  phone: string;
  source: string;
  stage: "NEW" | "CONTACTED" | "PROPOSAL_SENT" | "WON" | "LOST";
  priority: "LOW" | "MEDIUM" | "HIGH";
  value: number;
  closeDays: number;
  followUpDays?: number;
  serviceRequired?: string;
  customerKey?: string;
  isConverted?: boolean;
  tags: string[];
}

export interface DemoDealSeed {
  key: string;
  name: string;
  companyKey: string;
  customerKey?: string;
  leadKey?: string;
  value: number;
  stage: "PROPOSAL" | "NEGOTIATION" | "WON" | "LOST";
  probability: number;
  closeDays: number;
  status: string;
  lostReason?: string;
  source: string;
  description: string;
}

export interface DemoProjectMilestoneSeed {
  key: string;
  title: string;
  description: string;
  amount: number;
  dueDays: number;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "BLOCKED";
  sortOrder: number;
}

export interface DemoProjectPaymentScheduleSeed {
  milestoneKey?: string;
  name: string;
  amount: number;
  dueDays: number;
  notes: string;
}

export interface DemoProjectSeed {
  key: string;
  dealKey: string;
  companyKey: string;
  customerKey: string;
  name: string;
  description: string;
  contractValue: number;
  taxBasis: "EXCLUSIVE_OF_TAX" | "INCLUSIVE_OF_TAX" | "UNSPECIFIED";
  status: "NOT_STARTED" | "IN_PROGRESS" | "CLIENT_REVIEW" | "ON_HOLD" | "COMPLETED" | "CLOSED" | "CANCELLED";
  startDays: number;
  deadlineDays: number;
  milestones: DemoProjectMilestoneSeed[];
  paymentSchedules: DemoProjectPaymentScheduleSeed[];
}

export interface DemoTaskSeed {
  title: string;
  description: string;
  dueDays: number;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE";
  progress: number;
  dealKey?: string;
  projectKey?: string;
  leadKey?: string;
  customerKey?: string;
}

export interface DemoMeetingSeed {
  title: string;
  dayOffset: number;
  startHour: number;
  durationMin: number;
  isOnline: boolean;
  location: string;
  status: string;
  type: "MEETING" | "CALL" | "FOLLOW_UP";
  description: string;
  meetingNotes?: string;
  dealKey?: string;
  leadKey?: string;
  customerKey?: string;
}

export interface DemoNoteSeed {
  leadKey: string;
  isPinned: boolean;
  message: string;
}

export interface DemoQuotationSeed {
  key: string;
  quoteNumber: string;
  leadKey: string;
  customerKey?: string;
  dealKey?: string;
  client: string;
  projectTitle: string;
  projectDescription: string;
  customerPhone: string;
  industry: string;
  status: "DRAFT" | "SENT" | "APPROVED" | "REJECTED";
  quoteDaysAgo: number;
  validDays: number;
  discount: number;
  items: Array<{ itemKey: string; quantity: number }>;
  notes: string;
}

export interface DemoInvoicePaymentSeed {
  mode: "FULL" | "HALF";
  method: string;
  daysAgo: number;
  referencePrefix: string;
  referenceSuffix: string;
  notes: string;
}

export interface DemoInvoiceSeed {
  key: string;
  seq: number;
  customerKey: string;
  companyKey: string;
  dealKey?: string;
  projectKey?: string;
  quotationKey?: string;
  invoiceDaysAgo: number;
  dueDaysOffset: number;
  status: "DRAFT" | "SENT" | "PARTIALLY_PAID" | "PAID" | "OVERDUE";
  paymentTerms: string;
  notes: string;
  items: Array<{ itemKey: string; quantity: number }>;
  payment?: DemoInvoicePaymentSeed;
}

export interface DemoTimelineSeed {
  action: string;
  description: string;
  leadKey?: string;
  dealKey?: string;
  projectKey?: string;
  customerKey?: string;
  companyKey?: string;
  invoiceKey?: string;
  daysAgo: number;
}

export const DEMO_WORKSPACE_FALLBACK_NAME = rawWorkspaceFallbackName as string;
export const DEMO_ROLE_PERMISSIONS = rawRolePermissions as readonly string[];
export const DEMO_CATALOG_ITEMS = rawCatalogItems as Record<string, DemoCatalogItemPreset>;
export const DEMO_COMPANY_SEEDS = rawCompanySeeds as DemoCompanySeed[];
export const DEMO_CUSTOMER_SEEDS = rawCustomerSeeds as DemoCustomerSeed[];
export const DEMO_LEAD_SEEDS = rawLeadSeeds as DemoLeadSeed[];
export const DEMO_DEAL_SEEDS = rawDealSeeds as DemoDealSeed[];
export const DEMO_PROJECT_SEEDS = rawProjectSeeds as DemoProjectSeed[];
export const DEMO_TASK_SEEDS = rawTaskSeeds as DemoTaskSeed[];
export const DEMO_MEETING_SEEDS = rawMeetingSeeds as DemoMeetingSeed[];
export const DEMO_NOTE_SEEDS = rawNoteSeeds as DemoNoteSeed[];
export const DEMO_QUOTATION_SEEDS = rawQuotationSeeds as DemoQuotationSeed[];
export const DEMO_INVOICE_SEEDS = rawInvoiceSeeds as DemoInvoiceSeed[];
export const DEMO_REVENUE_TARGET_MONTHLY = rawRevenueTargetMonthly as number;
export const DEMO_TIMELINE_SEEDS = rawTimelineSeeds as DemoTimelineSeed[];

export const startOfDay = rawStartOfDay as (base: Date) => Date;
export const addDays = rawAddDays as (base: Date, days: number, hours?: number, minutes?: number) => Date;
export const addMinutes = rawAddMinutes as (base: Date, minutes: number) => Date;
export const getCurrentMonthBounds = rawGetCurrentMonthBounds as (now: Date) => { start: Date; end: Date };
export const resolveCatalogItems = rawResolveCatalogItems as (
  items: Array<{ itemKey: string; quantity: number }>
) => DemoResolvedLineItem[];
export const calculateQuotationTotals = rawCalculateQuotationTotals as (
  resolvedItems: DemoResolvedLineItem[],
  discount?: number
) => { subtotal: number; discount: number; taxable: number; tax: number; total: number };
export const formatDemoInvoiceNumber = rawFormatDemoInvoiceNumber as (
  prefix: string,
  year: number,
  seq: number
) => string;
