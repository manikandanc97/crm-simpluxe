export const DEMO_WORKSPACE_FALLBACK_NAME = "Simpluxe Demo Workspace";

export function startOfDay(base: Date): Date {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(base: Date, days: number, hours = 10, minutes = 0): Date {
  const d = startOfDay(base);
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export function addMinutes(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * 60_000);
}

export function getCurrentMonthBounds(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

export const DEMO_COMPANY_SEEDS = [
  { key: "kaveri", name: "Kaveri Precision Components", industry: "Manufacturing", website: "https://kaveriprecision.example.in", email: "procurement@kaveriprecision.example.in", phone: "+91 422 401 2310", address: "Plot 28, SIDCO Industrial Estate, Coimbatore, Tamil Nadu 641021", state: "Tamil Nadu", notes: "CNC-machined automotive & pump components supplier with two plants." },
  { key: "tiruppur", name: "Tiruppur Looms & Knits", industry: "Textiles", website: "https://tiruppurlooms.example.in", email: "sales@tiruppurlooms.example.in", phone: "+91 421 248 5520", address: "72, Avinashi Road, Tiruppur, Tamil Nadu 641602", state: "Tamil Nadu", notes: "Export-focused knitwear manufacturer expanding domestic B2B orders." },
  { key: "suryagrid", name: "SuryaGrid Renewables", industry: "Solar & Renewable", website: "https://suryagrid.example.in", email: "projects@suryagrid.example.in", phone: "+91 452 253 8841", address: "9, Bypass Road, Arasaradi, Madurai, Tamil Nadu 625016", state: "Tamil Nadu", notes: "Commercial rooftop solar EPC serving schools, mills, and warehouses." },
  { key: "dakshin", name: "Dakshin Freight Lines", industry: "Logistics", website: "https://dakshinfreight.example.in", email: "ops@dakshinfreight.example.in", phone: "+91 44 2642 7190", address: "45, Mount Poonamallee Road, Guindy, Chennai, Tamil Nadu 600032", state: "Tamil Nadu", notes: "Regional cold-chain and FTL logistics operator across South India." },
  { key: "nilgiri", name: "Nilgiri Living Interiors", industry: "Interior Design", website: "https://nilgiriliving.example.in", email: "studio@nilgiriliving.example.in", phone: "+91 80 4123 6670", address: "118, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038", state: "Karnataka", notes: "Boutique turnkey commercial and residential interior studio." },
  { key: "vayucloud", name: "VayuCloud Systems", industry: "SaaS / IT", website: "https://vayucloud.example.in", email: "partners@vayucloud.example.in", phone: "+91 40 6712 4405", address: "Floor 6, Cyber Pearl Annex, HITEC City, Hyderabad, Telangana 500081", state: "Telangana", notes: "Mid-market HR & payroll SaaS firm growing inside-sales velocity." },
  { key: "malabar", name: "Malabar Spice & Organics", industry: "Food & Organic", website: "https://malabarorganics.example.in", email: "orders@malabarorganics.example.in", phone: "+91 484 235 9012", address: "22, MG Road, Ernakulam, Kochi, Kerala 682016", state: "Kerala", notes: "Organic spice & cold-pressed oil distributor supplying retail chains." },
  { key: "chola", name: "Chola Auto Ancillaries", industry: "Automotive", website: "https://cholaauto.example.in", email: "supply@cholaauto.example.in", phone: "+91 4344 276 318", address: "SIPCOT Phase II, Hosur, Tamil Nadu 635109", state: "Tamil Nadu", notes: "Tier-2 precision bracket and fastener vendor for EV two-wheelers." },
] as const;

export const DEMO_PRODUCT_SEEDS = [
  { key: "crm_setup", sku: "SMP-CRM-101", name: "CRM Workspace Implementation", description: "Full setup, pipeline mapping, data migration, and admin onboarding (GST 18%).", price: 75000 },
  { key: "annual_sub", sku: "SMP-SUB-201", name: "Annual CRM Team License (10 Users)", description: "12-month SaaS subscription with priority email support (GST 18%).", price: 120000 },
  { key: "whatsapp_addon", sku: "SMP-WA-301", name: "WhatsApp Lead Capture Integration", description: "Automated enquiry routing and follow-up templates setup (GST 18%).", price: 35000 },
  { key: "sales_training", sku: "SMP-TRN-401", name: "On-Site Sales Team Training Workshop", description: "Two-day hands-on pipeline hygiene & forecasting workshop (GST 18%).", price: 25000 },
  { key: "amc_retainer", sku: "SMP-AMC-501", name: "Quarterly Support & Optimization Retainer", description: "Custom report tuning, workflow reviews, and quarterly audits (GST 18%).", price: 45000 },
] as const;

export const DEMO_CUSTOMER_SEEDS = [
  { key: "kaveri_cust", companyKey: "kaveri", name: "Raghavan Subramanian", email: "raghavan@kaveriprecision.example.in", status: "PREMIUM" as const, revenue: 285000, lastContactDays: -2 },
  { key: "dakshin_cust", companyKey: "dakshin", name: "Meenakshi Sundaram", email: "meenakshi@dakshinfreight.example.in", status: "PREMIUM" as const, revenue: 195000, lastContactDays: -4 },
  { key: "tiruppur_cust", companyKey: "tiruppur", name: "Karthikeyan Palanisamy", email: "karthik@tiruppurlooms.example.in", status: "ACTIVE" as const, revenue: 142000, lastContactDays: -6 },
  { key: "malabar_cust", companyKey: "malabar", name: "Ananya Menon", email: "ananya@malabarorganics.example.in", status: "ACTIVE" as const, revenue: 98000, lastContactDays: -9 },
  { key: "nilgiri_cust", companyKey: "nilgiri", name: "Vikramaditya Rao", email: "vikram@nilgiriliving.example.in", status: "ACTIVE" as const, revenue: 64000, lastContactDays: -12 },
] as const;

export const DEMO_LEAD_SEEDS = [
  { key: "suryagrid_lead", companyKey: "suryagrid", name: "Prakash Natarajan", email: "prakash@suryagrid.example.in", phone: "+91 98421 55102", source: "Website", stage: "PROPOSAL_SENT" as const, priority: "HIGH" as const, value: 320000, closeDays: 8, tags: ["Solar", "Hot Lead", "Multi-Branch"] },
  { key: "chola_lead", companyKey: "chola", name: "Senthil Murugan", email: "senthil@cholaauto.example.in", phone: "+91 94430 88214", source: "Referral", stage: "CONTACTED" as const, priority: "HIGH" as const, value: 450000, closeDays: 14, tags: ["Automotive", "Hot Lead", "Enterprise"] },
  { key: "vayucloud_lead", companyKey: "vayucloud", name: "Divya Krishnan", email: "divya@vayucloud.example.in", phone: "+91 90001 34789", source: "LinkedIn", stage: "PROPOSAL_SENT" as const, priority: "HIGH" as const, value: 240000, closeDays: 5, tags: ["SaaS", "Fast Track"] },
  { key: "tiruppur_lead", companyKey: "tiruppur", name: "Suresh Babu", email: "suresh@tiruppurlooms.example.in", phone: "+91 98940 21904", source: "Trade Show", stage: "NEW" as const, priority: "MEDIUM" as const, value: 115000, closeDays: 21, tags: ["Textiles", "Export"] },
  { key: "nilgiri_lead", companyKey: "nilgiri", name: "Neha Deshmukh", email: "neha@nilgiriliving.example.in", phone: "+91 99002 66418", source: "Instagram", stage: "CONTACTED" as const, priority: "MEDIUM" as const, value: 95000, closeDays: 16, tags: ["Interiors", "Studio"] },
  { key: "malabar_lead", companyKey: "malabar", name: "Arjun Nair", email: "arjun@malabarorganics.example.in", phone: "+91 94471 50321", source: "Direct", stage: "NEW" as const, priority: "LOW" as const, value: 68000, closeDays: 28, tags: ["Organic", "Retail"] },
  { key: "kaveri_lead", companyKey: "kaveri", name: "Raghavan Subramanian", email: "raghavan@kaveriprecision.example.in", phone: "+91 98430 11245", source: "Referral", stage: "WON" as const, priority: "HIGH" as const, value: 285000, closeDays: -4, customerKey: "kaveri_cust", isConverted: true, tags: ["Manufacturing", "Converted"] },
  { key: "dakshin_lost_lead", companyKey: "dakshin", name: "Balaji Venkataraman", email: "balaji@dakshinfreight.example.in", phone: "+91 98401 77430", source: "Cold Call", stage: "LOST" as const, priority: "LOW" as const, value: 82000, closeDays: -10, tags: ["Logistics", "Budget Deferred"] },
] as Array<{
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
  customerKey?: string;
  isConverted?: boolean;
  tags: string[];
}>;

export const DEMO_DEAL_SEEDS = [
  { key: "deal_kaveri_won", name: "Kaveri Annual CRM Rollout", companyKey: "kaveri", customerKey: "kaveri_cust", leadKey: "kaveri_lead", value: 285000, stage: "WON" as const, probability: 100, closeDays: -4, status: "WON", source: "Referral", description: "Multi-plant CRM deployment with ERP lead sync and team onboarding." },
  { key: "deal_dakshin_won", name: "Dakshin Fleet Sales Desk", companyKey: "dakshin", customerKey: "dakshin_cust", value: 195000, stage: "WON" as const, probability: 100, closeDays: -8, status: "WON", source: "Direct", description: "Centralized enquiry desk and contract renewal tracking." },
  { key: "deal_chola_neg", name: "Chola EV Vendor Pipeline", companyKey: "chola", leadKey: "chola_lead", value: 450000, stage: "NEGOTIATION" as const, probability: 75, closeDays: 6, status: "OPEN", source: "Referral", description: "Enterprise CRM setup with 25 seats and quotation automation." },
  { key: "deal_suryagrid_neg", name: "SuryaGrid Solar EPC Tracker", companyKey: "suryagrid", leadKey: "suryagrid_lead", value: 320000, stage: "NEGOTIATION" as const, probability: 80, closeDays: 3, status: "OPEN", source: "Website", description: "Site-survey to commissioning workflow and GST invoicing." },
  { key: "deal_vayucloud_prop", name: "VayuCloud Inside Sales Expansion", companyKey: "vayucloud", leadKey: "vayucloud_lead", value: 240000, stage: "PROPOSAL" as const, probability: 60, closeDays: -2, status: "OPEN", source: "LinkedIn", description: "Annual license upgrade with WhatsApp lead routing." },
  { key: "deal_tiruppur_prop", name: "Tiruppur Export Buyer CRM", companyKey: "tiruppur", customerKey: "tiruppur_cust", leadKey: "tiruppur_lead", value: 142000, stage: "PROPOSAL" as const, probability: 55, closeDays: 10, status: "OPEN", source: "Trade Show", description: "Sample follow-ups and seasonal buyer quote management." },
  { key: "deal_nilgiri_qual", name: "Nilgiri Studio Client Portal", companyKey: "nilgiri", customerKey: "nilgiri_cust", leadKey: "nilgiri_lead", value: 95000, stage: "PROPOSAL" as const, probability: 40, closeDays: 15, status: "OPEN", source: "Instagram", description: "Turnkey interior project milestones and client approvals." },
  { key: "deal_malabar_qual", name: "Malabar Distributor Ordering", companyKey: "malabar", customerKey: "malabar_cust", leadKey: "malabar_lead", value: 68000, stage: "PROPOSAL" as const, probability: 35, closeDays: -1, status: "OPEN", source: "Direct", description: "Regional distributor follow-up cadence and repeat order reminders." },
  { key: "deal_kaveri_new", name: "Kaveri Quarterly Retainer Add-On", companyKey: "kaveri", customerKey: "kaveri_cust", value: 45000, stage: "PROPOSAL" as const, probability: 25, closeDays: 22, status: "OPEN", source: "Referral", description: "Dedicated report tuning and workflow review retainer." },
  { key: "deal_dakshin_lost", name: "Dakshin Branch SMS Pack", companyKey: "dakshin", leadKey: "dakshin_lost_lead", value: 25000, stage: "LOST" as const, probability: 0, closeDays: -10, status: "LOST", lostReason: "Deferred to next financial year due to fleet budget reprioritization.", source: "Cold Call", description: "Optional SMS alert add-on for regional branch hubs." },
] as Array<{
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
}>;

export const DEMO_TASK_SEEDS = [
  { title: "Send revised GST breakup to Chola Auto Ancillaries", description: "Include 25-user annual license slab discount and implementation timeline.", dueDays: -2, priority: "HIGH" as const, status: "OVERDUE" as const, progress: 40, dealKey: "deal_chola_neg", leadKey: "chola_lead" },
  { title: "Confirm rooftop EPC workflow demo with SuryaGrid", description: "Share meeting link and prepare sample site-survey checklist.", dueDays: 0, priority: "HIGH" as const, status: "IN_PROGRESS" as const, progress: 60, dealKey: "deal_suryagrid_neg", leadKey: "suryagrid_lead" },
  { title: "Follow up on VayuCloud proposal review", description: "Check with Divya regarding legal approval on annual SLA clauses.", dueDays: -1, priority: "HIGH" as const, status: "OVERDUE" as const, progress: 20, dealKey: "deal_vayucloud_prop", leadKey: "vayucloud_lead" },
  { title: "Prepare export sample tracker for Tiruppur Looms", description: "Map buyer follow-up stages and seasonal reorder alerts.", dueDays: 2, priority: "MEDIUM" as const, status: "PENDING" as const, progress: 0, dealKey: "deal_tiruppur_prop", leadKey: "tiruppur_lead" },
  { title: "Schedule kickoff workshop with Kaveri Precision", description: "Coordinate dates for Coimbatore Plant 1 sales team onboarding.", dueDays: -3, priority: "MEDIUM" as const, status: "COMPLETED" as const, progress: 100, dealKey: "deal_kaveri_won", customerKey: "kaveri_cust" },
  { title: "Collect GSTIN & billing address from Nilgiri Living", description: "Needed before generating next phase milestone invoice.", dueDays: 4, priority: "MEDIUM" as const, status: "IN_PROGRESS" as const, progress: 50, dealKey: "deal_nilgiri_qual", customerKey: "nilgiri_cust" },
  { title: "Call Malabar Organics about distributor catalogue", description: "Confirm SKU count for bulk pricing import template.", dueDays: 6, priority: "LOW" as const, status: "PENDING" as const, progress: 0, dealKey: "deal_malabar_qual", leadKey: "malabar_lead" },
  { title: "Send quarterly usage summary to Dakshin Freight", description: "Highlight team follow-up turnaround time improvements.", dueDays: 10, priority: "LOW" as const, status: "PENDING" as const, progress: 0, dealKey: "deal_dakshin_won", customerKey: "dakshin_cust" },
] as Array<{
  title: string;
  description: string;
  dueDays: number;
  priority: "LOW" | "MEDIUM" | "HIGH";
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE";
  progress: number;
  dealKey?: string;
  leadKey?: string;
  customerKey?: string;
}>;

export const DEMO_MEETING_SEEDS = [
  { title: "Kaveri Precision Post-Launch Check-in", dayOffset: -5, startHour: 11, durationMin: 45, isOnline: true, location: "Google Meet", status: "COMPLETED", type: "MEETING" as const, description: "Reviewed initial user adoption and dashboard metrics with Plant 1 leads.", meetingNotes: "Sales team requested one extra report filter by product category.", dealKey: "deal_kaveri_won", customerKey: "kaveri_cust" },
  { title: "Dakshin Freight Billing Review Call", dayOffset: -2, startHour: 15, durationMin: 30, isOnline: true, location: "Phone Call", status: "COMPLETED", type: "CALL" as const, description: "Confirmed receipt of invoice and discussed Q1 renewal plan.", meetingNotes: "Finance team cleared full payment via NEFT.", dealKey: "deal_dakshin_won", customerKey: "dakshin_cust" },
  { title: "SuryaGrid Renewables Solution Walkthrough", dayOffset: 0, startHour: 11, durationMin: 45, isOnline: true, location: "Google Meet", status: "SCHEDULED", type: "MEETING" as const, description: "Live walkthrough of pipeline stages and site-visit scheduling.", dealKey: "deal_suryagrid_neg", leadKey: "suryagrid_lead" },
  { title: "Chola Auto Ancillaries Commercial Discussion", dayOffset: 0, startHour: 16, durationMin: 45, isOnline: false, location: "SIPCOT Phase II, Hosur Office", status: "SCHEDULED", type: "MEETING" as const, description: "Finalize annual license tier and implementation milestones.", dealKey: "deal_chola_neg", leadKey: "chola_lead" },
  { title: "VayuCloud Legal & Security Follow-up", dayOffset: 3, startHour: 14, durationMin: 30, isOnline: true, location: "Zoom Meeting", status: "SCHEDULED", type: "FOLLOW_UP" as const, description: "Address data residency and role-permission questions.", dealKey: "deal_vayucloud_prop", leadKey: "vayucloud_lead" },
  { title: "Tiruppur Looms Export Team Discovery", dayOffset: 7, startHour: 10, durationMin: 60, isOnline: false, location: "Avinashi Road Studio, Tiruppur", status: "SCHEDULED", type: "MEETING" as const, description: "Understand buyer enquiry intake from trade shows and email.", dealKey: "deal_tiruppur_prop", leadKey: "tiruppur_lead" },
] as Array<{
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
}>;

export const DEMO_NOTE_SEEDS = [
  { leadKey: "suryagrid_lead", isPinned: true, message: "Decision maker Prakash wants automated reminders for site-survey engineers before signing." },
  { leadKey: "chola_lead", isPinned: true, message: "Team currently tracks 180+ enquiries in spreadsheets; strong urgency to switch before Q2." },
  { leadKey: "vayucloud_lead", isPinned: false, message: "Requested side-by-side comparison of 10-user vs 20-user annual pricing slabs." },
  { leadKey: "tiruppur_lead", isPinned: false, message: "Trade show follow-ups need multi-currency notes for European knitwear buyers." },
  { leadKey: "nilgiri_lead", isPinned: false, message: "Prefers WhatsApp summary links alongside formal PDF quotations." },
  { leadKey: "kaveri_lead", isPinned: false, message: "Converted cleanly after Plant 1 pilot; very positive feedback on pipeline clarity." },
] as const;

export const DEMO_TIMELINE_SEEDS = [
  { action: "Lead Created", description: "Captured new inbound enquiry from SuryaGrid Renewables.", leadKey: "suryagrid_lead", companyKey: "suryagrid", daysAgo: -11 },
  { action: "Proposal Sent", description: "Sent quotation QT-0002 to SuryaGrid Renewables for review.", leadKey: "suryagrid_lead", dealKey: "deal_suryagrid_neg", daysAgo: -6 },
  { action: "Deal Moved to Negotiation", description: "Chola EV Vendor Pipeline progressed to negotiation stage.", leadKey: "chola_lead", dealKey: "deal_chola_neg", daysAgo: -5 },
  { action: "Lead Converted", description: "Converted Kaveri Precision Components into an active customer account.", leadKey: "kaveri_lead", customerKey: "kaveri_cust", companyKey: "kaveri", daysAgo: -4 },
  { action: "Deal Won", description: "Closed Kaveri Annual CRM Rollout worth ₹2,85,000.", dealKey: "deal_kaveri_won", customerKey: "kaveri_cust", daysAgo: -4 },
  { action: "Payment Recorded", description: "Received full bank transfer payment for Kaveri Precision invoice.", invoiceKey: "inv_1", customerKey: "kaveri_cust", daysAgo: -10 },
  { action: "Payment Recorded", description: "Received 50% advance payment via UPI from Dakshin Freight Lines.", invoiceKey: "inv_2", customerKey: "dakshin_cust", daysAgo: -9 },
  { action: "Invoice Created", description: "Prepared draft invoice for Nilgiri Living Interiors training workshop.", invoiceKey: "inv_5", customerKey: "nilgiri_cust", daysAgo: 0 },
] as Array<{
  action: string;
  description: string;
  leadKey?: string;
  dealKey?: string;
  customerKey?: string;
  companyKey?: string;
  invoiceKey?: string;
  daysAgo: number;
}>;
