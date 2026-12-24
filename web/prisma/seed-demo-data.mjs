import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  assertSafeDatabaseCommand,
  formatDatabaseSafetySummary,
} from "../lib/shared/database-safety.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(WEB_ROOT, ".env.local");

const DEMO_TENANT_SLUG = "simpluxe-demo";
const DEMO_WORKSPACE_FALLBACK_NAME = "Simpluxe Demo Workspace";
const RESET_FLAG = process.argv.includes("--reset-demo");

// ---------------------------------------------------------------------------
// Minimal .env.local loader (matches seed-demo.mjs; never logs secret values)
// ---------------------------------------------------------------------------
function loadEnvFileIfPresent(filePath) {
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!key || Object.prototype.hasOwnProperty.call(process.env, key)) {
      continue;
    }

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

// ---------------------------------------------------------------------------
// Read-compatible field encryption / HMAC helpers matching lib/server/encryption.ts
// ---------------------------------------------------------------------------
const ENC_ALGO = "aes-256-gcm";
const ENC_IV_LEN = 12;
const ENC_TAG_LEN = 16;

let cachedEncKey = null;
let cachedHmacKey = null;
let keyInitDone = false;

function initEncryptionKeys() {
  if (keyInitDone) return;
  keyInitDone = true;

  const raw = process.env.FIELD_ENCRYPTION_KEY;
  if (!raw) return;

  const masterKey = Buffer.from(raw, "hex");
  if (masterKey.length !== 32) return;

  // Historical HKDF salt — must match lib/server/encryption.ts exactly.
  cachedEncKey = Buffer.from(
    crypto.hkdfSync("sha256", masterKey, "clixprocrm-enc", "field-encryption-v1", 32)
  );
  cachedHmacKey = Buffer.from(
    crypto.hkdfSync("sha256", masterKey, "clixprocrm-enc", "field-hmac-v1", 32)
  );
}

function getEncryptionMode() {
  initEncryptionKeys();
  return cachedEncKey && cachedHmacKey ? "encrypted" : "plaintext";
}

function encryptField(plaintext) {
  if (plaintext === null || plaintext === undefined || plaintext === "") {
    return plaintext ?? null;
  }
  initEncryptionKeys();
  if (!cachedEncKey) return plaintext;

  const iv = crypto.randomBytes(ENC_IV_LEN);
  const cipher = crypto.createCipheriv(ENC_ALGO, cachedEncKey, iv, {
    authTagLength: ENC_TAG_LEN,
  });
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, encrypted, tag]).toString("base64");
}

function hashField(value) {
  if (!value) return null;
  initEncryptionKeys();
  const normalized = value.trim().toLowerCase();
  if (!cachedHmacKey) return normalized;
  return crypto
    .createHmac("sha256", cachedHmacKey)
    .update(normalized, "utf8")
    .digest("hex");
}

function encryptWithHash(value) {
  return {
    encrypted: encryptField(value),
    hash: hashField(value),
  };
}

// ---------------------------------------------------------------------------
// Date helpers (anchored dynamically relative to `new Date()`)
// ---------------------------------------------------------------------------
function startOfDay(base) {
  const d = new Date(base);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(base, days, hours = 10, minutes = 0) {
  const d = startOfDay(base);
  d.setDate(d.getDate() + days);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

function addMinutes(base, minutes) {
  return new Date(base.getTime() + minutes * 60_000);
}

function getCurrentMonthBounds(now) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  return { start, end };
}

// ---------------------------------------------------------------------------
// Invoice calculation helper (matches lib/server/finance/invoice-calculation.ts)
// ---------------------------------------------------------------------------
const Decimal = Prisma.Decimal;

function roundMoney(value) {
  return value.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

function calculateInvoiceTotals({ items, isInterState = false, paidAmount = 0 }) {
  const calculatedItems = [];
  let subtotal = new Decimal(0);
  let taxableTotal = new Decimal(0);
  let taxTotal = new Decimal(0);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const qty = Decimal.max(0, new Decimal(item.quantity ?? 1));
    const unitPrice = Decimal.max(0, new Decimal(item.unitPrice ?? 0));
    const taxRate = Decimal.max(0, new Decimal(item.taxRate ?? 0));

    const lineGross = roundMoney(qty.times(unitPrice));
    const lineTax = roundMoney(lineGross.times(taxRate).dividedBy(100));
    const lineTotal = roundMoney(lineGross.plus(lineTax));

    subtotal = subtotal.plus(lineGross);
    taxableTotal = taxableTotal.plus(lineGross);
    taxTotal = taxTotal.plus(lineTax);

    calculatedItems.push({
      productId: item.productId ?? null,
      name: item.name,
      description: item.description ?? null,
      quantity: qty.toNumber(),
      unit: item.unit ?? "unit",
      unitPrice: unitPrice.toNumber(),
      discountType: null,
      discountValue: 0,
      discountAmount: 0,
      taxRate: taxRate.toNumber(),
      taxAmount: lineTax.toNumber(),
      lineTotal: lineTotal.toNumber(),
      sortOrder: i,
    });
  }

  let cgst = new Decimal(0);
  let sgst = new Decimal(0);
  let igst = new Decimal(0);
  if (isInterState) {
    igst = roundMoney(taxTotal);
  } else {
    cgst = roundMoney(taxTotal.dividedBy(2));
    sgst = roundMoney(taxTotal.minus(cgst));
  }

  const rawGrandTotal = roundMoney(taxableTotal.plus(cgst).plus(sgst).plus(igst));
  const roundedGrandTotal = rawGrandTotal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const roundOff = roundMoney(roundedGrandTotal.minus(rawGrandTotal));
  const paid = roundMoney(Decimal.max(0, new Decimal(paidAmount)));
  const balance = roundMoney(Decimal.max(0, roundedGrandTotal.minus(paid)));

  return {
    items: calculatedItems,
    subtotal: roundMoney(subtotal).toNumber(),
    discountAmount: 0,
    taxableAmount: roundMoney(taxableTotal).toNumber(),
    cgstAmount: cgst.toNumber(),
    sgstAmount: sgst.toNumber(),
    igstAmount: igst.toNumber(),
    otherTaxAmount: 0,
    roundOff: roundOff.toNumber(),
    totalAmount: roundedGrandTotal.toNumber(),
    paidAmount: paid.toNumber(),
    balanceAmount: balance.toNumber(),
  };
}

// ---------------------------------------------------------------------------
// Stats tracker for clean non-secret summary output
// ---------------------------------------------------------------------------
function createStats() {
  return {};
}

function recordStat(stats, model, action) {
  if (!stats[model]) stats[model] = { created: 0, skipped: 0, updated: 0 };
  stats[model][action] = (stats[model][action] ?? 0) + 1;
}

function fail(message) {
  console.error(`\n[seed-demo-data] ERROR: ${message}`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Scoped --reset-demo cleanup (ONLY CRM data for simpluxe-demo tenant)
// Preserves Tenant, Role, RolePermission, User, TenantUser, TenantInvoiceSettings
// ---------------------------------------------------------------------------
async function resetDemoCrmData(prisma, tenantId) {
  const deleted = await prisma.$transaction(async (tx) => {
    const payments = await tx.payment.deleteMany({ where: { tenantId } });
    const invoiceItems = await tx.invoiceItem.deleteMany({
      where: { invoice: { tenantId } },
    });
    const timelineEvents = await tx.timelineEvent.deleteMany({ where: { tenantId } });
    const notes = await tx.note.deleteMany({ where: { tenantId } });
    const attachments = await tx.attachment.deleteMany({ where: { tenantId } });
    const tasks = await tx.task.deleteMany({ where: { tenantId } });
    const meetings = await tx.meeting.deleteMany({ where: { tenantId } });
    const invoices = await tx.invoice.deleteMany({ where: { tenantId } });
    const quotations = await tx.quotation.deleteMany({ where: { tenantId } });
    const deals = await tx.deal.deleteMany({ where: { tenantId } });
    const leads = await tx.lead.deleteMany({ where: { tenantId } });
    const customers = await tx.customer.deleteMany({ where: { tenantId } });
    const companies = await tx.company.deleteMany({ where: { tenantId } });
    const products = await tx.product.deleteMany({ where: { tenantId } });
    const revenueTargets = await tx.revenueTarget.deleteMany({ where: { tenantId } });
    const invoiceCounters = await tx.invoiceCounter.deleteMany({ where: { tenantId } });

    return {
      Payment: payments.count,
      InvoiceItem: invoiceItems.count,
      TimelineEvent: timelineEvents.count,
      Note: notes.count,
      Attachment: attachments.count,
      Task: tasks.count,
      Meeting: meetings.count,
      Invoice: invoices.count,
      Quotation: quotations.count,
      Deal: deals.count,
      Lead: leads.count,
      Customer: customers.count,
      Company: companies.count,
      Product: products.count,
      RevenueTarget: revenueTargets.count,
      InvoiceCounter: invoiceCounters.count,
    };
  });

  console.log("[seed-demo-data] --reset-demo removed existing demo CRM rows:");
  for (const [model, count] of Object.entries(deleted)) {
    if (count > 0) {
      console.log(`  - ${model}: ${count} deleted`);
    }
  }
}

// ---------------------------------------------------------------------------
// Main seeding routine
// ---------------------------------------------------------------------------
async function main() {
  loadEnvFileIfPresent(ENV_LOCAL_PATH);
  const safety = assertSafeDatabaseCommand({
    command: "seed",
    env: process.env,
    args: process.argv.slice(2),
  });
  if (process.env.NODE_ENV === "development") {
    console.log(`[seed-demo-data] Target: ${formatDatabaseSafetySummary(safety)}`);
  }

  if (!process.env.DATABASE_URL?.trim()) {
    fail("Missing DATABASE_URL. Configure /web/.env.local or pass DATABASE_URL in environment.");
  }

  const encryptionMode = getEncryptionMode();
  const prisma = new PrismaClient();
  const stats = createStats();
  const now = new Date();
  const currentYear = now.getFullYear();

  try {
    // 1. Strict tenant & demo user isolation guard
    const tenant = await prisma.tenant.findUnique({
      where: { slug: DEMO_TENANT_SLUG },
      select: { id: true, name: true, slug: true, currency: true },
    });

    if (!tenant) {
      fail(
        `Tenant with slug "${DEMO_TENANT_SLUG}" not found. ` +
          "Run `node prisma/seed-demo.mjs` first to create the isolated demo workspace."
      );
    }

    const demoMembership = await prisma.tenantUser.findFirst({
      where: {
        tenantId: tenant.id,
        status: "ACTIVE",
        releasedAt: null,
        user: { isSuperAdmin: false },
        OR: [
          { isOrgOwner: true },
          { role: { name: "ADMIN" } },
        ],
      },
      include: {
        user: { select: { id: true, name: true, status: true } },
        role: { select: { id: true, name: true } },
      },
      orderBy: [{ isOrgOwner: "desc" }, { createdAt: "asc" }],
    });

    if (!demoMembership || !demoMembership.user) {
      fail(
        `No active ADMIN / org-owner TenantUser found inside "${DEMO_TENANT_SLUG}". ` +
          "Run `node prisma/seed-demo.mjs` first."
      );
    }

    const tenantId = tenant.id;
    const ownerUserId = demoMembership.user.id;

    if (RESET_FLAG) {
      await resetDemoCrmData(prisma, tenantId);
    }

    // 2. Ensure realistic Indian SMB demo defaults on TenantInvoiceSettings
    const existingSettings = await prisma.tenantInvoiceSettings.findUnique({
      where: { tenantId },
    });

    const invoicePrefix = existingSettings?.invoicePrefix?.trim() || "INV";
    const fyStartYear = now.getMonth() >= 3 ? currentYear : currentYear - 1;
    const financialYear = `${fyStartYear}-${fyStartYear + 1}`;

    if (!existingSettings) {
      await prisma.tenantInvoiceSettings.create({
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
      recordStat(stats, "TenantInvoiceSettings", "created");
    } else {
      await prisma.tenantInvoiceSettings.update({
        where: { tenantId },
        data: {
          legalName: existingSettings.legalName || tenant.name || DEMO_WORKSPACE_FALLBACK_NAME,
          gstin: existingSettings.gstin || "33DEMO0000A1Z5",
          pan: existingSettings.pan || "DEMO0000A",
          billingAddress:
            existingSettings.billingAddress || "14, Anna Salai, Teynampet (Demo Address)",
          city: existingSettings.city || "Chennai",
          state: existingSettings.state || "Tamil Nadu",
          postalCode: existingSettings.postalCode || "600018",
          country: existingSettings.country || "India",
          bankName: existingSettings.bankName || "Demo Commercial Bank",
          accountNumber: existingSettings.accountNumber || "00001234567890",
          ifscCode: existingSettings.ifscCode || "DEMO0000101",
          accountHolderName:
            existingSettings.accountHolderName || tenant.name || DEMO_WORKSPACE_FALLBACK_NAME,
          upiId: existingSettings.upiId || "simpluxedemo@upi",
          financialYear: existingSettings.financialYear || financialYear,
          taxType: existingSettings.taxType || "GST",
        },
      });
      recordStat(stats, "TenantInvoiceSettings", "updated");
    }

    const orgState = (existingSettings?.state || "Tamil Nadu").trim().toLowerCase();
    const orgBillingSnapshot = {
      legalName: existingSettings?.legalName || tenant.name || DEMO_WORKSPACE_FALLBACK_NAME,
      gstin: existingSettings?.gstin || "33DEMO0000A1Z5",
      pan: existingSettings?.pan || "DEMO0000A",
      address:
        existingSettings?.billingAddress || "14, Anna Salai, Teynampet (Demo Address)",
      city: existingSettings?.city || "Chennai",
      state: existingSettings?.state || "Tamil Nadu",
      postalCode: existingSettings?.postalCode || "600018",
      bankName: existingSettings?.bankName || "Demo Commercial Bank",
      accountNumber: existingSettings?.accountNumber || "00001234567890",
      ifscCode: existingSettings?.ifscCode || "DEMO0000101",
      upiId: existingSettings?.upiId || "simpluxedemo@upi",
    };

    // 3. Companies (8 fictional Tamil Nadu / pan-India SMB accounts)
    const companySeeds = [
      {
        key: "kaveri",
        name: "Kaveri Precision Components",
        industry: "Manufacturing",
        website: "https://kaveriprecision.example.in",
        email: "procurement@kaveriprecision.example.in",
        phone: "+91 422 401 2310",
        address: "Plot 28, SIDCO Industrial Estate, Coimbatore, Tamil Nadu 641021",
        state: "Tamil Nadu",
        notes: "CNC-machined automotive & pump components supplier with two plants.",
      },
      {
        key: "tiruppur",
        name: "Tiruppur Looms & Knits",
        industry: "Textiles",
        website: "https://tiruppurlooms.example.in",
        email: "sales@tiruppurlooms.example.in",
        phone: "+91 421 248 5520",
        address: "72, Avinashi Road, Tiruppur, Tamil Nadu 641602",
        state: "Tamil Nadu",
        notes: "Export-focused knitwear manufacturer expanding domestic B2B orders.",
      },
      {
        key: "suryagrid",
        name: "SuryaGrid Renewables",
        industry: "Solar & Renewable",
        website: "https://suryagrid.example.in",
        email: "projects@suryagrid.example.in",
        phone: "+91 452 253 8841",
        address: "9, Bypass Road, Arasaradi, Madurai, Tamil Nadu 625016",
        state: "Tamil Nadu",
        notes: "Commercial rooftop solar EPC serving schools, mills, and warehouses.",
      },
      {
        key: "dakshin",
        name: "Dakshin Freight Lines",
        industry: "Logistics",
        website: "https://dakshinfreight.example.in",
        email: "ops@dakshinfreight.example.in",
        phone: "+91 44 2642 7190",
        address: "45, Mount Poonamallee Road, Guindy, Chennai, Tamil Nadu 600032",
        state: "Tamil Nadu",
        notes: "Regional cold-chain and FTL logistics operator across South India.",
      },
      {
        key: "nilgiri",
        name: "Nilgiri Living Interiors",
        industry: "Interior Design",
        website: "https://nilgiriliving.example.in",
        email: "studio@nilgiriliving.example.in",
        phone: "+91 80 4123 6670",
        address: "118, Indiranagar 100 Feet Road, Bengaluru, Karnataka 560038",
        state: "Karnataka",
        notes: "Boutique turnkey commercial and residential interior studio.",
      },
      {
        key: "vayucloud",
        name: "VayuCloud Systems",
        industry: "SaaS / IT",
        website: "https://vayucloud.example.in",
        email: "partners@vayucloud.example.in",
        phone: "+91 40 6712 4405",
        address: "Floor 6, Cyber Pearl Annex, HITEC City, Hyderabad, Telangana 500081",
        state: "Telangana",
        notes: "Mid-market HR & payroll SaaS firm growing inside-sales velocity.",
      },
      {
        key: "malabar",
        name: "Malabar Spice & Organics",
        industry: "Food & Organic",
        website: "https://malabarorganics.example.in",
        email: "orders@malabarorganics.example.in",
        phone: "+91 484 235 9012",
        address: "22, MG Road, Ernakulam, Kochi, Kerala 682016",
        state: "Kerala",
        notes: "Organic spice & cold-pressed oil distributor supplying retail chains.",
      },
      {
        key: "chola",
        name: "Chola Auto Ancillaries",
        industry: "Automotive",
        website: "https://cholaauto.example.in",
        email: "supply@cholaauto.example.in",
        phone: "+91 4344 276 318",
        address: "SIPCOT Phase II, Hosur, Tamil Nadu 635109",
        state: "Tamil Nadu",
        notes: "Tier-2 precision bracket and fastener vendor for EV two-wheelers.",
      },
    ];

    const companiesByKey = {};
    for (const c of companySeeds) {
      const { encrypted: encName, hash: nameHash } = encryptWithHash(c.name);
      const existing = await prisma.company.findFirst({
        where: { tenantId, nameHash, deletedAt: null },
      });

      if (existing) {
        companiesByKey[c.key] = { ...existing, plainName: c.name, state: c.state, plainEmail: c.email, address: c.address };
        recordStat(stats, "Company", "skipped");
        continue;
      }

      const created = await prisma.company.create({
        data: {
          tenantId,
          ownerId: ownerUserId,
          name: encName,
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
      companiesByKey[c.key] = { ...created, plainName: c.name, state: c.state, plainEmail: c.email, address: c.address };
      recordStat(stats, "Company", "created");
    }

    // 4. Products / Services (5 Indian SMB offerings with INR pricing & GST rate metadata)
    const productSeeds = [
      {
        key: "crm_setup",
        sku: "SMP-CRM-101",
        name: "CRM Workspace Implementation",
        description: "Full setup, pipeline mapping, data migration, and admin onboarding (GST 18%).",
        price: 75000,
        gstRate: 18,
      },
      {
        key: "annual_sub",
        sku: "SMP-SUB-201",
        name: "Annual CRM Team License (10 Users)",
        description: "12-month SaaS subscription with priority email support (GST 18%).",
        price: 120000,
        gstRate: 18,
      },
      {
        key: "whatsapp_addon",
        sku: "SMP-WA-301",
        name: "WhatsApp Lead Capture Integration",
        description: "Automated enquiry routing and follow-up templates setup (GST 18%).",
        price: 35000,
        gstRate: 18,
      },
      {
        key: "sales_training",
        sku: "SMP-TRN-401",
        name: "On-Site Sales Team Training Workshop",
        description: "Two-day hands-on pipeline hygiene & forecasting workshop (GST 18%).",
        price: 25000,
        gstRate: 18,
      },
      {
        key: "amc_retainer",
        sku: "SMP-AMC-501",
        name: "Quarterly Support & Optimization Retainer",
        description: "Custom report tuning, workflow reviews, and quarterly audits (GST 18%).",
        price: 45000,
        gstRate: 18,
      },
    ];

    const productsByKey = {};
    for (const p of productSeeds) {
      const existing = await prisma.product.findFirst({
        where: { tenantId, sku: p.sku },
      });

      if (existing) {
        productsByKey[p.key] = { ...existing, gstRate: p.gstRate };
        recordStat(stats, "Product", "skipped");
        continue;
      }

      const created = await prisma.product.create({
        data: {
          tenantId,
          sku: p.sku,
          name: p.name,
          description: p.description,
          price: p.price,
          isActive: true,
        },
      });
      productsByKey[p.key] = { ...created, gstRate: p.gstRate };
      recordStat(stats, "Product", "created");
    }

    // 5. Customers (5 converted accounts for Recent Customers & Top Customers widgets)
    const customerSeeds = [
      {
        key: "kaveri_cust",
        companyKey: "kaveri",
        name: "Raghavan Subramanian",
        email: "raghavan@kaveriprecision.example.in",
        status: "PREMIUM",
        revenue: 285000,
        lastContactDays: -2,
      },
      {
        key: "dakshin_cust",
        companyKey: "dakshin",
        name: "Meenakshi Sundaram",
        email: "meenakshi@dakshinfreight.example.in",
        status: "PREMIUM",
        revenue: 195000,
        lastContactDays: -4,
      },
      {
        key: "tiruppur_cust",
        companyKey: "tiruppur",
        name: "Karthikeyan Palanisamy",
        email: "karthik@tiruppurlooms.example.in",
        status: "ACTIVE",
        revenue: 142000,
        lastContactDays: -6,
      },
      {
        key: "malabar_cust",
        companyKey: "malabar",
        name: "Ananya Menon",
        email: "ananya@malabarorganics.example.in",
        status: "ACTIVE",
        revenue: 98000,
        lastContactDays: -9,
      },
      {
        key: "nilgiri_cust",
        companyKey: "nilgiri",
        name: "Vikramaditya Rao",
        email: "vikram@nilgiriliving.example.in",
        status: "ACTIVE",
        revenue: 64000,
        lastContactDays: -12,
      },
    ];

    const customersByKey = {};
    for (const c of customerSeeds) {
      const company = companiesByKey[c.companyKey];
      const { encrypted: encEmail, hash: emailHash } = encryptWithHash(c.email);
      const existing = await prisma.customer.findFirst({
        where: { tenantId, emailHash, deletedAt: null },
      });

      if (existing) {
        customersByKey[c.key] = { ...existing, plainName: c.name, plainCompany: company.plainName, plainEmail: c.email, state: company.state };
        recordStat(stats, "Customer", "skipped");
        continue;
      }

      const created = await prisma.customer.create({
        data: {
          tenantId,
          assignedToId: ownerUserId,
          companyId: company.id,
          name: encryptField(c.name),
          company: encryptField(company.plainName),
          email: encEmail,
          emailHash,
          status: c.status,
          revenue: c.revenue,
          lastContactAt: addDays(now, c.lastContactDays, 15, 0),
        },
      });
      customersByKey[c.key] = { ...created, plainName: c.name, plainCompany: company.plainName, plainEmail: c.email, state: company.state };
      recordStat(stats, "Customer", "created");
    }

    // 6. Leads (8 across all valid LeadStage enum values: NEW, CONTACTED, PROPOSAL_SENT, WON, LOST)
    // Note: Lead schema has no `leadScore` column; priority="HIGH" + high value highlights hot leads.
    const leadSeeds = [
      {
        key: "suryagrid_lead",
        companyKey: "suryagrid",
        name: "Prakash Natarajan",
        email: "prakash@suryagrid.example.in",
        phone: "+91 98421 55102",
        source: "Website",
        stage: "PROPOSAL_SENT",
        priority: "HIGH",
        value: 320000,
        closeDays: 8,
        tags: ["Solar", "Hot Lead", "Multi-Branch"],
      },
      {
        key: "chola_lead",
        companyKey: "chola",
        name: "Senthil Murugan",
        email: "senthil@cholaauto.example.in",
        phone: "+91 94430 88214",
        source: "Referral",
        stage: "CONTACTED",
        priority: "HIGH",
        value: 450000,
        closeDays: 14,
        tags: ["Automotive", "Hot Lead", "Enterprise"],
      },
      {
        key: "vayucloud_lead",
        companyKey: "vayucloud",
        name: "Divya Krishnan",
        email: "divya@vayucloud.example.in",
        phone: "+91 90001 34789",
        source: "LinkedIn",
        stage: "PROPOSAL_SENT",
        priority: "HIGH",
        value: 240000,
        closeDays: 5,
        tags: ["SaaS", "Fast Track"],
      },
      {
        key: "tiruppur_lead",
        companyKey: "tiruppur",
        name: "Suresh Babu",
        email: "suresh@tiruppurlooms.example.in",
        phone: "+91 98940 21904",
        source: "Trade Show",
        stage: "NEW",
        priority: "MEDIUM",
        value: 115000,
        closeDays: 21,
        tags: ["Textiles", "Export"],
      },
      {
        key: "nilgiri_lead",
        companyKey: "nilgiri",
        name: "Neha Deshmukh",
        email: "neha@nilgiriliving.example.in",
        phone: "+91 99002 66418",
        source: "Instagram",
        stage: "CONTACTED",
        priority: "MEDIUM",
        value: 95000,
        closeDays: 16,
        tags: ["Interiors", "Studio"],
      },
      {
        key: "malabar_lead",
        companyKey: "malabar",
        name: "Arjun Nair",
        email: "arjun@malabarorganics.example.in",
        phone: "+91 94471 50321",
        source: "Direct",
        stage: "NEW",
        priority: "LOW",
        value: 68000,
        closeDays: 28,
        tags: ["Organic", "Retail"],
      },
      {
        key: "kaveri_lead",
        companyKey: "kaveri",
        name: "Raghavan Subramanian",
        email: "raghavan@kaveriprecision.example.in",
        phone: "+91 98430 11245",
        source: "Referral",
        stage: "WON",
        priority: "HIGH",
        value: 285000,
        closeDays: -4,
        customerKey: "kaveri_cust",
        isConverted: true,
        tags: ["Manufacturing", "Converted"],
      },
      {
        key: "dakshin_lost_lead",
        companyKey: "dakshin",
        name: "Balaji Venkataraman",
        email: "balaji@dakshinfreight.example.in",
        phone: "+91 98401 77430",
        source: "Cold Call",
        stage: "LOST",
        priority: "LOW",
        value: 82000,
        closeDays: -10,
        tags: ["Logistics", "Budget Deferred"],
      },
    ];

    const leadsByKey = {};
    for (const l of leadSeeds) {
      const company = companiesByKey[l.companyKey];
      const { encrypted: encEmail, hash: emailHash } = encryptWithHash(l.email);
      const existing = await prisma.lead.findFirst({
        where: { tenantId, emailHash, deletedAt: null },
      });

      if (existing) {
        leadsByKey[l.key] = { ...existing, plainName: l.name, plainCompany: company.plainName };
        recordStat(stats, "Lead", "skipped");
        continue;
      }

      const created = await prisma.lead.create({
        data: {
          tenantId,
          assignedToId: ownerUserId,
          createdById: ownerUserId,
          updatedById: ownerUserId,
          companyId: company.id,
          customerId: l.customerKey ? customersByKey[l.customerKey].id : null,
          name: encryptField(l.name),
          company: encryptField(company.plainName),
          email: encEmail,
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
      leadsByKey[l.key] = { ...created, plainName: l.name, plainCompany: company.plainName };
      recordStat(stats, "Lead", "created");
    }

    // 7. Deals (10 spread across all DealStage enum values, INR ₹25,000 – ₹4,50,000)
    const dealSeeds = [
      {
        key: "deal_kaveri_won",
        name: "Kaveri Annual CRM Rollout",
        companyKey: "kaveri",
        customerKey: "kaveri_cust",
        leadKey: "kaveri_lead",
        value: 285000,
        stage: "WON",
        probability: 100,
        closeDays: -4,
        status: "WON",
        source: "Referral",
        description: "Multi-plant CRM deployment with ERP lead sync and team onboarding.",
      },
      {
        key: "deal_dakshin_won",
        name: "Dakshin Fleet Sales Desk",
        companyKey: "dakshin",
        customerKey: "dakshin_cust",
        value: 195000,
        stage: "WON",
        probability: 100,
        closeDays: -8,
        status: "WON",
        source: "Direct",
        description: "Centralized enquiry desk and contract renewal tracking.",
      },
      {
        key: "deal_chola_neg",
        name: "Chola EV Vendor Pipeline",
        companyKey: "chola",
        leadKey: "chola_lead",
        value: 450000,
        stage: "NEGOTIATION",
        probability: 75,
        closeDays: 6,
        status: "OPEN",
        source: "Referral",
        description: "Enterprise CRM setup with 25 seats and quotation automation.",
      },
      {
        key: "deal_suryagrid_neg",
        name: "SuryaGrid Solar EPC Tracker",
        companyKey: "suryagrid",
        leadKey: "suryagrid_lead",
        value: 320000,
        stage: "NEGOTIATION",
        probability: 80,
        closeDays: 3,
        status: "OPEN",
        source: "Website",
        description: "Site-survey to commissioning workflow and GST invoicing.",
      },
      {
        key: "deal_vayucloud_prop",
        name: "VayuCloud Inside Sales Expansion",
        companyKey: "vayucloud",
        leadKey: "vayucloud_lead",
        value: 240000,
        stage: "PROPOSAL",
        probability: 60,
        closeDays: -2, // Overdue close date for testing
        status: "OPEN",
        source: "LinkedIn",
        description: "Annual license upgrade with WhatsApp lead routing.",
      },
      {
        key: "deal_tiruppur_prop",
        name: "Tiruppur Export Buyer CRM",
        companyKey: "tiruppur",
        customerKey: "tiruppur_cust",
        leadKey: "tiruppur_lead",
        value: 142000,
        stage: "PROPOSAL",
        probability: 55,
        closeDays: 10,
        status: "OPEN",
        source: "Trade Show",
        description: "Sample follow-ups and seasonal buyer quote management.",
      },
      {
        key: "deal_nilgiri_qual",
        name: "Nilgiri Studio Client Portal",
        companyKey: "nilgiri",
        customerKey: "nilgiri_cust",
        leadKey: "nilgiri_lead",
        value: 95000,
        stage: "PROPOSAL",
        probability: 40,
        closeDays: 15,
        status: "OPEN",
        source: "Instagram",
        description: "Turnkey interior project milestones and client approvals.",
      },
      {
        key: "deal_malabar_qual",
        name: "Malabar Distributor Ordering",
        companyKey: "malabar",
        customerKey: "malabar_cust",
        leadKey: "malabar_lead",
        value: 68000,
        stage: "PROPOSAL",
        probability: 35,
        closeDays: -1, // Overdue close date for testing
        status: "OPEN",
        source: "Direct",
        description: "Regional distributor follow-up cadence and repeat order reminders.",
      },
      {
        key: "deal_kaveri_new",
        name: "Kaveri Quarterly Retainer Add-On",
        companyKey: "kaveri",
        customerKey: "kaveri_cust",
        value: 45000,
        stage: "PROPOSAL",
        probability: 25,
        closeDays: 22,
        status: "OPEN",
        source: "Referral",
        description: "Dedicated report tuning and workflow review retainer.",
      },
      {
        key: "deal_dakshin_lost",
        name: "Dakshin Branch SMS Pack",
        companyKey: "dakshin",
        leadKey: "dakshin_lost_lead",
        value: 25000,
        stage: "LOST",
        probability: 0,
        closeDays: -10,
        status: "LOST",
        lostReason: "Deferred to next financial year due to fleet budget reprioritization.",
        source: "Cold Call",
        description: "Optional SMS alert add-on for regional branch hubs.",
      },
    ];

    const dealsByKey = {};
    for (const d of dealSeeds) {
      const existing = await prisma.deal.findFirst({
        where: { tenantId, name: d.name, deletedAt: null },
      });

      if (existing) {
        dealsByKey[d.key] = existing;
        recordStat(stats, "Deal", "skipped");
        continue;
      }

      const created = await prisma.deal.create({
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
      dealsByKey[d.key] = created;
      recordStat(stats, "Deal", "created");
    }

    // 8. Tasks (8 with pending, in-progress, completed, and overdue due dates)
    const taskSeeds = [
      {
        title: "Send revised GST breakup to Chola Auto Ancillaries",
        description: "Include 25-user annual license slab discount and implementation timeline.",
        dueDays: -2,
        priority: "HIGH",
        status: "OVERDUE",
        progress: 40,
        dealKey: "deal_chola_neg",
        leadKey: "chola_lead",
      },
      {
        title: "Confirm rooftop EPC workflow demo with SuryaGrid",
        description: "Share meeting link and prepare sample site-survey checklist.",
        dueDays: 0,
        priority: "HIGH",
        status: "IN_PROGRESS",
        progress: 60,
        dealKey: "deal_suryagrid_neg",
        leadKey: "suryagrid_lead",
      },
      {
        title: "Follow up on VayuCloud proposal review",
        description: "Check with Divya regarding legal approval on annual SLA clauses.",
        dueDays: -1,
        priority: "HIGH",
        status: "OVERDUE",
        progress: 20,
        dealKey: "deal_vayucloud_prop",
        leadKey: "vayucloud_lead",
      },
      {
        title: "Prepare export sample tracker for Tiruppur Looms",
        description: "Map buyer follow-up stages and seasonal reorder alerts.",
        dueDays: 2,
        priority: "MEDIUM",
        status: "PENDING",
        progress: 0,
        dealKey: "deal_tiruppur_prop",
        leadKey: "tiruppur_lead",
      },
      {
        title: "Schedule kickoff workshop with Kaveri Precision",
        description: "Coordinate dates for Coimbatore Plant 1 sales team onboarding.",
        dueDays: -3,
        priority: "MEDIUM",
        status: "COMPLETED",
        progress: 100,
        dealKey: "deal_kaveri_won",
        customerKey: "kaveri_cust",
      },
      {
        title: "Collect GSTIN & billing address from Nilgiri Living",
        description: "Needed before generating next phase milestone invoice.",
        dueDays: 4,
        priority: "MEDIUM",
        status: "IN_PROGRESS",
        progress: 50,
        dealKey: "deal_nilgiri_qual",
        customerKey: "nilgiri_cust",
      },
      {
        title: "Call Malabar Organics about distributor catalogue",
        description: "Confirm SKU count for bulk pricing import template.",
        dueDays: 6,
        priority: "LOW",
        status: "PENDING",
        progress: 0,
        dealKey: "deal_malabar_qual",
        leadKey: "malabar_lead",
      },
      {
        title: "Send quarterly usage summary to Dakshin Freight",
        description: "Highlight team follow-up turnaround time improvements.",
        dueDays: 10,
        priority: "LOW",
        status: "PENDING",
        progress: 0,
        dealKey: "deal_dakshin_won",
        customerKey: "dakshin_cust",
      },
    ];

    for (const t of taskSeeds) {
      const existing = await prisma.task.findFirst({
        where: { tenantId, title: t.title, deletedAt: null },
      });

      if (existing) {
        recordStat(stats, "Task", "skipped");
        continue;
      }

      const isCompleted = t.status === "COMPLETED";
      await prisma.task.create({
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
      recordStat(stats, "Task", "created");
    }

    // 9. Meetings (6 around today: -5 to +7 days, with 2 non-overlapping meetings today)
    const meetingSeeds = [
      {
        title: "Kaveri Precision Post-Launch Check-in",
        dayOffset: -5,
        startHour: 11,
        durationMin: 45,
        isOnline: true,
        location: "Google Meet",
        status: "COMPLETED",
        type: "MEETING",
        description: "Reviewed initial user adoption and dashboard metrics with Plant 1 leads.",
        meetingNotes: "Sales team requested one extra report filter by product category.",
        dealKey: "deal_kaveri_won",
        customerKey: "kaveri_cust",
      },
      {
        title: "Dakshin Freight Billing Review Call",
        dayOffset: -2,
        startHour: 15,
        durationMin: 30,
        isOnline: true,
        location: "Phone Call",
        status: "COMPLETED",
        type: "CALL",
        description: "Confirmed receipt of invoice and discussed Q1 renewal plan.",
        meetingNotes: "Finance team cleared full payment via NEFT.",
        dealKey: "deal_dakshin_won",
        customerKey: "dakshin_cust",
      },
      {
        title: "SuryaGrid Renewables Solution Walkthrough",
        dayOffset: 0,
        startHour: 11,
        durationMin: 45,
        isOnline: true,
        location: "Google Meet",
        status: "SCHEDULED",
        type: "MEETING",
        description: "Live walkthrough of pipeline stages and site-visit scheduling.",
        dealKey: "deal_suryagrid_neg",
        leadKey: "suryagrid_lead",
      },
      {
        title: "Chola Auto Ancillaries Commercial Discussion",
        dayOffset: 0,
        startHour: 16,
        durationMin: 45,
        isOnline: false,
        location: "SIPCOT Phase II, Hosur Office",
        status: "SCHEDULED",
        type: "MEETING",
        description: "Finalize annual license tier and implementation milestones.",
        dealKey: "deal_chola_neg",
        leadKey: "chola_lead",
      },
      {
        title: "VayuCloud Legal & Security Follow-up",
        dayOffset: 3,
        startHour: 14,
        durationMin: 30,
        isOnline: true,
        location: "Zoom Meeting",
        status: "SCHEDULED",
        type: "FOLLOW_UP",
        description: "Address data residency and role-permission questions.",
        dealKey: "deal_vayucloud_prop",
        leadKey: "vayucloud_lead",
      },
      {
        title: "Tiruppur Looms Export Team Discovery",
        dayOffset: 7,
        startHour: 10,
        durationMin: 60,
        isOnline: false,
        location: "Avinashi Road Studio, Tiruppur",
        status: "SCHEDULED",
        type: "MEETING",
        description: "Understand buyer enquiry intake from trade shows and email.",
        dealKey: "deal_tiruppur_prop",
        leadKey: "tiruppur_lead",
      },
    ];

    for (const m of meetingSeeds) {
      const existing = await prisma.meeting.findFirst({
        where: { tenantId, title: m.title },
      });

      if (existing) {
        recordStat(stats, "Meeting", "skipped");
        continue;
      }

      const startTime = addDays(now, m.dayOffset, m.startHour, 0);
      const endTime = addMinutes(startTime, m.durationMin);

      await prisma.meeting.create({
        data: {
          tenantId,
          title: m.title,
          startTime,
          endTime,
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
      recordStat(stats, "Meeting", "created");
    }

    // 10. Notes (6 concise human-readable sales notes linked to leads)
    const noteSeeds = [
      {
        leadKey: "suryagrid_lead",
        isPinned: true,
        message: "Decision maker Prakash wants automated reminders for site-survey engineers before signing.",
      },
      {
        leadKey: "chola_lead",
        isPinned: true,
        message: "Team currently tracks 180+ enquiries in spreadsheets; strong urgency to switch before Q2.",
      },
      {
        leadKey: "vayucloud_lead",
        isPinned: false,
        message: "Requested side-by-side comparison of 10-user vs 20-user annual pricing slabs.",
      },
      {
        leadKey: "tiruppur_lead",
        isPinned: false,
        message: "Trade show follow-ups need multi-currency notes for European knitwear buyers.",
      },
      {
        leadKey: "nilgiri_lead",
        isPinned: false,
        message: "Prefers WhatsApp summary links alongside formal PDF quotations.",
      },
      {
        leadKey: "kaveri_lead",
        isPinned: false,
        message: "Converted cleanly after Plant 1 pilot; very positive feedback on pipeline clarity.",
      },
    ];

    for (const n of noteSeeds) {
      const leadId = leadsByKey[n.leadKey].id;
      const existing = await prisma.note.findFirst({
        where: { tenantId, leadId, message: n.message },
      });

      if (existing) {
        recordStat(stats, "Note", "skipped");
        continue;
      }

      await prisma.note.create({
        data: {
          tenantId,
          leadId,
          userId: ownerUserId,
          message: n.message,
          isPinned: n.isPinned,
          isInternal: true,
        },
      });
      recordStat(stats, "Note", "created");
    }

    // 11. Quotations (5: DRAFT, SENT valid future, SENT past expiry for EXPIRED check, APPROVED, REJECTED)
    const quotationSeeds = [
      {
        key: "qt_0001",
        quoteNumber: "QT-0001",
        leadKey: "tiruppur_lead",
        customerKey: "tiruppur_cust",
        dealKey: "deal_tiruppur_prop",
        client: "Tiruppur Looms & Knits",
        status: "DRAFT",
        validDays: 14,
        discount: 0,
        items: [
          { name: productsByKey.crm_setup.name, quantity: 1, unitPrice: 75000, taxRate: 18 },
          { name: productsByKey.whatsapp_addon.name, quantity: 1, unitPrice: 35000, taxRate: 18 },
        ],
        notes: "Draft proposal prepared for buyer sample tracking workflow.",
      },
      {
        key: "qt_0002",
        quoteNumber: "QT-0002",
        leadKey: "suryagrid_lead",
        dealKey: "deal_suryagrid_neg",
        client: "SuryaGrid Renewables",
        status: "SENT",
        validDays: 12,
        discount: 10000,
        items: [
          { name: productsByKey.annual_sub.name, quantity: 2, unitPrice: 120000, taxRate: 18 },
          { name: productsByKey.crm_setup.name, quantity: 1, unitPrice: 75000, taxRate: 18 },
        ],
        notes: "Includes two regional sales branches and site-visit onboarding.",
      },
      {
        key: "qt_0003",
        quoteNumber: "QT-0003",
        leadKey: "vayucloud_lead",
        dealKey: "deal_vayucloud_prop",
        client: "VayuCloud Systems",
        status: "SENT", // Past validTill so API GET dynamically flags it EXPIRED
        validDays: -4,
        discount: 0,
        items: [
          { name: productsByKey.annual_sub.name, quantity: 1, unitPrice: 120000, taxRate: 18 },
          { name: productsByKey.sales_training.name, quantity: 2, unitPrice: 25000, taxRate: 18 },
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
        status: "APPROVED",
        validDays: 20,
        discount: 5000,
        items: [
          { name: productsByKey.annual_sub.name, quantity: 1, unitPrice: 120000, taxRate: 18 },
          { name: productsByKey.crm_setup.name, quantity: 1, unitPrice: 75000, taxRate: 18 },
          { name: productsByKey.amc_retainer.name, quantity: 1, unitPrice: 45000, taxRate: 18 },
        ],
        notes: "Approved by procurement team. Proceeding to kickoff and billing.",
      },
      {
        key: "qt_0005",
        quoteNumber: "QT-0005",
        leadKey: "dakshin_lost_lead",
        dealKey: "deal_dakshin_lost",
        client: "Dakshin Freight Lines",
        status: "REJECTED",
        validDays: -12,
        discount: 0,
        items: [
          { name: productsByKey.sales_training.name, quantity: 1, unitPrice: 25000, taxRate: 18 },
        ],
        notes: "Client deferred optional add-on to next fiscal year.",
      },
    ];

    const quotationsByKey = {};
    for (const q of quotationSeeds) {
      const existing = await prisma.quotation.findUnique({
        where: { tenantId_quoteNumber: { tenantId, quoteNumber: q.quoteNumber } },
      });

      if (existing) {
        quotationsByKey[q.key] = existing;
        recordStat(stats, "Quotation", "skipped");
        continue;
      }

      const subtotal = q.items.reduce((sum, it) => sum + it.quantity * it.unitPrice, 0);
      const taxable = Math.max(0, subtotal - q.discount);
      const tax = Math.round(taxable * 0.18);
      const total = taxable + tax;

      const created = await prisma.quotation.create({
        data: {
          tenantId,
          leadId: leadsByKey[q.leadKey].id,
          customerId: q.customerKey ? customersByKey[q.customerKey].id : null,
          dealId: q.dealKey ? dealsByKey[q.dealKey].id : null,
          assignedToId: ownerUserId,
          quoteNumber: q.quoteNumber,
          client: encryptField(q.client),
          amount: total,
          discount: q.discount,
          tax,
          status: q.status,
          validTill: addDays(now, q.validDays, 23, 59),
          items: q.items,
          notes: encryptField(q.notes),
        },
      });
      quotationsByKey[q.key] = created;
      recordStat(stats, "Quotation", "created");
    }

    // 12. Invoices (5: PAID, PARTIALLY_PAID, SENT, OVERDUE, DRAFT) + Payments (2)
    const invoiceSeeds = [
      {
        key: "inv_1",
        seq: 1,
        customerKey: "kaveri_cust",
        companyKey: "kaveri",
        dealKey: "deal_kaveri_won",
        quotationKey: "qt_0004",
        invoiceDaysAgo: -18,
        dueDaysOffset: -3,
        status: "PAID",
        paymentTerms: "NET_15",
        notes: "Full payment received via NEFT. Thank you!",
        items: [
          {
            productId: productsByKey.annual_sub.id,
            name: productsByKey.annual_sub.name,
            quantity: 1,
            unit: "license",
            unitPrice: 120000,
            taxRate: 18,
          },
          {
            productId: productsByKey.crm_setup.id,
            name: productsByKey.crm_setup.name,
            quantity: 1,
            unit: "service",
            unitPrice: 75000,
            taxRate: 18,
          },
        ],
        payment: {
          paymentNumber: `PAY-${currentYear}-000001`,
          mode: "FULL",
          method: "BANK_TRANSFER",
          daysAgo: -10,
          referenceNumber: `NEFT${currentYear}DEMO001`,
          notes: "Full settlement for Kaveri Annual CRM Rollout.",
        },
      },
      {
        key: "inv_2",
        seq: 2,
        customerKey: "dakshin_cust",
        companyKey: "dakshin",
        dealKey: "deal_dakshin_won",
        invoiceDaysAgo: -12,
        dueDaysOffset: 3,
        status: "PARTIALLY_PAID",
        paymentTerms: "NET_15",
        notes: "50% advance received; balance due upon final UAT sign-off.",
        items: [
          {
            productId: productsByKey.annual_sub.id,
            name: productsByKey.annual_sub.name,
            quantity: 1,
            unit: "license",
            unitPrice: 120000,
            taxRate: 18,
          },
          {
            productId: productsByKey.whatsapp_addon.id,
            name: productsByKey.whatsapp_addon.name,
            quantity: 1,
            unit: "addon",
            unitPrice: 35000,
            taxRate: 18,
          },
        ],
        payment: {
          paymentNumber: `PAY-${currentYear}-000002`,
          mode: "HALF",
          method: "UPI",
          daysAgo: -9,
          referenceNumber: `UPI${currentYear}DEMO002`,
          notes: "Advance 50% milestone payment received.",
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
          {
            productId: productsByKey.crm_setup.id,
            name: productsByKey.crm_setup.name,
            quantity: 1,
            unit: "service",
            unitPrice: 75000,
            taxRate: 18,
          },
        ],
      },
      {
        key: "inv_4",
        seq: 4,
        customerKey: "malabar_cust",
        companyKey: "malabar",
        dealKey: "deal_malabar_qual",
        invoiceDaysAgo: -22,
        dueDaysOffset: -7, // Past dueDate with positive balance
        status: "OVERDUE",
        paymentTerms: "NET_15",
        notes: "Friendly payment reminder queued for follow-up call.",
        items: [
          {
            productId: productsByKey.amc_retainer.id,
            name: productsByKey.amc_retainer.name,
            quantity: 1,
            unit: "quarter",
            unitPrice: 45000,
            taxRate: 18,
          },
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
          {
            productId: productsByKey.sales_training.id,
            name: productsByKey.sales_training.name,
            quantity: 2,
            unit: "day",
            unitPrice: 25000,
            taxRate: 18,
          },
        ],
      },
    ];

    const invoicesByKey = {};
    for (const inv of invoiceSeeds) {
      const invoiceNumber = `${invoicePrefix}-${currentYear}-${String(inv.seq).padStart(6, "0")}`;
      const existing = await prisma.invoice.findUnique({
        where: { tenantId_invoiceNumber: { tenantId, invoiceNumber } },
      });

      if (existing) {
        invoicesByKey[inv.key] = existing;
        recordStat(stats, "Invoice", "skipped");
        continue;
      }

      const company = companiesByKey[inv.companyKey];
      const customer = customersByKey[inv.customerKey];
      const isInterState = company.state.trim().toLowerCase() !== orgState;

      const baseCalc = calculateInvoiceTotals({ items: inv.items, isInterState, paidAmount: 0 });
      let initialPaid = 0;
      if (inv.payment) {
        initialPaid =
          inv.payment.mode === "FULL"
            ? baseCalc.totalAmount
            : Math.round(baseCalc.totalAmount / 2);
      }

      const calc = calculateInvoiceTotals({
        items: inv.items,
        isInterState,
        paidAmount: initialPaid,
      });

      const created = await prisma.invoice.create({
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
            create: calc.items,
          },
        },
      });
      invoicesByKey[inv.key] = created;
      recordStat(stats, "Invoice", "created");

      if (inv.payment) {
        const existingPay = await prisma.payment.findUnique({
          where: {
            tenantId_paymentNumber: { tenantId, paymentNumber: inv.payment.paymentNumber },
          },
        });
        if (existingPay) {
          recordStat(stats, "Payment", "skipped");
        } else {
          await prisma.payment.create({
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
          recordStat(stats, "Payment", "created");
        }
      }
    }

    // 13. Keep InvoiceCounter strictly ahead of seeded invoice numbers (prevents collisions)
    const minCounterValue = invoiceSeeds.length;
    const existingCounter = await prisma.invoiceCounter.findUnique({ where: { tenantId } });
    if (!existingCounter) {
      await prisma.invoiceCounter.create({
        data: { tenantId, current: minCounterValue },
      });
      recordStat(stats, "InvoiceCounter", "created");
    } else if (existingCounter.current < minCounterValue) {
      await prisma.invoiceCounter.update({
        where: { tenantId },
        data: { current: minCounterValue },
      });
      recordStat(stats, "InvoiceCounter", "updated");
    } else {
      recordStat(stats, "InvoiceCounter", "skipped");
    }

    // 14. RevenueTarget for current month & year (₹8,00,000 vs ₹4,80,000 won deals = 60% progress)
    const { start: monthStart, end: monthEnd } = getCurrentMonthBounds(now);
    const existingTarget = await prisma.revenueTarget.findFirst({
      where: {
        tenantId,
        periodType: "MONTHLY",
        startDate: { gte: new Date(monthStart.getTime() - 86_400_000), lte: new Date(monthStart.getTime() + 86_400_000) },
      },
    });

    if (existingTarget) {
      recordStat(stats, "RevenueTarget", "skipped");
    } else {
      await prisma.revenueTarget.updateMany({
        where: { tenantId, isActive: true },
        data: { isActive: false },
      });
      await prisma.revenueTarget.create({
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
      recordStat(stats, "RevenueTarget", "created");
    }

    // 15. TimelineEvents (8 clean human-readable entries)
    const timelineSeeds = [
      {
        action: "Lead Created",
        description: "Captured new inbound enquiry from SuryaGrid Renewables.",
        leadKey: "suryagrid_lead",
        companyKey: "suryagrid",
        daysAgo: -11,
      },
      {
        action: "Proposal Sent",
        description: "Sent quotation QT-0002 to SuryaGrid Renewables for review.",
        leadKey: "suryagrid_lead",
        dealKey: "deal_suryagrid_neg",
        daysAgo: -6,
      },
      {
        action: "Deal Moved to Negotiation",
        description: "Chola EV Vendor Pipeline progressed to negotiation stage.",
        leadKey: "chola_lead",
        dealKey: "deal_chola_neg",
        daysAgo: -5,
      },
      {
        action: "Lead Converted",
        description: "Converted Kaveri Precision Components into an active customer account.",
        leadKey: "kaveri_lead",
        customerKey: "kaveri_cust",
        companyKey: "kaveri",
        daysAgo: -4,
      },
      {
        action: "Deal Won",
        description: "Closed Kaveri Annual CRM Rollout worth ₹2,85,000.",
        dealKey: "deal_kaveri_won",
        customerKey: "kaveri_cust",
        daysAgo: -4,
      },
      {
        action: "Payment Recorded",
        description: "Received full bank transfer payment for Kaveri Precision invoice.",
        invoiceKey: "inv_1",
        customerKey: "kaveri_cust",
        daysAgo: -10,
      },
      {
        action: "Payment Recorded",
        description: "Received 50% advance payment via UPI from Dakshin Freight Lines.",
        invoiceKey: "inv_2",
        customerKey: "dakshin_cust",
        daysAgo: -9,
      },
      {
        action: "Invoice Created",
        description: "Prepared draft invoice for Nilgiri Living Interiors training workshop.",
        invoiceKey: "inv_5",
        customerKey: "nilgiri_cust",
        daysAgo: 0,
      },
    ];

    for (const ev of timelineSeeds) {
      const existing = await prisma.timelineEvent.findFirst({
        where: { tenantId, action: ev.action, description: ev.description },
      });

      if (existing) {
        recordStat(stats, "TimelineEvent", "skipped");
        continue;
      }

      await prisma.timelineEvent.create({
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
      recordStat(stats, "TimelineEvent", "created");
    }

    // 16. Clean non-secret summary
    console.log("\n[seed-demo-data] Demo CRM sample data completed (idempotent).");
    console.log("------------------------------------------------------------");
    console.log(`Tenant Slug     : ${tenant.slug}`);
    console.log(`Workspace Name  : ${tenant.name}`);
    console.log(`Encryption Mode : ${encryptionMode}`);
    console.log(`Reset Mode      : ${RESET_FLAG ? "enabled (--reset-demo)" : "off"}`);
    console.log("Record Summary  :");
    for (const [model, counts] of Object.entries(stats)) {
      console.log(
        `  - ${model.padEnd(22)} created=${counts.created}, updated=${counts.updated}, skipped=${counts.skipped}`
      );
    }
    console.log("------------------------------------------------------------\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(
    `\n[seed-demo-data] FAILED: ${err instanceof Error ? err.message : String(err)}`
  );
  process.exit(1);
});
