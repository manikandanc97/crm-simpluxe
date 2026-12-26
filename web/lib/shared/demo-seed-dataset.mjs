export const DEMO_TENANT_SLUG = "simpluxe-demo";
export const DEMO_WORKSPACE_FALLBACK_NAME = "Simpluxe Demo Workspace";
export const DEMO_ROLE_NAME = "ADMIN";
export const DEMO_USER_FULL_NAME = "Demo Admin";

/**
 * Canonical permissions for the isolated demo ADMIN role.
 * Must stay aligned with `web/shared/lib/auth/rbac/permissions.ts` for all CRM modules.
 */
export const DEMO_ROLE_PERMISSIONS = [
  // Dashboard
  "dashboard.view",
  // Contacts / Customers
  "customers.create",
  "customers.read",
  "customers.update",
  "customers.delete",
  // Companies
  "companies.create",
  "companies.read",
  "companies.update",
  "companies.delete",
  // Leads
  "leads.create",
  "leads.read",
  "leads.read_assigned",
  "leads.update",
  "leads.update_assigned",
  "leads.delete",
  // Deals
  "deals.create",
  "deals.read",
  "deals.read_assigned",
  "deals.update",
  "deals.update_assigned",
  "deals.delete",
  // Pipeline
  "pipeline.create",
  "pipeline.read",
  "pipeline.update",
  "pipeline.delete",
  // Projects
  "projects.create",
  "projects.read",
  "projects.update",
  "projects.delete",
  "projects.transition",
  "projects.close",
  "projects.reopen",
  "projects.manage_milestones",
  "projects.view_financials",
  // Tasks
  "tasks.create",
  "tasks.read",
  "tasks.read_assigned",
  "tasks.update",
  "tasks.update_assigned",
  "tasks.delete",
  // Calendar
  "calendar",
  // Quotations
  "quotations.create",
  "quotations.read",
  "quotations.read_assigned",
  "quotations.update",
  "quotations.update_assigned",
  "quotations.delete",
  "quotations.approve",
  // Invoices & Payments
  "invoices.create",
  "invoices.read",
  "invoices.update",
  "invoices.delete",
  "invoices.send",
  "invoices.payment",
  // Reports & Analytics
  "reports.read",
  // Settings
  "settings.read",
  "settings.manage",
  // AI
  "ai.view",
];

/**
 * Date helpers (anchored dynamically relative to `now` so demo records stay fresh).
 */
export function startOfDay(base) {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(base, days, hours = 10, minutes = 0) {
  const d = startOfDay(base);
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export function addMinutes(base, minutes) {
  return new Date(base.getTime() + minutes * 60_000);
}

export function getCurrentMonthBounds(now) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

/**
 * Canonical catalog line-item presets (pure constants; `Product` model was removed
 * in migration `20261223_remove_unused_department_product`).
 */
export const DEMO_CATALOG_ITEMS = {
  crm_setup: {
    sku: "SMP-CRM-101",
    name: "CRM Workspace Implementation",
    description: "Full setup, pipeline mapping, data migration, and admin onboarding.",
    unit: "service",
    price: 75000,
    taxRate: 18,
  },
  annual_sub: {
    sku: "SMP-SUB-201",
    name: "Annual CRM Team License (10 Users)",
    description: "12-month SaaS subscription with priority email support.",
    unit: "license",
    price: 120000,
    taxRate: 18,
  },
  whatsapp_addon: {
    sku: "SMP-WA-301",
    name: "WhatsApp Lead Capture Integration",
    description: "Automated enquiry routing and follow-up templates setup.",
    unit: "addon",
    price: 35000,
    taxRate: 18,
  },
  sales_training: {
    sku: "SMP-TRN-401",
    name: "On-Site Sales Team Training Workshop",
    description: "Two-day hands-on pipeline hygiene & forecasting workshop.",
    unit: "day",
    price: 25000,
    taxRate: 18,
  },
  amc_retainer: {
    sku: "SMP-AMC-501",
    name: "Quarterly Support & Optimization Retainer",
    description: "Custom report tuning, workflow reviews, and quarterly audits.",
    unit: "quarter",
    price: 45000,
    taxRate: 18,
  },
};

export const DEMO_COMPANY_SEEDS = [
  { key: "kaveri", name: "Kaveri Precision Components", industry: "Manufacturing", website: "https://kaveriprecision.example.in", email: "procurement@kaveriprecision.example.in", phone: "+91 422 401 2310", address: "Plot 28, SIDCO Industrial Estate, Coimbatore, Tamil Nadu 641021", state: "Tamil Nadu", notes: "CNC-machined automotive & pump components supplier with two plants." },
  { key: "tiruppur", name: "Tiruppur Looms & Knits", industry: "Textiles", website: "https://tiruppurlooms.example.in", email: "sales@tiruppurlooms.example.in", phone: "+91 421 248 5520", address: "72, Avinashi Road, Tiruppur, Tamil Nadu 641602", state: "Tamil Nadu", notes: "Export-focused knitwear manufacturer expanding domestic B2B orders." },
  { key: "suryagrid", name: "SuryaGrid Renewables", industry: "Solar & Renewable", website: "https://suryagrid.example.in", email: "projects@suryagrid.example.in", phone: "+91 452 253 8841", address: "9, Bypass Road, Arasaradi, Madurai, Tamil Nadu 625016", state: "Tamil Nadu", notes: "Commercial rooftop solar EPC serving schools, mills, and warehouses." },
  { key: "dakshin", name: "Dakshin Freight Lines", industry: "Logistics", website: "https://dakshinfreight.example.in", email: "ops@dakshinfreight.example.in", phone: "+91 44 2642 7190", address: "45, Mount Poonamallee Road, Guindy, Chennai, Tamil Nadu 600032", state: "Tamil Nadu", notes: "Regional cold-chain and FTL logistics operator across South India." },
  { key: "nilgiri", name: "Nilgiri Living Interiors", industry: "Interior Design", website: "https://nilgiriliving.example.in", email: "studio@nilgiriliving.example.in", phone: "+91 80 4123 6670", address: "118, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038", state: "Karnataka", notes: "Boutique turnkey commercial and residential interior studio." },
  { key: "vayucloud", name: "VayuCloud Systems", industry: "SaaS / IT", website: "https://vayucloud.example.in", email: "partners@vayucloud.example.in", phone: "+91 40 6712 4405", address: "Floor 6, Cyber Pearl Annex, HITEC City, Hyderabad, Telangana 500081", state: "Telangana", notes: "Mid-market HR & payroll SaaS firm growing inside-sales velocity." },
  { key: "malabar", name: "Malabar Spice & Organics", industry: "Food & Organic", website: "https://malabarorganics.example.in", email: "orders@malabarorganics.example.in", phone: "+91 484 235 9012", address: "22, MG Road, Ernakulam, Kochi, Kerala 682016", state: "Kerala", notes: "Organic spice & cold-pressed oil distributor supplying retail chains." },
  { key: "chola", name: "Chola Auto Ancillaries", industry: "Automotive", website: "https://cholaauto.example.in", email: "supply@cholaauto.example.in", phone: "+91 4344 276 318", address: "SIPCOT Phase II, Hosur, Tamil Nadu 635109", state: "Tamil Nadu", notes: "Tier-2 precision bracket and fastener vendor for EV two-wheelers." },
];

/**
 * Customer `revenue` matches the EXACT sum of SUCCESS payments collected for that customer:
 * - kaveri_cust   : ₹2,83,200 (inv_1 PAID in full: ₹2,40,000 + 18% GST)
 * - dakshin_cust  : ₹91,450   (inv_2 PARTIALLY_PAID 50% of ₹1,82,900)
 * - tiruppur_cust : ₹0        (inv_3 SENT, unpaid)
 * - malabar_cust  : ₹0        (inv_4 OVERDUE, unpaid)
 * - nilgiri_cust  : ₹0        (inv_5 DRAFT, unpaid)
 */
export const DEMO_CUSTOMER_SEEDS = [
  { key: "kaveri_cust", companyKey: "kaveri", name: "Raghavan Subramanian", email: "raghavan@kaveriprecision.example.in", status: "PREMIUM", revenue: 283200, lastContactDays: -2 },
  { key: "dakshin_cust", companyKey: "dakshin", name: "Meenakshi Sundaram", email: "meenakshi@dakshinfreight.example.in", status: "PREMIUM", revenue: 91450, lastContactDays: -4 },
  { key: "tiruppur_cust", companyKey: "tiruppur", name: "Karthikeyan Palanisamy", email: "karthik@tiruppurlooms.example.in", status: "ACTIVE", revenue: 0, lastContactDays: -6 },
  { key: "malabar_cust", companyKey: "malabar", name: "Ananya Menon", email: "ananya@malabarorganics.example.in", status: "ACTIVE", revenue: 0, lastContactDays: -9 },
  { key: "nilgiri_cust", companyKey: "nilgiri", name: "Vikramaditya Rao", email: "vikram@nilgiriliving.example.in", status: "ACTIVE", revenue: 0, lastContactDays: -12 },
];

/**
 * Lead values match their linked Deal / Quotation taxable (ex-GST) values 1:1.
 */
export const DEMO_LEAD_SEEDS = [
  { key: "suryagrid_lead", companyKey: "suryagrid", name: "Prakash Natarajan", email: "prakash@suryagrid.example.in", phone: "+91 98421 55102", source: "Website", stage: "PROPOSAL_SENT", priority: "HIGH", value: 305000, closeDays: 8, followUpDays: 1, serviceRequired: "Solar EPC Pipeline & CRM Rollout", tags: ["Solar", "Hot Lead", "Multi-Branch"] },
  { key: "chola_lead", companyKey: "chola", name: "Senthil Murugan", email: "senthil@cholaauto.example.in", phone: "+91 94430 88214", source: "Referral", stage: "CONTACTED", priority: "HIGH", value: 450000, closeDays: 14, followUpDays: 0, serviceRequired: "Enterprise CRM (25 Users)", tags: ["Automotive", "Hot Lead", "Enterprise"] },
  { key: "vayucloud_lead", companyKey: "vayucloud", name: "Divya Krishnan", email: "divya@vayucloud.example.in", phone: "+91 90001 34789", source: "LinkedIn", stage: "PROPOSAL_SENT", priority: "HIGH", value: 170000, closeDays: 5, followUpDays: 2, serviceRequired: "Inside Sales License & Training", tags: ["SaaS", "Fast Track"] },
  { key: "tiruppur_lead", companyKey: "tiruppur", name: "Suresh Babu", email: "suresh@tiruppurlooms.example.in", phone: "+91 98940 21904", source: "Trade Show", stage: "PROPOSAL_SENT", priority: "MEDIUM", value: 110000, closeDays: 10, followUpDays: 3, serviceRequired: "CRM Setup & WhatsApp Capture", tags: ["Textiles", "Export"] },
  { key: "nilgiri_lead", companyKey: "nilgiri", name: "Neha Deshmukh", email: "neha@nilgiriliving.example.in", phone: "+91 99002 66418", source: "Instagram", stage: "CONTACTED", priority: "MEDIUM", value: 50000, closeDays: 15, followUpDays: 4, serviceRequired: "Sales Team Training Workshop", tags: ["Interiors", "Studio"] },
  { key: "malabar_lead", companyKey: "malabar", name: "Arjun Nair", email: "arjun@malabarorganics.example.in", phone: "+91 94471 50321", source: "Direct", stage: "NEW", priority: "LOW", value: 45000, closeDays: 21, followUpDays: 6, serviceRequired: "Quarterly Support Retainer", tags: ["Organic", "Retail"] },
  { key: "kaveri_lead", companyKey: "kaveri", name: "Raghavan Subramanian", email: "raghavan@kaveriprecision.example.in", phone: "+91 98430 11245", source: "Referral", stage: "WON", priority: "HIGH", value: 240000, closeDays: -4, serviceRequired: "Annual CRM Rollout & AMC", customerKey: "kaveri_cust", isConverted: true, tags: ["Manufacturing", "Converted"] },
  { key: "dakshin_lost_lead", companyKey: "dakshin", name: "Balaji Venkataraman", email: "balaji@dakshinfreight.example.in", phone: "+91 98401 77430", source: "Cold Call", stage: "LOST", priority: "LOW", value: 25000, closeDays: -10, serviceRequired: "Optional Branch Training Add-On", tags: ["Logistics", "Budget Deferred"] },
];

/**
 * Deal values are exclusive of GST, matching Project.contractValue (EXCLUSIVE_OF_TAX),
 * Quotation taxable totals, and Lead.value 1:1.
 */
export const DEMO_DEAL_SEEDS = [
  { key: "deal_kaveri_won", name: "Kaveri Annual CRM Rollout", companyKey: "kaveri", customerKey: "kaveri_cust", leadKey: "kaveri_lead", value: 240000, stage: "WON", probability: 100, closeDays: -4, status: "WON", source: "Referral", description: "Multi-plant CRM deployment with annual team license and quarterly optimization retainer." },
  { key: "deal_dakshin_won", name: "Dakshin Fleet Sales Desk", companyKey: "dakshin", customerKey: "dakshin_cust", value: 155000, stage: "WON", probability: 100, closeDays: -8, status: "WON", source: "Direct", description: "Centralized enquiry desk with annual license and WhatsApp lead capture." },
  { key: "deal_chola_neg", name: "Chola EV Vendor Pipeline", companyKey: "chola", leadKey: "chola_lead", value: 450000, stage: "NEGOTIATION", probability: 75, closeDays: 6, status: "OPEN", source: "Referral", description: "Enterprise CRM setup with 25 seats and quotation automation." },
  { key: "deal_suryagrid_neg", name: "SuryaGrid Solar EPC Tracker", companyKey: "suryagrid", leadKey: "suryagrid_lead", value: 305000, stage: "NEGOTIATION", probability: 80, closeDays: 3, status: "OPEN", source: "Website", description: "Site-survey to commissioning workflow and GST invoicing (₹10,000 multi-branch discount applied)." },
  { key: "deal_vayucloud_prop", name: "VayuCloud Inside Sales Expansion", companyKey: "vayucloud", leadKey: "vayucloud_lead", value: 170000, stage: "PROPOSAL", probability: 60, closeDays: -2, status: "OPEN", source: "LinkedIn", description: "Annual license upgrade with two-day on-site sales team training." },
  { key: "deal_tiruppur_prop", name: "Tiruppur Export Buyer CRM", companyKey: "tiruppur", customerKey: "tiruppur_cust", leadKey: "tiruppur_lead", value: 110000, stage: "PROPOSAL", probability: 55, closeDays: 10, status: "OPEN", source: "Trade Show", description: "CRM implementation with WhatsApp buyer enquiry capture." },
  { key: "deal_nilgiri_qual", name: "Nilgiri Studio Client Portal", companyKey: "nilgiri", customerKey: "nilgiri_cust", leadKey: "nilgiri_lead", value: 50000, stage: "PROPOSAL", probability: 40, closeDays: 15, status: "OPEN", source: "Instagram", description: "Two-day hands-on sales & pipeline workflow workshop." },
  { key: "deal_malabar_qual", name: "Malabar Distributor Ordering", companyKey: "malabar", customerKey: "malabar_cust", leadKey: "malabar_lead", value: 45000, stage: "PROPOSAL", probability: 35, closeDays: -1, status: "OPEN", source: "Direct", description: "Quarterly optimization retainer for distributor reorder workflows." },
  { key: "deal_kaveri_new", name: "Kaveri Quarterly Retainer Add-On", companyKey: "kaveri", customerKey: "kaveri_cust", value: 45000, stage: "PROPOSAL", probability: 25, closeDays: 22, status: "OPEN", source: "Referral", description: "Optional Plant 2 quarterly report tuning and workflow review retainer." },
  { key: "deal_dakshin_lost", name: "Dakshin Branch Training Add-On", companyKey: "dakshin", leadKey: "dakshin_lost_lead", value: 25000, stage: "LOST", probability: 0, closeDays: -10, status: "LOST", lostReason: "Deferred to next financial year due to fleet budget reprioritization.", source: "Cold Call", description: "Optional on-site training add-on for regional branch hubs." },
];

/**
 * One Project per WON Deal (enforces unique `dealId` FK).
 * Milestones and payment schedules sum exactly to `contractValue` (ex-GST).
 */
export const DEMO_PROJECT_SEEDS = [
  {
    key: "proj_kaveri",
    dealKey: "deal_kaveri_won",
    companyKey: "kaveri",
    customerKey: "kaveri_cust",
    name: "Kaveri Annual CRM Rollout",
    description: "Multi-plant CRM deployment, admin onboarding, and quarterly optimization support.",
    contractValue: 240000,
    taxBasis: "EXCLUSIVE_OF_TAX",
    status: "IN_PROGRESS",
    startDays: -14,
    deadlineDays: 30,
    milestones: [
      { key: "ms_kaveri_1", title: "License Provisioning & Workspace Setup", description: "Annual 10-user team license activation and role setup.", amount: 120000, dueDays: -10, status: "COMPLETED", sortOrder: 0 },
      { key: "ms_kaveri_2", title: "Pipeline Migration & Admin Onboarding", description: "Import existing dealer accounts and train Plant 1 leads.", amount: 75000, dueDays: 7, status: "IN_PROGRESS", sortOrder: 1 },
      { key: "ms_kaveri_3", title: "Quarterly Optimization & Audit", description: "Post-launch KPI tuning and workflow review.", amount: 45000, dueDays: 30, status: "PENDING", sortOrder: 2 },
    ],
    paymentSchedules: [
      { milestoneKey: "ms_kaveri_1", name: "Annual License Fee", amount: 120000, dueDays: -10, notes: "Covered by INV-1 (paid in full)." },
      { milestoneKey: "ms_kaveri_2", name: "Implementation & AMC", amount: 120000, dueDays: 7, notes: "Covered by INV-1 (paid in full)." },
    ],
  },
  {
    key: "proj_dakshin",
    dealKey: "deal_dakshin_won",
    companyKey: "dakshin",
    customerKey: "dakshin_cust",
    name: "Dakshin Fleet Sales Desk",
    description: "Centralized enquiry desk setup with WhatsApp lead capture integration.",
    contractValue: 155000,
    taxBasis: "EXCLUSIVE_OF_TAX",
    status: "CLIENT_REVIEW",
    startDays: -12,
    deadlineDays: 10,
    milestones: [
      { key: "ms_dakshin_1", title: "Core License & Desk Configuration", description: "Configure enquiry desk pipelines and team permissions.", amount: 77500, dueDays: -6, status: "COMPLETED", sortOrder: 0 },
      { key: "ms_dakshin_2", title: "WhatsApp Integration & UAT Sign-off", description: "Go live with automated lead capture and complete client UAT.", amount: 77500, dueDays: 10, status: "IN_PROGRESS", sortOrder: 1 },
    ],
    paymentSchedules: [
      { milestoneKey: "ms_dakshin_1", name: "50% Advance Milestone", amount: 77500, dueDays: -9, notes: "Received via UPI advance payment." },
      { milestoneKey: "ms_dakshin_2", name: "50% Final UAT Milestone", amount: 77500, dueDays: 10, notes: "Due upon final UAT sign-off." },
    ],
  },
];

export const DEMO_TASK_SEEDS = [
  { title: "Send revised GST breakup to Chola Auto Ancillaries", description: "Include 25-user annual license slab discount and implementation timeline.", dueDays: -2, priority: "HIGH", status: "OVERDUE", progress: 40, dealKey: "deal_chola_neg", leadKey: "chola_lead" },
  { title: "Confirm rooftop EPC workflow demo with SuryaGrid", description: "Share meeting link and prepare sample site-survey checklist.", dueDays: 0, priority: "HIGH", status: "IN_PROGRESS", progress: 60, dealKey: "deal_suryagrid_neg", leadKey: "suryagrid_lead" },
  { title: "Follow up on VayuCloud proposal review", description: "Check with Divya regarding legal approval on annual SLA clauses.", dueDays: -1, priority: "HIGH", status: "OVERDUE", progress: 20, dealKey: "deal_vayucloud_prop", leadKey: "vayucloud_lead" },
  { title: "Prepare export sample tracker for Tiruppur Looms", description: "Map buyer follow-up stages and seasonal reorder alerts.", dueDays: 2, priority: "MEDIUM", status: "PENDING", progress: 0, dealKey: "deal_tiruppur_prop", leadKey: "tiruppur_lead" },
  { title: "Schedule kickoff workshop with Kaveri Precision", description: "Coordinate dates for Coimbatore Plant 1 sales team onboarding.", dueDays: -3, priority: "MEDIUM", status: "COMPLETED", progress: 100, dealKey: "deal_kaveri_won", projectKey: "proj_kaveri", customerKey: "kaveri_cust" },
  { title: "Collect GSTIN & billing address from Nilgiri Living", description: "Needed before finalizing draft training workshop invoice.", dueDays: 4, priority: "MEDIUM", status: "IN_PROGRESS", progress: 50, dealKey: "deal_nilgiri_qual", customerKey: "nilgiri_cust" },
  { title: "Call Malabar Organics about distributor catalogue", description: "Confirm SKU count for bulk pricing import template.", dueDays: 6, priority: "LOW", status: "PENDING", progress: 0, dealKey: "deal_malabar_qual", leadKey: "malabar_lead" },
  { title: "Complete WhatsApp UAT sign-off with Dakshin Freight", description: "Verify automated lead routing rules and close client review.", dueDays: 5, priority: "LOW", status: "IN_PROGRESS", progress: 70, dealKey: "deal_dakshin_won", projectKey: "proj_dakshin", customerKey: "dakshin_cust" },
];

export const DEMO_MEETING_SEEDS = [
  { title: "Kaveri Precision Post-Launch Check-in", dayOffset: -5, startHour: 11, durationMin: 45, isOnline: true, location: "Google Meet", status: "COMPLETED", type: "MEETING", description: "Reviewed initial user adoption and dashboard metrics with Plant 1 leads.", meetingNotes: "Sales team requested one extra report filter by product category.", dealKey: "deal_kaveri_won", customerKey: "kaveri_cust" },
  { title: "Dakshin Freight Billing Review Call", dayOffset: -2, startHour: 15, durationMin: 30, isOnline: true, location: "Phone Call", status: "COMPLETED", type: "CALL", description: "Confirmed receipt of 50% advance invoice payment and UAT schedule.", meetingNotes: "Finance team cleared ₹91,450 advance via UPI.", dealKey: "deal_dakshin_won", customerKey: "dakshin_cust" },
  { title: "SuryaGrid Renewables Solution Walkthrough", dayOffset: 0, startHour: 11, durationMin: 45, isOnline: true, location: "Google Meet", status: "SCHEDULED", type: "MEETING", description: "Live walkthrough of pipeline stages and site-visit scheduling.", dealKey: "deal_suryagrid_neg", leadKey: "suryagrid_lead" },
  { title: "Chola Auto Ancillaries Commercial Discussion", dayOffset: 0, startHour: 16, durationMin: 45, isOnline: false, location: "SIPCOT Phase II, Hosur Office", status: "SCHEDULED", type: "MEETING", description: "Finalize annual license tier and implementation milestones.", dealKey: "deal_chola_neg", leadKey: "chola_lead" },
  { title: "VayuCloud Legal & Security Follow-up", dayOffset: 3, startHour: 14, durationMin: 30, isOnline: true, location: "Zoom Meeting", status: "SCHEDULED", type: "FOLLOW_UP", description: "Address data residency and role-permission questions.", dealKey: "deal_vayucloud_prop", leadKey: "vayucloud_lead" },
  { title: "Tiruppur Looms Export Team Discovery", dayOffset: 7, startHour: 10, durationMin: 60, isOnline: false, location: "Avinashi Road Studio, Tiruppur", status: "SCHEDULED", type: "MEETING", description: "Understand buyer enquiry intake from trade shows and email.", dealKey: "deal_tiruppur_prop", leadKey: "tiruppur_lead" },
];

export const DEMO_NOTE_SEEDS = [
  { leadKey: "suryagrid_lead", isPinned: true, message: "Decision maker Prakash wants automated reminders for site-survey engineers before signing." },
  { leadKey: "chola_lead", isPinned: true, message: "Team currently tracks 180+ enquiries in spreadsheets; strong urgency to switch before Q2." },
  { leadKey: "vayucloud_lead", isPinned: false, message: "Requested side-by-side comparison of 10-user vs 20-user annual pricing slabs." },
  { leadKey: "tiruppur_lead", isPinned: false, message: "Trade show follow-ups need multi-currency notes for European knitwear buyers." },
  { leadKey: "nilgiri_lead", isPinned: false, message: "Prefers WhatsApp summary links alongside formal PDF quotations." },
  { leadKey: "kaveri_lead", isPinned: false, message: "Converted cleanly after Plant 1 pilot; very positive feedback on pipeline clarity." },
];

export const DEMO_QUOTATION_SEEDS = [
  {
    key: "qt_0001",
    quoteNumber: "QT-0001",
    leadKey: "tiruppur_lead",
    customerKey: "tiruppur_cust",
    dealKey: "deal_tiruppur_prop",
    client: "Tiruppur Looms & Knits",
    projectTitle: "Tiruppur Export Buyer CRM",
    projectDescription: "CRM workspace implementation with WhatsApp lead capture for export buyer enquiries.",
    customerPhone: "+91 98940 21904",
    industry: "Textiles",
    status: "DRAFT",
    quoteDaysAgo: -2,
    validDays: 14,
    discount: 0,
    items: [
      { itemKey: "crm_setup", quantity: 1 },
      { itemKey: "whatsapp_addon", quantity: 1 },
    ],
    notes: "Draft proposal prepared for buyer sample tracking workflow.",
  },
  {
    key: "qt_0002",
    quoteNumber: "QT-0002",
    leadKey: "suryagrid_lead",
    dealKey: "deal_suryagrid_neg",
    client: "SuryaGrid Renewables",
    projectTitle: "SuryaGrid Solar EPC Tracker",
    projectDescription: "Site-survey to commissioning workflow across two regional solar EPC branches.",
    customerPhone: "+91 98421 55102",
    industry: "Solar & Renewable",
    status: "SENT",
    quoteDaysAgo: -6,
    validDays: 12,
    discount: 10000,
    items: [
      { itemKey: "annual_sub", quantity: 2 },
      { itemKey: "crm_setup", quantity: 1 },
    ],
    notes: "Includes two regional sales branches and ₹10,000 multi-branch discount.",
  },
  {
    key: "qt_0003",
    quoteNumber: "QT-0003",
    leadKey: "vayucloud_lead",
    dealKey: "deal_vayucloud_prop",
    client: "VayuCloud Systems",
    projectTitle: "VayuCloud Inside Sales Expansion",
    projectDescription: "Annual 10-user team license plus two-day on-site sales team workshop.",
    customerPhone: "+91 90001 34789",
    industry: "SaaS / IT",
    status: "SENT", // Past validTill so API dynamically flags it EXPIRED
    quoteDaysAgo: -18,
    validDays: -4,
    discount: 0,
    items: [
      { itemKey: "annual_sub", quantity: 1 },
      { itemKey: "sales_training", quantity: 2 },
    ],
    notes: "Follow up to issue refreshed validity date if scope remains unchanged.",
  },
  {
    key: "qt_0004",
    quoteNumber: "QT-0004",
    leadKey: "kaveri_lead",
    customerKey: "kaveri_cust",
    dealKey: "deal_kaveri_won",
    client: "Kaveri Precision Components",
    projectTitle: "Kaveri Annual CRM Rollout",
    projectDescription: "Multi-plant CRM deployment, annual team license, and quarterly optimization retainer.",
    customerPhone: "+91 98430 11245",
    industry: "Manufacturing",
    status: "APPROVED",
    quoteDaysAgo: -20,
    validDays: 20,
    discount: 0,
    items: [
      { itemKey: "annual_sub", quantity: 1 },
      { itemKey: "crm_setup", quantity: 1 },
      { itemKey: "amc_retainer", quantity: 1 },
    ],
    notes: "Approved by procurement team. Proceeding to kickoff and billing.",
  },
  {
    key: "qt_0005",
    quoteNumber: "QT-0005",
    leadKey: "dakshin_lost_lead",
    dealKey: "deal_dakshin_lost",
    client: "Dakshin Freight Lines",
    projectTitle: "Dakshin Branch Training Add-On",
    projectDescription: "Optional on-site training workshop for regional branch hubs.",
    customerPhone: "+91 98401 77430",
    industry: "Logistics",
    status: "REJECTED",
    quoteDaysAgo: -24,
    validDays: -12,
    discount: 0,
    items: [
      { itemKey: "sales_training", quantity: 1 },
    ],
    notes: "Client deferred optional add-on to next fiscal year.",
  },
];

export const DEMO_INVOICE_SEEDS = [
  {
    key: "inv_1",
    seq: 1,
    customerKey: "kaveri_cust",
    companyKey: "kaveri",
    dealKey: "deal_kaveri_won",
    projectKey: "proj_kaveri",
    quotationKey: "qt_0004",
    invoiceDaysAgo: -18,
    dueDaysOffset: -3,
    status: "PAID",
    paymentTerms: "NET_15",
    notes: "Full payment received via NEFT. Thank you!",
    items: [
      { itemKey: "annual_sub", quantity: 1 },
      { itemKey: "crm_setup", quantity: 1 },
      { itemKey: "amc_retainer", quantity: 1 },
    ],
    payment: {
      mode: "FULL",
      method: "BANK_TRANSFER",
      daysAgo: -10,
      referencePrefix: "NEFT",
      referenceSuffix: "DEMO001",
      notes: "Full settlement for Kaveri Annual CRM Rollout (₹2,83,200).",
    },
  },
  {
    key: "inv_2",
    seq: 2,
    customerKey: "dakshin_cust",
    companyKey: "dakshin",
    dealKey: "deal_dakshin_won",
    projectKey: "proj_dakshin",
    invoiceDaysAgo: -12,
    dueDaysOffset: 3,
    status: "PARTIALLY_PAID",
    paymentTerms: "NET_15",
    notes: "50% advance received; balance due upon final UAT sign-off.",
    items: [
      { itemKey: "annual_sub", quantity: 1 },
      { itemKey: "whatsapp_addon", quantity: 1 },
    ],
    payment: {
      mode: "HALF",
      method: "UPI",
      daysAgo: -9,
      referencePrefix: "UPI",
      referenceSuffix: "DEMO002",
      notes: "Advance 50% milestone payment received (₹91,450).",
    },
  },
  {
    key: "inv_3",
    seq: 3,
    customerKey: "tiruppur_cust",
    companyKey: "tiruppur",
    dealKey: "deal_tiruppur_prop",
    invoiceDaysAgo: -3,
    dueDaysOffset: 12,
    status: "SENT",
    paymentTerms: "NET_15",
    notes: "Sent to accounts payable for scheduled payout.",
    items: [
      { itemKey: "crm_setup", quantity: 1 },
    ],
  },
  {
    key: "inv_4",
    seq: 4,
    customerKey: "malabar_cust",
    companyKey: "malabar",
    dealKey: "deal_malabar_qual",
    invoiceDaysAgo: -22,
    dueDaysOffset: -7,
    status: "OVERDUE",
    paymentTerms: "NET_15",
    notes: "Friendly payment reminder queued for follow-up call.",
    items: [
      { itemKey: "amc_retainer", quantity: 1 },
    ],
  },
  {
    key: "inv_5",
    seq: 5,
    customerKey: "nilgiri_cust",
    companyKey: "nilgiri",
    dealKey: "deal_nilgiri_qual",
    invoiceDaysAgo: 0,
    dueDaysOffset: 20,
    status: "DRAFT",
    paymentTerms: "NET_20",
    notes: "Draft invoice awaiting client GSTIN confirmation.",
    items: [
      { itemKey: "sales_training", quantity: 2 },
    ],
  },
];

export const DEMO_REVENUE_TARGET_MONTHLY = 600000;

export const DEMO_TIMELINE_SEEDS = [
  { action: "Lead Created", description: "Captured new inbound enquiry from SuryaGrid Renewables.", leadKey: "suryagrid_lead", companyKey: "suryagrid", daysAgo: -11 },
  { action: "Proposal Sent", description: "Sent quotation QT-0002 (₹3,59,900 incl. GST) to SuryaGrid Renewables for review.", leadKey: "suryagrid_lead", dealKey: "deal_suryagrid_neg", daysAgo: -6 },
  { action: "Deal Moved to Negotiation", description: "Chola EV Vendor Pipeline progressed to negotiation stage.", leadKey: "chola_lead", dealKey: "deal_chola_neg", daysAgo: -5 },
  { action: "Lead Converted", description: "Converted Kaveri Precision Components into an active customer account.", leadKey: "kaveri_lead", customerKey: "kaveri_cust", companyKey: "kaveri", daysAgo: -4 },
  { action: "Deal Won", description: "Closed Kaveri Annual CRM Rollout worth ₹2,40,000 (excl. GST).", dealKey: "deal_kaveri_won", projectKey: "proj_kaveri", customerKey: "kaveri_cust", daysAgo: -4 },
  { action: "Payment Recorded", description: "Received full bank transfer payment of ₹2,83,200 for Kaveri Precision invoice.", invoiceKey: "inv_1", projectKey: "proj_kaveri", customerKey: "kaveri_cust", daysAgo: -10 },
  { action: "Payment Recorded", description: "Received 50% advance payment of ₹91,450 via UPI from Dakshin Freight Lines.", invoiceKey: "inv_2", projectKey: "proj_dakshin", customerKey: "dakshin_cust", daysAgo: -9 },
  { action: "Invoice Created", description: "Prepared draft invoice of ₹59,000 (incl. IGST) for Nilgiri Living Interiors workshop.", invoiceKey: "inv_5", customerKey: "nilgiri_cust", daysAgo: 0 },
];

/**
 * Resolves catalog line items for a Quotation or Invoice seed.
 */
export function resolveCatalogItems(items) {
  return items.map((entry, idx) => {
    const preset = DEMO_CATALOG_ITEMS[entry.itemKey];
    if (!preset) {
      throw new Error(`Unknown demo catalog item key: ${entry.itemKey}`);
    }
    return {
      productId: null,
      name: preset.name,
      description: preset.description,
      quantity: entry.quantity,
      unit: preset.unit,
      unitPrice: preset.price,
      taxRate: preset.taxRate,
      sortOrder: idx,
    };
  });
}

/**
 * Computes consistent Quotation subtotal, discount, GST, and grand total.
 */
export function calculateQuotationTotals(resolvedItems, discount = 0) {
  const subtotal = resolvedItems.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
  const safeDiscount = Math.max(0, Math.min(subtotal, discount));
  const taxable = subtotal - safeDiscount;
  const tax = Math.round(taxable * 0.18);
  const total = taxable + tax;
  return { subtotal, discount: safeDiscount, taxable, tax, total };
}

/**
 * Canonical invoice number matching `web/lib/server/finance/invoice-helpers.ts`.
 */
export function formatDemoInvoiceNumber(prefix, year, seq) {
  return `${prefix}-${year}-${seq}`;
}
