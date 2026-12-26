import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import {
  assertSafeDatabaseCommand,
  formatDatabaseSafetySummary,
} from "../lib/shared/database-safety.mjs";
import {
  addDays,
  addMinutes,
  calculateQuotationTotals,
  DEMO_COMPANY_SEEDS,
  DEMO_CUSTOMER_SEEDS,
  DEMO_DEAL_SEEDS,
  DEMO_INVOICE_SEEDS,
  DEMO_LEAD_SEEDS,
  DEMO_MEETING_SEEDS,
  DEMO_NOTE_SEEDS,
  DEMO_PROJECT_SEEDS,
  DEMO_QUOTATION_SEEDS,
  DEMO_REVENUE_TARGET_MONTHLY,
  DEMO_TASK_SEEDS,
  DEMO_TENANT_SLUG,
  DEMO_TIMELINE_SEEDS,
  DEMO_WORKSPACE_FALLBACK_NAME,
  formatDemoInvoiceNumber,
  getCurrentMonthBounds,
  resolveCatalogItems,
} from "../lib/shared/demo-seed-dataset.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(WEB_ROOT, ".env.local");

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
// FK-safe deletion order honoring all onDelete: Restrict constraints.
// ---------------------------------------------------------------------------
async function resetDemoCrmData(prisma, tenantId) {
  const deleted = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.simpluxe_demo_reset', 'true', true)`;
    const allocations = await tx.projectPaymentAllocation.deleteMany({ where: { tenantId } });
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
    const schedules = await tx.projectPaymentSchedule.deleteMany({ where: { tenantId } });
    const milestones = await tx.projectMilestone.deleteMany({ where: { tenantId } });
    const projects = await tx.project.deleteMany({ where: { tenantId } });
    const quotations = await tx.quotation.deleteMany({ where: { tenantId } });
    const deals = await tx.deal.deleteMany({ where: { tenantId } });
    const leads = await tx.lead.deleteMany({ where: { tenantId } });
    const customers = await tx.customer.deleteMany({ where: { tenantId } });
    const companies = await tx.company.deleteMany({ where: { tenantId } });
    const revenueTargets = await tx.revenueTarget.deleteMany({ where: { tenantId } });
    const invoiceCounters = await tx.invoiceCounter.deleteMany({ where: { tenantId } });

    return {
      ProjectPaymentAllocation: allocations.count,
      Payment: payments.count,
      InvoiceItem: invoiceItems.count,
      TimelineEvent: timelineEvents.count,
      Note: notes.count,
      Attachment: attachments.count,
      Task: tasks.count,
      Meeting: meetings.count,
      Invoice: invoices.count,
      ProjectPaymentSchedule: schedules.count,
      ProjectMilestone: milestones.count,
      Project: projects.count,
      Quotation: quotations.count,
      Deal: deals.count,
      Lead: leads.count,
      Customer: customers.count,
      Company: companies.count,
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
        OR: [{ isOrgOwner: true }, { role: { name: "ADMIN" } }],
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

    // 3. Companies
    const companiesByKey = {};
    for (const c of DEMO_COMPANY_SEEDS) {
      const { encrypted: encName, hash: nameHash } = encryptWithHash(c.name);
      const existing = await prisma.company.findFirst({
        where: { tenantId, nameHash, deletedAt: null },
      });

      if (existing) {
        companiesByKey[c.key] = { ...existing, plainName: c.name, state: c.state, address: c.address };
        recordStat(stats, "Company", "skipped");
        continue;
      }

      const created = await prisma.company.create({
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
      companiesByKey[c.key] = { ...created, plainName: c.name, state: c.state, address: c.address };
      recordStat(stats, "Company", "created");
    }

    // 4. Customers
    const customersByKey = {};
    for (const c of DEMO_CUSTOMER_SEEDS) {
      const company = companiesByKey[c.companyKey];
      const { encrypted: encEmail, hash: emailHash } = encryptWithHash(c.email);
      const existing = await prisma.customer.findFirst({
        where: { tenantId, emailHash, deletedAt: null },
      });

      if (existing) {
        customersByKey[c.key] = {
          ...existing,
          plainName: c.name,
          plainCompany: company.plainName,
          plainEmail: c.email,
          state: company.state,
        };
        recordStat(stats, "Customer", "skipped");
        continue;
      }

      const created = await prisma.customer.create({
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
      customersByKey[c.key] = {
        ...created,
        plainName: c.name,
        plainCompany: company.plainName,
        plainEmail: c.email,
        state: company.state,
      };
      recordStat(stats, "Customer", "created");
    }

    // 5. Leads
    const leadsByKey = {};
    for (const l of DEMO_LEAD_SEEDS) {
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
          followUpAt: typeof l.followUpDays === "number" ? addDays(now, l.followUpDays, 11, 0) : null,
          serviceRequired: l.serviceRequired ?? null,
          tags: l.tags,
          isConverted: Boolean(l.isConverted),
          convertedAt: l.isConverted ? addDays(now, -4, 16, 30) : null,
          lastActivityAt: addDays(now, Math.min(0, l.closeDays > 0 ? -1 : l.closeDays), 14, 0),
        },
      });
      leadsByKey[l.key] = { ...created, plainName: l.name, plainCompany: company.plainName };
      recordStat(stats, "Lead", "created");
    }

    // 6. Deals
    const dealsByKey = {};
    for (const d of DEMO_DEAL_SEEDS) {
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

    // 7. Projects (1:1 for WON deals) + Milestones + Payment Schedules
    const projectsByKey = {};
    for (const p of DEMO_PROJECT_SEEDS) {
      const dealId = dealsByKey[p.dealKey].id;
      const existing = await prisma.project.findUnique({ where: { dealId } });

      if (existing) {
        projectsByKey[p.key] = existing;
        recordStat(stats, "Project", "skipped");
        continue;
      }

      const createdProject = await prisma.project.create({
        data: {
          tenantId,
          dealId,
          companyId: companiesByKey[p.companyKey].id,
          customerId: customersByKey[p.customerKey].id,
          ownerId: ownerUserId,
          name: p.name,
          description: p.description,
          contractValue: p.contractValue,
          taxBasis: p.taxBasis,
          currency: tenant.currency || "INR",
          status: p.status,
          startDate: addDays(now, p.startDays, 9, 0),
          deadline: addDays(now, p.deadlineDays, 18, 0),
        },
      });
      projectsByKey[p.key] = createdProject;
      recordStat(stats, "Project", "created");

      const milestoneIdsByKey = {};
      for (const ms of p.milestones) {
        const createdMs = await prisma.projectMilestone.create({
          data: {
            tenantId,
            projectId: createdProject.id,
            title: ms.title,
            description: ms.description,
            amount: ms.amount,
            dueDate: addDays(now, ms.dueDays, 17, 0),
            status: ms.status,
            sortOrder: ms.sortOrder,
            completedAt: ms.status === "COMPLETED" ? addDays(now, ms.dueDays, 16, 0) : null,
          },
        });
        milestoneIdsByKey[ms.key] = createdMs.id;
        recordStat(stats, "ProjectMilestone", "created");
      }

      for (const sch of p.paymentSchedules) {
        await prisma.projectPaymentSchedule.create({
          data: {
            tenantId,
            projectId: createdProject.id,
            milestoneId: sch.milestoneKey ? milestoneIdsByKey[sch.milestoneKey] ?? null : null,
            name: sch.name,
            amount: sch.amount,
            currency: tenant.currency || "INR",
            dueDate: addDays(now, sch.dueDays, 23, 59),
            status: "SCHEDULED",
            notes: sch.notes,
            createdById: ownerUserId,
          },
        });
        recordStat(stats, "ProjectPaymentSchedule", "created");
      }
    }

    // 8. Tasks
    for (const t of DEMO_TASK_SEEDS) {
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
          projectId: t.projectKey ? projectsByKey[t.projectKey].id : null,
          relatedLeadId: t.leadKey ? leadsByKey[t.leadKey].id : null,
          relatedCustomerId: t.customerKey ? customersByKey[t.customerKey].id : null,
        },
      });
      recordStat(stats, "Task", "created");
    }

    // 9. Meetings
    for (const m of DEMO_MEETING_SEEDS) {
      const existing = await prisma.meeting.findFirst({
        where: { tenantId, title: m.title },
      });

      if (existing) {
        recordStat(stats, "Meeting", "skipped");
        continue;
      }

      const startTime = addDays(now, m.dayOffset, m.startHour, 0);
      await prisma.meeting.create({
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
      recordStat(stats, "Meeting", "created");
    }

    // 10. Notes
    for (const n of DEMO_NOTE_SEEDS) {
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

    // 11. Quotations
    const quotationsByKey = {};
    for (const q of DEMO_QUOTATION_SEEDS) {
      const existing = await prisma.quotation.findUnique({
        where: { tenantId_quoteNumber: { tenantId, quoteNumber: q.quoteNumber } },
      });

      if (existing) {
        quotationsByKey[q.key] = existing;
        recordStat(stats, "Quotation", "skipped");
        continue;
      }

      const resolvedItems = resolveCatalogItems(q.items);
      const totals = calculateQuotationTotals(resolvedItems, q.discount);

      const created = await prisma.quotation.create({
        data: {
          tenantId,
          leadId: leadsByKey[q.leadKey].id,
          customerId: q.customerKey ? customersByKey[q.customerKey].id : null,
          dealId: q.dealKey ? dealsByKey[q.dealKey].id : null,
          assignedToId: ownerUserId,
          quoteNumber: q.quoteNumber,
          client: encryptField(q.client) ?? q.client,
          projectTitle: q.projectTitle,
          projectDescription: q.projectDescription,
          customerPhone: encryptField(q.customerPhone),
          industry: q.industry,
          quotationDate: addDays(now, q.quoteDaysAgo, 10, 0),
          amount: totals.total,
          discount: totals.discount,
          tax: totals.tax,
          status: q.status,
          validTill: addDays(now, q.validDays, 23, 59),
          items: resolvedItems.map((it) => ({
            name: it.name,
            description: it.description,
            quantity: it.quantity,
            unit: it.unit,
            unitPrice: it.unitPrice,
            taxRate: it.taxRate,
          })),
          notes: encryptField(q.notes),
        },
      });
      quotationsByKey[q.key] = created;
      recordStat(stats, "Quotation", "created");
    }

    // 12. Invoices + Payments (canonical invoiceNumber format matches allocateInvoiceNumber)
    const invoicesByKey = {};
    let paymentSeq = 0;

    for (const inv of DEMO_INVOICE_SEEDS) {
      const invoiceNumber = formatDemoInvoiceNumber(invoicePrefix, currentYear, inv.seq);
      const existing = await prisma.invoice.findUnique({
        where: { tenantId_invoiceNumber: { tenantId, invoiceNumber } },
      });

      if (inv.payment) {
        paymentSeq += 1;
      }

      if (existing) {
        invoicesByKey[inv.key] = existing;
        recordStat(stats, "Invoice", "skipped");
        continue;
      }

      const company = companiesByKey[inv.companyKey];
      const customer = customersByKey[inv.customerKey];
      const resolvedItems = resolveCatalogItems(inv.items);
      const isInterState = company.state.trim().toLowerCase() !== orgState;

      const baseCalc = calculateInvoiceTotals({ items: resolvedItems, isInterState, paidAmount: 0 });
      const initialPaid = inv.payment
        ? inv.payment.mode === "FULL"
          ? baseCalc.totalAmount
          : Math.round(baseCalc.totalAmount / 2)
        : 0;

      const calc = calculateInvoiceTotals({
        items: resolvedItems,
        isInterState,
        paidAmount: initialPaid,
      });

      const created = await prisma.invoice.create({
        data: {
          tenantId,
          customerId: customer.id,
          companyId: company.id,
          dealId: inv.dealKey ? dealsByKey[inv.dealKey].id : null,
          projectId: inv.projectKey ? projectsByKey[inv.projectKey].id : null,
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
        const paymentNumber = `PAY-${currentYear}-${String(paymentSeq).padStart(6, "0")}`;
        const existingPay = await prisma.payment.findUnique({
          where: { tenantId_paymentNumber: { tenantId, paymentNumber } },
        });
        if (existingPay) {
          recordStat(stats, "Payment", "skipped");
        } else {
          await prisma.payment.create({
            data: {
              tenantId,
              invoiceId: created.id,
              projectId: inv.projectKey ? projectsByKey[inv.projectKey].id : null,
              paymentType: inv.payment.mode === "FULL" ? "FINAL" : "ADVANCE",
              paymentNumber,
              amount: initialPaid,
              currency: tenant.currency || "INR",
              paymentMethod: inv.payment.method,
              paymentDate: addDays(now, inv.payment.daysAgo, 14, 0),
              referenceNumber: `${inv.payment.referencePrefix}${currentYear}${inv.payment.referenceSuffix}`,
              notes: inv.payment.notes,
              status: "SUCCESS",
              createdById: ownerUserId,
            },
          });
          recordStat(stats, "Payment", "created");
        }
      }
    }

    // 13. Keep InvoiceCounter strictly ahead of seeded invoice numbers
    const minCounterValue = DEMO_INVOICE_SEEDS.length;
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

    // 14. RevenueTarget for current month
    const { start: monthStart, end: monthEnd } = getCurrentMonthBounds(now);
    const existingTarget = await prisma.revenueTarget.findFirst({
      where: {
        tenantId,
        periodType: "MONTHLY",
        startDate: {
          gte: new Date(monthStart.getTime() - 86_400_000),
          lte: new Date(monthStart.getTime() + 86_400_000),
        },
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
          value: DEMO_REVENUE_TARGET_MONTHLY,
          currency: tenant.currency || "INR",
          startDate: monthStart,
          endDate: monthEnd,
          isActive: true,
        },
      });
      recordStat(stats, "RevenueTarget", "created");
    }

    // 15. TimelineEvents
    for (const ev of DEMO_TIMELINE_SEEDS) {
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
          projectId: ev.projectKey ? projectsByKey[ev.projectKey].id : null,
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
        `  - ${model.padEnd(24)} created=${counts.created}, updated=${counts.updated}, skipped=${counts.skipped}`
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
