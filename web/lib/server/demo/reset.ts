import { encryptField, encryptWithHash } from "@/lib/server/encryption";
import { DEMO_CONFIG_KEY, DEMO_TENANT_SLUG } from "@/lib/server/demo/config";
import { calculateInvoiceTotals } from "@/lib/server/finance/invoice-calculation";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import {
  addDays,
  addMinutes,
  DEMO_COMPANY_SEEDS,
  DEMO_CUSTOMER_SEEDS,
  DEMO_DEAL_SEEDS,
  DEMO_LEAD_SEEDS,
  DEMO_MEETING_SEEDS,
  DEMO_NOTE_SEEDS,
  DEMO_PRODUCT_SEEDS,
  DEMO_TASK_SEEDS,
  DEMO_TIMELINE_SEEDS,
  DEMO_WORKSPACE_FALLBACK_NAME,
  getCurrentMonthBounds,
} from "./reset/seed-data";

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
    data: { resetInProgress: true },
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
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('simpluxe-demo-reset'))`;

        const tenantId = tenant.id;
        const ownerUserId = demoUser.id;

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
          RevenueTarget: delRevenueTargets.count,
          InvoiceCounter: delInvoiceCounters.count,
        };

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

        const companiesByKey: Record<string, { id: string; plainName: string; state: string; address: string }> = {};
        for (const c of DEMO_COMPANY_SEEDS) {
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

        const productsByKey: Record<string, { id: string | null; name: string }> = {};
        for (const p of DEMO_PRODUCT_SEEDS) {
          productsByKey[p.key] = { id: null, name: p.name };
        }

        const customersByKey: Record<string, { id: string; plainName: string; plainEmail: string }> = {};
        for (const c of DEMO_CUSTOMER_SEEDS) {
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

        const leadsByKey: Record<string, { id: string }> = {};
        for (const l of DEMO_LEAD_SEEDS) {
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

        const dealsByKey: Record<string, { id: string }> = {};
        for (const d of DEMO_DEAL_SEEDS) {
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

        for (const t of DEMO_TASK_SEEDS) {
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

        for (const m of DEMO_MEETING_SEEDS) {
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

        for (const n of DEMO_NOTE_SEEDS) {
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

        await tx.invoiceCounter.create({ data: { tenantId, current: invoiceSeeds.length } });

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

        for (const ev of DEMO_TIMELINE_SEEDS) {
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

        await tx.demoAccountConfig.update({
          where: { key: DEMO_CONFIG_KEY },
          data: {
            lastResetAt: now,
            resetInProgress: false,
            updatedByUserId: params.actorUserId,
          },
        });

        const created: Record<string, number> = {
          Company: DEMO_COMPANY_SEEDS.length,
          Customer: DEMO_CUSTOMER_SEEDS.length,
          Lead: DEMO_LEAD_SEEDS.length,
          Deal: DEMO_DEAL_SEEDS.length,
          Task: DEMO_TASK_SEEDS.length,
          Meeting: DEMO_MEETING_SEEDS.length,
          Note: DEMO_NOTE_SEEDS.length,
          Quotation: quotationSeeds.length,
          Invoice: invoiceSeeds.length,
          Payment: paymentCount,
          RevenueTarget: 1,
          TimelineEvent: DEMO_TIMELINE_SEEDS.length,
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
    await prisma.demoAccountConfig
      .updateMany({
        where: { key: DEMO_CONFIG_KEY, resetInProgress: true },
        data: { resetInProgress: false },
      })
      .catch(() => {});
    throw error;
  }
}
