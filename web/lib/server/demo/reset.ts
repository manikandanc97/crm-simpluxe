import { encryptField, encryptWithHash } from "@/lib/server/encryption";
import { DEMO_CONFIG_KEY, DEMO_TENANT_SLUG } from "@/lib/server/demo/config";
import { calculateInvoiceTotals } from "@/lib/server/finance/invoice-calculation";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const DEMO_WORKSPACE_FALLBACK_NAME = "Simpluxe Demo Workspace";

function startOfDay(base: Date): Date {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(base: Date, days: number, hours = 10, minutes = 0): Date {
  const d = startOfDay(base);
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

function addMinutes(base: Date, minutes: number): Date {
  return new Date(base.getTime() + minutes * 60_000);
}

function getCurrentMonthBounds(now: Date) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

export interface DemoResetResult {
  tenantSlug: string;
  deletedCounts: Record<string, number>;
  createdCounts: Record<string, number>;
  resetAt: string;
}

/**
 * Strictly tenant-scoped, transactional, concurrency-safe manual reset of the
 * isolated `simpluxe-demo` workspace CRM dataset.
 *
 * Preserves:
 * - Tenant, Role, RolePermission, User, TenantUser, TenantInvoiceSettings
 * - DemoAccountConfig, DemoManagementAuditLog
 *
 * Restores the exact original fictional dataset audited from `prisma/seed-demo-data.mjs`.
 */
export async function resetDemoWorkspaceData(params: {
  demoUserId: string;
  demoTenantId: string;
  actorUserId: string;
}): Promise<DemoResetResult> {
  // 1. Verify strict isolation before acquiring lock
  const tenant = await prisma.tenant.findUnique({
    where: { id: params.demoTenantId },
    select: { id: true, slug: true, name: true, isPlatformTenant: true, currency: true },
  });

  if (!tenant || tenant.slug !== DEMO_TENANT_SLUG || tenant.isPlatformTenant) {
    throw new ApiError(
      403,
      "Safety check failed: demo reset is strictly restricted to the isolated demo tenant.",
      "DEMO_ISOLATION_VIOLATION"
    );
  }

  const demoUser = await prisma.user.findUnique({
    where: { id: params.demoUserId },
    select: { id: true, isSuperAdmin: true },
  });

  if (!demoUser || demoUser.isSuperAdmin || demoUser.id === params.actorUserId) {
    throw new ApiError(
      403,
      "Safety check failed: target demo user cannot be a Super Admin or owner account.",
      "DEMO_ISOLATION_VIOLATION"
    );
  }

  // 2. Atomic concurrency lock (blocks overlapping reset requests across instances)
  const lockAcquired = await prisma.demoAccountConfig.updateMany({
    where: {
      key: DEMO_CONFIG_KEY,
      tenantId: tenant.id,
      userId: demoUser.id,
      resetInProgress: false,
    },
    data: {
      resetInProgress: true,
    },
  });

  if (lockAcquired.count === 0) {
    throw new ApiError(
      409,
      "A demo workspace reset is already in progress. Please wait until it completes.",
      "RESET_IN_PROGRESS"
    );
  }

  const now = new Date();
  const currentYear = now.getFullYear();

  try {
    const { deletedCounts, createdCounts } = await prisma.$transaction(
      async (tx) => {
        // Cross-instance Postgres advisory lock scoped to this transaction
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('simpluxe-demo-reset'))`;

        const tenantId = tenant.id;
        const ownerUserId = demoUser.id;

        // Re-verify tenant inside transaction before any DELETE
        const verifiedTenant = await tx.tenant.findUnique({
          where: { id: tenantId },
          select: { slug: true, isPlatformTenant: true },
        });
        if (!verifiedTenant || verifiedTenant.slug !== DEMO_TENANT_SLUG || verifiedTenant.isPlatformTenant) {
          throw new ApiError(403, "Demo tenant verification failed inside transaction.", "DEMO_ISOLATION_VIOLATION");
        }

        // Scoped delete of CRM records (strictly filtered by tenantId)
        const delPayments = await tx.payment.deleteMany({ where: { tenantId } });
        const delInvoiceItems = await tx.invoiceItem.deleteMany({ where: { invoice: { tenantId } } });
        const delTimeline = await tx.timelineEvent.deleteMany({ where: { tenantId } });
        const delNotes = await tx.note.deleteMany({ where: { tenantId } });
        const delAttachments = await tx.attachment.deleteMany({ where: { tenantId } });
        const delNotifications = await tx.notification.deleteMany({ where: { tenantId } });
        const delTasks = await tx.task.deleteMany({ where: { tenantId } });
        const delMeetings = await tx.meeting.deleteMany({ where: { tenantId } });
        const delInvoices = await tx.invoice.deleteMany({ where: { tenantId } });
        const delQuotations = await tx.quotation.deleteMany({ where: { tenantId } });
        const delDeals = await tx.deal.deleteMany({ where: { tenantId } });
        const delLeads = await tx.lead.deleteMany({ where: { tenantId } });
        const delCustomers = await tx.customer.deleteMany({ where: { tenantId } });
        const delCompanies = await tx.company.deleteMany({ where: { tenantId } });
        const delProducts = await tx.product.deleteMany({ where: { tenantId } });
        const delRevenueTargets = await tx.revenueTarget.deleteMany({ where: { tenantId } });
        const delInvoiceCounters = await tx.invoiceCounter.deleteMany({ where: { tenantId } });

        const deleted: Record<string, number> = {
          Payment: delPayments.count,
          InvoiceItem: delInvoiceItems.count,
          TimelineEvent: delTimeline.count,
          Note: delNotes.count,
          Attachment: delAttachments.count,
          Notification: delNotifications.count,
          Task: delTasks.count,
          Meeting: delMeetings.count,
          Invoice: delInvoices.count,
          Quotation: delQuotations.count,
          Deal: delDeals.count,
          Lead: delLeads.count,
          Customer: delCustomers.count,
          Company: delCompanies.count,
          Product: delProducts.count,
          RevenueTarget: delRevenueTargets.count,
          InvoiceCounter: delInvoiceCounters.count,
        };

        // Ensure TenantInvoiceSettings exists with demo defaults
        const existingSettings = await tx.tenantInvoiceSettings.findUnique({ where: { tenantId } });
        const invoicePrefix = existingSettings?.invoicePrefix?.trim() || "INV";
        const fyStartYear = now.getMonth() >= 3 ? currentYear : currentYear - 1;
        const financialYear = `${fyStartYear}-${fyStartYear + 1}`;
        const orgState = (existingSettings?.state || "Tamil Nadu").trim().toLowerCase();

        const orgBillingSnapshot = {
          legalName: existingSettings?.legalName || tenant.name || DEMO_WORKSPACE_FALLBACK_NAME,
          gstin: existingSettings?.gstin || "33DEMO0000A1Z5",
          pan: existingSettings?.pan || "DEMO0000A",
          address: existingSettings?.billingAddress || "14, Anna Salai, Teynampet (Demo Address)",
          city: existingSettings?.city || "Chennai",
          state: existingSettings?.state || "Tamil Nadu",
          postalCode: existingSettings?.postalCode || "600018",
          bankName: existingSettings?.bankName || "Demo Commercial Bank",
          accountNumber: existingSettings?.accountNumber || "00001234567890",
          ifscCode: existingSettings?.ifscCode || "DEMO0000101",
          upiId: existingSettings?.upiId || "simpluxedemo@upi",
        };

        if (!existingSettings) {
          await tx.tenantInvoiceSettings.create({
            data: {
              tenantId,
              legalName: tenant.name || DEMO_WORKSPACE_FALLBACK_NAME,
              invoicePrefix,
              nextInvoiceNumber: 1,
              financialYear,
              gstin: "33DEMO0000A1Z5",
              pan: "DEMO0000A",
              billingAddress: "14, Anna Salai, Teynampet (Demo Address)",
              city: "Chennai",
              state: "Tamil Nadu",
              postalCode: "600018",
              country: "India",
              bankName: "Demo Commercial Bank",
              accountNumber: "00001234567890",
              ifscCode: "DEMO0000101",
              accountHolderName: tenant.name || DEMO_WORKSPACE_FALLBACK_NAME,
              upiId: "simpluxedemo@upi",
              taxType: "GST",
              defaultTaxRate: 18.0,
              defaultNotes: "Thank you for doing business with Simpluxe Demo Workspace.",
              defaultTerms: "Payment is due within 15 days of invoice date. (Sample demo terms)",
            },
          });
        }

        // Companies (8)
        const companySeeds = [
          { key: "kaveri", name: "Kaveri Precision Components", industry: "Manufacturing", website: "https://kaveriprecision.example.in", email: "procurement@kaveriprecision.example.in", phone: "+91 422 401 2310", address: "Plot 28, SIDCO Industrial Estate, Coimbatore, Tamil Nadu 641021", state: "Tamil Nadu", notes: "CNC-machined automotive & pump components supplier with two plants." },
          { key: "tiruppur", name: "Tiruppur Looms & Knits", industry: "Textiles", website: "https://tiruppurlooms.example.in", email: "sales@tiruppurlooms.example.in", phone: "+91 421 248 5520", address: "72, Avinashi Road, Tiruppur, Tamil Nadu 641602", state: "Tamil Nadu", notes: "Export-focused knitwear manufacturer expanding domestic B2B orders." },
          { key: "suryagrid", name: "SuryaGrid Renewables", industry: "Solar & Renewable", website: "https://suryagrid.example.in", email: "projects@suryagrid.example.in", phone: "+91 452 253 8841", address: "9, Bypass Road, Arasaradi, Madurai, Tamil Nadu 625016", state: "Tamil Nadu", notes: "Commercial rooftop solar EPC serving schools, mills, and warehouses." },
          { key: "dakshin", name: "Dakshin Freight Lines", industry: "Logistics", website: "https://dakshinfreight.example.in", email: "ops@dakshinfreight.example.in", phone: "+91 44 2642 7190", address: "45, Mount Poonamallee Road, Guindy, Chennai, Tamil Nadu 600032", state: "Tamil Nadu", notes: "Regional cold-chain and FTL logistics operator across South India." },
          { key: "nilgiri", name: "Nilgiri Living Interiors", industry: "Interior Design", website: "https://nilgiriliving.example.in", email: "studio@nilgiriliving.example.in", phone: "+91 80 4123 6670", address: "118, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038", state: "Karnataka", notes: "Boutique turnkey commercial and residential interior studio." },
          { key: "vayucloud", name: "VayuCloud Systems", industry: "SaaS / IT", website: "https://vayucloud.example.in", email: "partners@vayucloud.example.in", phone: "+91 40 6712 4405", address: "Floor 6, Cyber Pearl Annex, HITEC City, Hyderabad, Telangana 500081", state: "Telangana", notes: "Mid-market HR & payroll SaaS firm growing inside-sales velocity." },
          { key: "malabar", name: "Malabar Spice & Organics", industry: "Food & Organic", website: "https://malabarorganics.example.in", email: "orders@malabarorganics.example.in", phone: "+91 484 235 9012", address: "22, MG Road, Ernakulam, Kochi, Kerala 682016", state: "Kerala", notes: "Organic spice & cold-pressed oil distributor supplying retail chains." },
          { key: "chola", name: "Chola Auto Ancillaries", industry: "Automotive", website: "https://cholaauto.example.in", email: "supply@cholaauto.example.in", phone: "+91 4344 276 318", address: "SIPCOT Phase II, Hosur, Tamil Nadu 635109", state: "Tamil Nadu", notes: "Tier-2 precision bracket and fastener vendor for EV two-wheelers." },
        ];

        const companiesByKey: Record<string, { id: string; plainName: string; state: string; address: string }> = {};
        for (const c of companySeeds) {
          const { encrypted: encName, hash: nameHash } = encryptWithHash(c.name);
          const created = await tx.company.create({
            data: {
              tenantId,
              ownerId: ownerUserId,
              name: encName ?? c.name,
              nameHash,
              industry: c.industry,
              website: c.website,
              email: encryptField(c.email),
              phone: encryptField(c.phone),
              address: encryptField(c.address),
              notes: encryptField(c.notes),
              status: "ACTIVE",
            },
          });
          companiesByKey[c.key] = { id: created.id, plainName: c.name, state: c.state, address: c.address };
        }

        // Products (5)
        const productSeeds = [
          { key: "crm_setup", sku: "SMP-CRM-101", name: "CRM Workspace Implementation", description: "Full setup, pipeline mapping, data migration, and admin onboarding (GST 18%).", price: 75000 },
          { key: "annual_sub", sku: "SMP-SUB-201", name: "Annual CRM Team License (10 Users)", description: "12-month SaaS subscription with priority email support (GST 18%).", price: 120000 },
          { key: "whatsapp_addon", sku: "SMP-WA-301", name: "WhatsApp Lead Capture Integration", description: "Automated enquiry routing and follow-up templates setup (GST 18%).", price: 35000 },
          { key: "sales_training", sku: "SMP-TRN-401", name: "On-Site Sales Team Training Workshop", description: "Two-day hands-on pipeline hygiene & forecasting workshop (GST 18%).", price: 25000 },
          { key: "amc_retainer", sku: "SMP-AMC-501", name: "Quarterly Support & Optimization Retainer", description: "Custom report tuning, workflow reviews, and quarterly audits (GST 18%).", price: 45000 },
        ];

        const productsByKey: Record<string, { id: string; name: string }> = {};
        for (const p of productSeeds) {
          const created = await tx.product.create({
            data: { tenantId, sku: p.sku, name: p.name, description: p.description, price: p.price, isActive: true },
          });
          productsByKey[p.key] = { id: created.id, name: created.name };
        }

        // Customers (5)
        const customerSeeds = [
          { key: "kaveri_cust", companyKey: "kaveri", name: "Raghavan Subramanian", email: "raghavan@kaveriprecision.example.in", status: "PREMIUM" as const, revenue: 285000, lastContactDays: -2 },
          { key: "dakshin_cust", companyKey: "dakshin", name: "Meenakshi Sundaram", email: "meenakshi@dakshinfreight.example.in", status: "PREMIUM" as const, revenue: 195000, lastContactDays: -4 },
          { key: "tiruppur_cust", companyKey: "tiruppur", name: "Karthikeyan Palanisamy", email: "karthik@tiruppurlooms.example.in", status: "ACTIVE" as const, revenue: 142000, lastContactDays: -6 },
          { key: "malabar_cust", companyKey: "malabar", name: "Ananya Menon", email: "ananya@malabarorganics.example.in", status: "ACTIVE" as const, revenue: 98000, lastContactDays: -9 },
          { key: "nilgiri_cust", companyKey: "nilgiri", name: "Vikramaditya Rao", email: "vikram@nilgiriliving.example.in", status: "ACTIVE" as const, revenue: 64000, lastContactDays: -12 },
        ];

        const customersByKey: Record<string, { id: string; plainName: string; plainEmail: string }> = {};
        for (const c of customerSeeds) {
          const company = companiesByKey[c.companyKey];
          const { encrypted: encEmail, hash: emailHash } = encryptWithHash(c.email);
          const created = await tx.customer.create({
            data: {
              tenantId,
              assignedToId: ownerUserId,
              companyId: company.id,
              name: encryptField(c.name) ?? c.name,
              company: encryptField(company.plainName) ?? company.plainName,
              email: encEmail,
              emailHash,
              status: c.status,
              revenue: c.revenue,
              lastContactAt: addDays(now, c.lastContactDays, 15, 0),
            },
          });
          customersByKey[c.key] = { id: created.id, plainName: c.name, plainEmail: c.email };
        }

        // Leads (8)
        const leadSeeds = [
          { key: "suryagrid_lead", companyKey: "suryagrid", name: "Prakash Natarajan", email: "prakash@suryagrid.example.in", phone: "+91 98421 55102", source: "Website", stage: "PROPOSAL_SENT" as const, priority: "HIGH" as const, value: 320000, closeDays: 8, tags: ["Solar", "Hot Lead", "Multi-Branch"] },
          { key: "chola_lead", companyKey: "chola", name: "Senthil Murugan", email: "senthil@cholaauto.example.in", phone: "+91 94430 88214", source: "Referral", stage: "CONTACTED" as const, priority: "HIGH" as const, value: 450000, closeDays: 14, tags: ["Automotive", "Hot Lead", "Enterprise"] },
          { key: "vayucloud_lead", companyKey: "vayucloud", name: "Divya Krishnan", email: "divya@vayucloud.example.in", phone: "+91 90001 34789", source: "LinkedIn", stage: "PROPOSAL_SENT" as const, priority: "HIGH" as const, value: 240000, closeDays: 5, tags: ["SaaS", "Fast Track"] },
          { key: "tiruppur_lead", companyKey: "tiruppur", name: "Suresh Babu", email: "suresh@tiruppurlooms.example.in", phone: "+91 98940 21904", source: "Trade Show", stage: "NEW" as const, priority: "MEDIUM" as const, value: 115000, closeDays: 21, tags: ["Textiles", "Export"] },
          { key: "nilgiri_lead", companyKey: "nilgiri", name: "Neha Deshmukh", email: "neha@nilgiriliving.example.in", phone: "+91 99002 66418", source: "Instagram", stage: "CONTACTED" as const, priority: "MEDIUM" as const, value: 95000, closeDays: 16, tags: ["Interiors", "Studio"] },
          { key: "malabar_lead", companyKey: "malabar", name: "Arjun Nair", email: "arjun@malabarorganics.example.in", phone: "+91 94471 50321", source: "Direct", stage: "NEW" as const, priority: "LOW" as const, value: 68000, closeDays: 28, tags: ["Organic", "Retail"] },
          { key: "kaveri_lead", companyKey: "kaveri", name: "Raghavan Subramanian", email: "raghavan@kaveriprecision.example.in", phone: "+91 98430 11245", source: "Referral", stage: "WON" as const, priority: "HIGH" as const, value: 285000, closeDays: -4, customerKey: "kaveri_cust", isConverted: true, tags: ["Manufacturing", "Converted"] },
          { key: "dakshin_lost_lead", companyKey: "dakshin", name: "Balaji Venkataraman", email: "balaji@dakshinfreight.example.in", phone: "+91 98401 77430", source: "Cold Call", stage: "LOST" as const, priority: "LOW" as const, value: 82000, closeDays: -10, tags: ["Logistics", "Budget Deferred"] },
        ];

        const leadsByKey: Record<string, { id: string }> = {};
        for (const l of leadSeeds) {
          const company = companiesByKey[l.companyKey];
          const { encrypted: encEmail, hash: emailHash } = encryptWithHash(l.email);
          const created = await tx.lead.create({
            data: {
              tenantId,
              assignedToId: ownerUserId,
              createdById: ownerUserId,
              updatedById: ownerUserId,
              companyId: company.id,
              customerId: l.customerKey ? customersByKey[l.customerKey].id : null,
              name: encryptField(l.name) ?? l.name,
              company: encryptField(company.plainName) ?? company.plainName,
              email: encEmail ?? l.email,
              emailHash,
              phone: encryptField(l.phone),
              source: l.source,
              stage: l.stage,
              priority: l.priority,
              value: l.value,
              expectedCloseDate: addDays(now, l.closeDays, 18, 0),
              tags: l.tags,
              isConverted: Boolean(l.isConverted),
              convertedAt: l.isConverted ? addDays(now, -4, 16, 30) : null,
              lastActivityAt: addDays(now, Math.min(0, l.closeDays > 0 ? -1 : l.closeDays), 14, 0),
            },
          });
          leadsByKey[l.key] = { id: created.id };
        }

        // Deals (10)
        const dealSeeds = [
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
        ];

        const dealsByKey: Record<string, { id: string }> = {};
        for (const d of dealSeeds) {
          const created = await tx.deal.create({
            data: {
              tenantId,
              name: d.name,
              companyId: companiesByKey[d.companyKey].id,
              customerId: d.customerKey ? customersByKey[d.customerKey].id : null,
              leadId: d.leadKey ? leadsByKey[d.leadKey].id : null,
              ownerId: ownerUserId,
              value: d.value,
              stage: d.stage,
              probability: d.probability,
              expectedCloseDate: addDays(now, d.closeDays, 18, 0),
              source: d.source,
              description: d.description,
              status: d.status,
              lostReason: d.lostReason ?? null,
            },
          });
          dealsByKey[d.key] = { id: created.id };
        }

        // Tasks (8)
        const taskSeeds = [
          { title: "Send revised GST breakup to Chola Auto Ancillaries", description: "Include 25-user annual license slab discount and implementation timeline.", dueDays: -2, priority: "HIGH" as const, status: "OVERDUE" as const, progress: 40, dealKey: "deal_chola_neg", leadKey: "chola_lead" },
          { title: "Confirm rooftop EPC workflow demo with SuryaGrid", description: "Share meeting link and prepare sample site-survey checklist.", dueDays: 0, priority: "HIGH" as const, status: "IN_PROGRESS" as const, progress: 60, dealKey: "deal_suryagrid_neg", leadKey: "suryagrid_lead" },
          { title: "Follow up on VayuCloud proposal review", description: "Check with Divya regarding legal approval on annual SLA clauses.", dueDays: -1, priority: "HIGH" as const, status: "OVERDUE" as const, progress: 20, dealKey: "deal_vayucloud_prop", leadKey: "vayucloud_lead" },
          { title: "Prepare export sample tracker for Tiruppur Looms", description: "Map buyer follow-up stages and seasonal reorder alerts.", dueDays: 2, priority: "MEDIUM" as const, status: "PENDING" as const, progress: 0, dealKey: "deal_tiruppur_prop", leadKey: "tiruppur_lead" },
          { title: "Schedule kickoff workshop with Kaveri Precision", description: "Coordinate dates for Coimbatore Plant 1 sales team onboarding.", dueDays: -3, priority: "MEDIUM" as const, status: "COMPLETED" as const, progress: 100, dealKey: "deal_kaveri_won", customerKey: "kaveri_cust" },
          { title: "Collect GSTIN & billing address from Nilgiri Living", description: "Needed before generating next phase milestone invoice.", dueDays: 4, priority: "MEDIUM" as const, status: "IN_PROGRESS" as const, progress: 50, dealKey: "deal_nilgiri_qual", customerKey: "nilgiri_cust" },
          { title: "Call Malabar Organics about distributor catalogue", description: "Confirm SKU count for bulk pricing import template.", dueDays: 6, priority: "LOW" as const, status: "PENDING" as const, progress: 0, dealKey: "deal_malabar_qual", leadKey: "malabar_lead" },
          { title: "Send quarterly usage summary to Dakshin Freight", description: "Highlight team follow-up turnaround time improvements.", dueDays: 10, priority: "LOW" as const, status: "PENDING" as const, progress: 0, dealKey: "deal_dakshin_won", customerKey: "dakshin_cust" },
        ];

        for (const t of taskSeeds) {
          const isCompleted = t.status === "COMPLETED";
          await tx.task.create({
            data: {
              tenantId,
              assignedToId: ownerUserId,
              createdById: ownerUserId,
              completedById: isCompleted ? ownerUserId : null,
              completedAt: isCompleted ? addDays(now, -2, 16, 0) : null,
              title: t.title,
              description: t.description,
              dueDate: addDays(now, t.dueDays, 17, 0),
              priority: t.priority,
              status: t.status,
              visibility: "ORGANIZATION",
              progress: t.progress,
              relatedDealId: t.dealKey ? dealsByKey[t.dealKey].id : null,
              relatedLeadId: t.leadKey ? leadsByKey[t.leadKey].id : null,
              relatedCustomerId: t.customerKey ? customersByKey[t.customerKey].id : null,
            },
          });
        }

        // Meetings (6)
        const meetingSeeds = [
          { title: "Kaveri Precision Post-Launch Check-in", dayOffset: -5, startHour: 11, durationMin: 45, isOnline: true, location: "Google Meet", status: "COMPLETED", type: "MEETING" as const, description: "Reviewed initial user adoption and dashboard metrics with Plant 1 leads.", meetingNotes: "Sales team requested one extra report filter by product category.", dealKey: "deal_kaveri_won", customerKey: "kaveri_cust" },
          { title: "Dakshin Freight Billing Review Call", dayOffset: -2, startHour: 15, durationMin: 30, isOnline: true, location: "Phone Call", status: "COMPLETED", type: "CALL" as const, description: "Confirmed receipt of invoice and discussed Q1 renewal plan.", meetingNotes: "Finance team cleared full payment via NEFT.", dealKey: "deal_dakshin_won", customerKey: "dakshin_cust" },
          { title: "SuryaGrid Renewables Solution Walkthrough", dayOffset: 0, startHour: 11, durationMin: 45, isOnline: true, location: "Google Meet", status: "SCHEDULED", type: "MEETING" as const, description: "Live walkthrough of pipeline stages and site-visit scheduling.", dealKey: "deal_suryagrid_neg", leadKey: "suryagrid_lead" },
          { title: "Chola Auto Ancillaries Commercial Discussion", dayOffset: 0, startHour: 16, durationMin: 45, isOnline: false, location: "SIPCOT Phase II, Hosur Office", status: "SCHEDULED", type: "MEETING" as const, description: "Finalize annual license tier and implementation milestones.", dealKey: "deal_chola_neg", leadKey: "chola_lead" },
          { title: "VayuCloud Legal & Security Follow-up", dayOffset: 3, startHour: 14, durationMin: 30, isOnline: true, location: "Zoom Meeting", status: "SCHEDULED", type: "FOLLOW_UP" as const, description: "Address data residency and role-permission questions.", dealKey: "deal_vayucloud_prop", leadKey: "vayucloud_lead" },
          { title: "Tiruppur Looms Export Team Discovery", dayOffset: 7, startHour: 10, durationMin: 60, isOnline: false, location: "Avinashi Road Studio, Tiruppur", status: "SCHEDULED", type: "MEETING" as const, description: "Understand buyer enquiry intake from trade shows and email.", dealKey: "deal_tiruppur_prop", leadKey: "tiruppur_lead" },
        ];

        for (const m of meetingSeeds) {
          const startTime = addDays(now, m.dayOffset, m.startHour, 0);
          await tx.meeting.create({
            data: {
              tenantId,
              title: m.title,
              startTime,
              endTime: addMinutes(startTime, m.durationMin),
              duration: m.durationMin,
              isOnline: m.isOnline,
              location: encryptField(m.location),
              description: encryptField(m.description),
              meetingNotes: encryptField(m.meetingNotes ?? null),
              status: m.status,
              type: m.type,
              visibility: "ORGANIZATION",
              ownerId: ownerUserId,
              assignedToId: ownerUserId,
              dealId: m.dealKey ? dealsByKey[m.dealKey].id : null,
              leadId: m.leadKey ? leadsByKey[m.leadKey].id : null,
              customerId: m.customerKey ? customersByKey[m.customerKey].id : null,
            },
          });
        }

        // Notes (6)
        const noteSeeds = [
          { leadKey: "suryagrid_lead", isPinned: true, message: "Decision maker Prakash wants automated reminders for site-survey engineers before signing." },
          { leadKey: "chola_lead", isPinned: true, message: "Team currently tracks 180+ enquiries in spreadsheets; strong urgency to switch before Q2." },
          { leadKey: "vayucloud_lead", isPinned: false, message: "Requested side-by-side comparison of 10-user vs 20-user annual pricing slabs." },
          { leadKey: "tiruppur_lead", isPinned: false, message: "Trade show follow-ups need multi-currency notes for European knitwear buyers." },
          { leadKey: "nilgiri_lead", isPinned: false, message: "Prefers WhatsApp summary links alongside formal PDF quotations." },
          { leadKey: "kaveri_lead", isPinned: false, message: "Converted cleanly after Plant 1 pilot; very positive feedback on pipeline clarity." },
        ];

        for (const n of noteSeeds) {
          await tx.note.create({
            data: {
              tenantId,
              leadId: leadsByKey[n.leadKey].id,
              userId: ownerUserId,
              message: n.message,
              isPinned: n.isPinned,
              isInternal: true,
            },
          });
        }

        // Quotations (5)
        const quotationSeeds = [
          { key: "qt_0001", quoteNumber: "QT-0001", leadKey: "tiruppur_lead", customerKey: "tiruppur_cust", dealKey: "deal_tiruppur_prop", client: "Tiruppur Looms & Knits", status: "DRAFT" as const, validDays: 14, discount: 0, items: [{ name: productsByKey.crm_setup.name, quantity: 1, unitPrice: 75000, taxRate: 18 }, { name: productsByKey.whatsapp_addon.name, quantity: 1, unitPrice: 35000, taxRate: 18 }], notes: "Draft proposal prepared for buyer sample tracking workflow." },
          { key: "qt_0002", quoteNumber: "QT-0002", leadKey: "suryagrid_lead", dealKey: "deal_suryagrid_neg", client: "SuryaGrid Renewables", status: "SENT" as const, validDays: 12, discount: 10000, items: [{ name: productsByKey.annual_sub.name, quantity: 2, unitPrice: 120000, taxRate: 18 }, { name: productsByKey.crm_setup.name, quantity: 1, unitPrice: 75000, taxRate: 18 }], notes: "Includes two regional sales branches and site-visit onboarding." },
          { key: "qt_0003", quoteNumber: "QT-0003", leadKey: "vayucloud_lead", dealKey: "deal_vayucloud_prop", client: "VayuCloud Systems", status: "SENT" as const, validDays: -4, discount: 0, items: [{ name: productsByKey.annual_sub.name, quantity: 1, unitPrice: 120000, taxRate: 18 }, { name: productsByKey.sales_training.name, quantity: 2, unitPrice: 25000, taxRate: 18 }], notes: "Follow up to issue refreshed validity date if scope remains unchanged." },
          { key: "qt_0004", quoteNumber: "QT-0004", leadKey: "kaveri_lead", customerKey: "kaveri_cust", dealKey: "deal_kaveri_won", client: "Kaveri Precision Components", status: "APPROVED" as const, validDays: 20, discount: 5000, items: [{ name: productsByKey.annual_sub.name, quantity: 1, unitPrice: 120000, taxRate: 18 }, { name: productsByKey.crm_setup.name, quantity: 1, unitPrice: 75000, taxRate: 18 }, { name: productsByKey.amc_retainer.name, quantity: 1, unitPrice: 45000, taxRate: 18 }], notes: "Approved by procurement team. Proceeding to kickoff and billing." },
          { key: "qt_0005", quoteNumber: "QT-0005", leadKey: "dakshin_lost_lead", dealKey: "deal_dakshin_lost", client: "Dakshin Freight Lines", status: "REJECTED" as const, validDays: -12, discount: 0, items: [{ name: productsByKey.sales_training.name, quantity: 1, unitPrice: 25000, taxRate: 18 }], notes: "Client deferred optional add-on to next fiscal year." },
        ];

        const quotationsByKey: Record<string, { id: string }> = {};
        for (const q of quotationSeeds) {
          const subtotal = q.items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
          const taxable = Math.max(0, subtotal - q.discount);
          const tax = Math.round(taxable * 0.18);
          const total = taxable + tax;
          const created = await tx.quotation.create({
            data: {
              tenantId,
              leadId: leadsByKey[q.leadKey].id,
              customerId: q.customerKey ? customersByKey[q.customerKey].id : null,
              dealId: q.dealKey ? dealsByKey[q.dealKey].id : null,
              assignedToId: ownerUserId,
              quoteNumber: q.quoteNumber,
              client: encryptField(q.client) ?? q.client,
              amount: total,
              discount: q.discount,
              tax,
              status: q.status,
              validTill: addDays(now, q.validDays, 23, 59),
              items: q.items,
              notes: encryptField(q.notes),
            },
          });
          quotationsByKey[q.key] = { id: created.id };
        }

        // Invoices (5) + Payments (2)
        const invoiceSeeds = [
          {
            key: "inv_1", seq: 1, customerKey: "kaveri_cust", companyKey: "kaveri", dealKey: "deal_kaveri_won", quotationKey: "qt_0004", invoiceDaysAgo: -18, dueDaysOffset: -3, status: "PAID", paymentTerms: "NET_15", notes: "Full payment received via NEFT. Thank you!",
            items: [{ productId: productsByKey.annual_sub.id, name: productsByKey.annual_sub.name, quantity: 1, unit: "license", unitPrice: 120000, taxRate: 18 }, { productId: productsByKey.crm_setup.id, name: productsByKey.crm_setup.name, quantity: 1, unit: "service", unitPrice: 75000, taxRate: 18 }],
            payment: { paymentNumber: `PAY-${currentYear}-000001`, mode: "FULL" as const, method: "BANK_TRANSFER", daysAgo: -10, referenceNumber: `NEFT${currentYear}DEMO001`, notes: "Full settlement for Kaveri Annual CRM Rollout." },
          },
          {
            key: "inv_2", seq: 2, customerKey: "dakshin_cust", companyKey: "dakshin", dealKey: "deal_dakshin_won", invoiceDaysAgo: -12, dueDaysOffset: 3, status: "PARTIALLY_PAID", paymentTerms: "NET_15", notes: "50% advance received; balance due upon final UAT sign-off.",
            items: [{ productId: productsByKey.annual_sub.id, name: productsByKey.annual_sub.name, quantity: 1, unit: "license", unitPrice: 120000, taxRate: 18 }, { productId: productsByKey.whatsapp_addon.id, name: productsByKey.whatsapp_addon.name, quantity: 1, unit: "addon", unitPrice: 35000, taxRate: 18 }],
            payment: { paymentNumber: `PAY-${currentYear}-000002`, mode: "HALF" as const, method: "UPI", daysAgo: -9, referenceNumber: `UPI${currentYear}DEMO002`, notes: "Advance 50% milestone payment received." },
          },
          {
            key: "inv_3", seq: 3, customerKey: "tiruppur_cust", companyKey: "tiruppur", dealKey: "deal_tiruppur_prop", invoiceDaysAgo: -3, dueDaysOffset: 12, status: "SENT", paymentTerms: "NET_15", notes: "Sent to accounts payable for scheduled payout.",
            items: [{ productId: productsByKey.crm_setup.id, name: productsByKey.crm_setup.name, quantity: 1, unit: "service", unitPrice: 75000, taxRate: 18 }],
          },
          {
            key: "inv_4", seq: 4, customerKey: "malabar_cust", companyKey: "malabar", dealKey: "deal_malabar_qual", invoiceDaysAgo: -22, dueDaysOffset: -7, status: "OVERDUE", paymentTerms: "NET_15", notes: "Friendly payment reminder queued for follow-up call.",
            items: [{ productId: productsByKey.amc_retainer.id, name: productsByKey.amc_retainer.name, quantity: 1, unit: "quarter", unitPrice: 45000, taxRate: 18 }],
          },
          {
            key: "inv_5", seq: 5, customerKey: "nilgiri_cust", companyKey: "nilgiri", dealKey: "deal_nilgiri_qual", invoiceDaysAgo: 0, dueDaysOffset: 20, status: "DRAFT", paymentTerms: "NET_20", notes: "Draft invoice awaiting client GSTIN confirmation.",
            items: [{ productId: productsByKey.sales_training.id, name: productsByKey.sales_training.name, quantity: 2, unit: "day", unitPrice: 25000, taxRate: 18 }],
          },
        ];

        const invoicesByKey: Record<string, { id: string }> = {};
        let paymentCount = 0;

        for (const inv of invoiceSeeds) {
          const company = companiesByKey[inv.companyKey];
          const customer = customersByKey[inv.customerKey];
          const isInterState = company.state.trim().toLowerCase() !== orgState;
          const invoiceNumber = `${invoicePrefix}-${currentYear}-${String(inv.seq).padStart(6, "0")}`;

          const baseCalc = calculateInvoiceTotals({ items: inv.items, isInterState, paidAmount: 0 });
          const initialPaid = inv.payment
            ? inv.payment.mode === "FULL"
              ? baseCalc.totalAmount
              : Math.round(baseCalc.totalAmount / 2)
            : 0;
          const calc = calculateInvoiceTotals({ items: inv.items, isInterState, paidAmount: initialPaid });

          const created = await tx.invoice.create({
            data: {
              tenantId,
              customerId: customer.id,
              companyId: company.id,
              dealId: inv.dealKey ? dealsByKey[inv.dealKey].id : null,
              quotationId: inv.quotationKey ? quotationsByKey[inv.quotationKey].id : null,
              invoiceNumber,
              invoiceDate: addDays(now, inv.invoiceDaysAgo, 10, 0),
              dueDate: addDays(now, inv.dueDaysOffset, 23, 59),
              currency: tenant.currency || "INR",
              paymentTerms: inv.paymentTerms,
              status: inv.status,
              amount: calc.totalAmount,
              subtotal: calc.subtotal,
              discountAmount: calc.discountAmount,
              taxableAmount: calc.taxableAmount,
              cgstAmount: calc.cgstAmount,
              sgstAmount: calc.sgstAmount,
              igstAmount: calc.igstAmount,
              otherTaxAmount: calc.otherTaxAmount,
              roundOff: calc.roundOff,
              totalAmount: calc.totalAmount,
              paidAmount: calc.paidAmount,
              balanceAmount: calc.balanceAmount,
              notes: inv.notes,
              termsAndConditions: "Payment is due within agreed terms. (Sample demo invoice)",
              customerBillingAddress: {
                name: customer.plainName,
                email: customer.plainEmail,
                company: company.plainName,
                address: company.address,
                state: company.state,
              },
              orgBillingAddress: orgBillingSnapshot,
              createdById: ownerUserId,
              sentAt: inv.status !== "DRAFT" ? addDays(now, inv.invoiceDaysAgo, 11, 0) : null,
              paidAt: inv.status === "PAID" && inv.payment ? addDays(now, inv.payment.daysAgo, 14, 0) : null,
              items: {
                create: calc.items.map((item) => ({
                  productId: item.productId,
                  name: item.name,
                  description: item.description,
                  quantity: item.quantity,
                  unit: item.unit,
                  unitPrice: item.unitPrice,
                  discountType: item.discountType,
                  discountValue: item.discountValue ?? 0,
                  discountAmount: item.discountAmount,
                  taxRate: item.taxRate,
                  taxAmount: item.taxAmount,
                  lineTotal: item.lineTotal,
                  sortOrder: item.sortOrder ?? 0,
                })),
              },
            },
          });
          invoicesByKey[inv.key] = { id: created.id };

          if (inv.payment) {
            await tx.payment.create({
              data: {
                tenantId,
                invoiceId: created.id,
                paymentNumber: inv.payment.paymentNumber,
                amount: initialPaid,
                currency: tenant.currency || "INR",
                paymentMethod: inv.payment.method,
                paymentDate: addDays(now, inv.payment.daysAgo, 14, 0),
                referenceNumber: inv.payment.referenceNumber,
                notes: inv.payment.notes,
                status: "SUCCESS",
                createdById: ownerUserId,
              },
            });
            paymentCount += 1;
          }
        }

        // InvoiceCounter
        await tx.invoiceCounter.create({
          data: { tenantId, current: invoiceSeeds.length },
        });

        // RevenueTarget
        const { start: monthStart, end: monthEnd } = getCurrentMonthBounds(now);
        await tx.revenueTarget.create({
          data: {
            tenantId,
            periodType: "MONTHLY",
            value: 800000,
            currency: tenant.currency || "INR",
            startDate: monthStart,
            endDate: monthEnd,
            isActive: true,
          },
        });

        // TimelineEvents (8)
        const timelineSeeds = [
          { action: "Lead Created", description: "Captured new inbound enquiry from SuryaGrid Renewables.", leadKey: "suryagrid_lead", companyKey: "suryagrid", daysAgo: -11 },
          { action: "Proposal Sent", description: "Sent quotation QT-0002 to SuryaGrid Renewables for review.", leadKey: "suryagrid_lead", dealKey: "deal_suryagrid_neg", daysAgo: -6 },
          { action: "Deal Moved to Negotiation", description: "Chola EV Vendor Pipeline progressed to negotiation stage.", leadKey: "chola_lead", dealKey: "deal_chola_neg", daysAgo: -5 },
          { action: "Lead Converted", description: "Converted Kaveri Precision Components into an active customer account.", leadKey: "kaveri_lead", customerKey: "kaveri_cust", companyKey: "kaveri", daysAgo: -4 },
          { action: "Deal Won", description: "Closed Kaveri Annual CRM Rollout worth ₹2,85,000.", dealKey: "deal_kaveri_won", customerKey: "kaveri_cust", daysAgo: -4 },
          { action: "Payment Recorded", description: "Received full bank transfer payment for Kaveri Precision invoice.", invoiceKey: "inv_1", customerKey: "kaveri_cust", daysAgo: -10 },
          { action: "Payment Recorded", description: "Received 50% advance payment via UPI from Dakshin Freight Lines.", invoiceKey: "inv_2", customerKey: "dakshin_cust", daysAgo: -9 },
          { action: "Invoice Created", description: "Prepared draft invoice for Nilgiri Living Interiors training workshop.", invoiceKey: "inv_5", customerKey: "nilgiri_cust", daysAgo: 0 },
        ];

        for (const ev of timelineSeeds) {
          await tx.timelineEvent.create({
            data: {
              tenantId,
              userId: ownerUserId,
              action: ev.action,
              description: ev.description,
              leadId: ev.leadKey ? leadsByKey[ev.leadKey].id : null,
              dealId: ev.dealKey ? dealsByKey[ev.dealKey].id : null,
              customerId: ev.customerKey ? customersByKey[ev.customerKey].id : null,
              companyId: ev.companyKey ? companiesByKey[ev.companyKey].id : null,
              invoiceId: ev.invoiceKey ? invoicesByKey[ev.invoiceKey].id : null,
              createdAt: addDays(now, ev.daysAgo, 13, 0),
            },
          });
        }

        // Record completion timestamp & release lock atomically inside transaction
        await tx.demoAccountConfig.update({
          where: { key: DEMO_CONFIG_KEY },
          data: {
            lastResetAt: now,
            resetInProgress: false,
            updatedByUserId: params.actorUserId,
          },
        });

        const created: Record<string, number> = {
          Company: companySeeds.length,
          Product: productSeeds.length,
          Customer: customerSeeds.length,
          Lead: leadSeeds.length,
          Deal: dealSeeds.length,
          Task: taskSeeds.length,
          Meeting: meetingSeeds.length,
          Note: noteSeeds.length,
          Quotation: quotationSeeds.length,
          Invoice: invoiceSeeds.length,
          Payment: paymentCount,
          RevenueTarget: 1,
          TimelineEvent: timelineSeeds.length,
        };

        return { deletedCounts: deleted, createdCounts: created };
      },
      { maxWait: 10_000, timeout: 45_000 }
    );

    return {
      tenantSlug: tenant.slug,
      deletedCounts,
      createdCounts,
      resetAt: now.toISOString(),
    };
  } catch (error) {
    // Always release concurrency lock if transaction rolled back or threw
    await prisma.demoAccountConfig
      .updateMany({
        where: { key: DEMO_CONFIG_KEY, resetInProgress: true },
        data: { resetInProgress: false },
      })
      .catch(() => {});
    throw error;
  }
}
