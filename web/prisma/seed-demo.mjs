import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import {
  assertSafeDatabaseCommand,
  formatDatabaseSafetySummary,
} from "../lib/shared/database-safety.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, "..");
const ENV_LOCAL_PATH = path.join(WEB_ROOT, ".env.local");

const DEMO_TENANT_SLUG = "simpluxe-demo";
const DEMO_ROLE_NAME = "ADMIN";
const DEMO_USER_FULL_NAME = "Demo Admin";

// Core CRM module permissions matching /web/shared/lib/auth/rbac/permissions.ts
// and /web/shared/lib/auth/rbac.ts MODULE_SYNONYMS for all kept modules:
// Dashboard, Contacts/Customers, Companies, Leads, Deals, Pipeline, Tasks,
// Calendar, Quotations, Invoices, Reports, Settings.
const DEMO_ROLE_PERMISSIONS = [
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
];

/**
 * Minimal .env.local parser that populates process.env ONLY for keys
 * that are not already set in the environment. Never logs values.
 */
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

function failWithUsage(message) {
  console.error(`\n[seed-demo] ERROR: ${message}`);
  console.error(
    "\nUsage (PowerShell, run from /web):\n" +
      '  $env:DEMO_EMAIL="demo@example.com"; ' +
      '$env:DEMO_PASSWORD="your-strong-password"; ' +
      "node prisma/seed-demo.mjs\n"
  );
  process.exit(1);
}

function readConfig() {
  loadEnvFileIfPresent(ENV_LOCAL_PATH);

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim();
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_KEY?.trim();
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const demoEmail =
    process.env.DEMO_EMAIL?.trim().toLowerCase() ||
    process.env.DEMO_ACCOUNT_EMAIL?.trim().toLowerCase();
  const demoUserId = process.env.DEMO_ACCOUNT_USER_ID?.trim() || null;
  const demoPassword = process.env.DEMO_PASSWORD;
  const demoWorkspaceName =
    process.env.DEMO_WORKSPACE_NAME?.trim() || "Simpluxe Demo Workspace";

  const missing = [];
  if (!supabaseUrl) missing.push("NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL)");
  if (!serviceRoleKey) {
    missing.push("SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_KEY)");
  }
  if (!databaseUrl) missing.push("DATABASE_URL");
  if (!demoEmail && !demoUserId) missing.push("DEMO_EMAIL (or DEMO_ACCOUNT_USER_ID)");

  if (missing.length > 0) {
    failWithUsage(`Missing required environment variable(s): ${missing.join(", ")}`);
  }

  return {
    supabaseUrl,
    serviceRoleKey,
    demoEmail,
    demoUserId,
    demoPassword,
    demoWorkspaceName,
  };
}

async function findSupabaseUserByEmail(supabase, targetEmail) {
  const perPage = 1000;
  let page = 1;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      throw new Error(`Failed to list Supabase Auth users: ${error.message}`);
    }

    const users = data?.users ?? [];
    const match = users.find(
      (u) => (u.email ?? "").trim().toLowerCase() === targetEmail
    );
    if (match) return match;

    if (users.length < perPage) return null;
    page += 1;
  }
}

async function ensureSupabaseDemoUser(supabase, demoEmail, demoPassword, demoUserId) {
  let existing = null;
  if (demoUserId) {
    const { data, error } = await supabase.auth.admin.getUserById(demoUserId);
    if (!error && data?.user) {
      existing = data.user;
    }
  }
  if (!existing && demoEmail) {
    existing = await findSupabaseUserByEmail(supabase, demoEmail);
  }

  if (existing) {
    const updatePayload = {
      email_confirm: true,
      user_metadata: {
        ...(existing.user_metadata ?? {}),
        full_name: DEMO_USER_FULL_NAME,
      },
    };
    if (demoPassword) {
      updatePayload.password = demoPassword;
    }
    const { data, error } = await supabase.auth.admin.updateUserById(
      existing.id,
      updatePayload
    );

    if (error || !data?.user) {
      throw new Error(
        `Failed to update existing Supabase Auth demo user: ${error?.message ?? "Unknown error"}`
      );
    }

    return { user: data.user, action: demoPassword ? "updated" : "preserved" };
  }

  if (!demoEmail || !demoPassword) {
    throw new Error(
      "Creating a new Supabase Auth demo user requires both DEMO_EMAIL and DEMO_PASSWORD."
    );
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: demoEmail,
    password: demoPassword,
    email_confirm: true,
    user_metadata: { full_name: DEMO_USER_FULL_NAME },
  });

  if (error || !data?.user) {
    throw new Error(
      `Failed to create Supabase Auth demo user: ${error?.message ?? "Unknown error"}`
    );
  }

  return { user: data.user, action: "created" };
}

async function main() {
  const config = readConfig();
  const safety = assertSafeDatabaseCommand({
    command: "seed",
    env: process.env,
    args: process.argv.slice(2),
  });
  if (process.env.NODE_ENV === "development") {
    console.log(`[seed-demo] Target: ${formatDatabaseSafetySummary(safety)}`);
  }

  const supabase = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const { user: authUser, action: authAction } = await ensureSupabaseDemoUser(
    supabase,
    config.demoEmail,
    config.demoPassword,
    config.demoUserId
  );
  const resolvedDemoEmail = (config.demoEmail || authUser.email || "").trim().toLowerCase();

  const prisma = new PrismaClient();

  try {
    // Safety guard: refuse to touch an existing Prisma user with DEMO_EMAIL if it maps to a different ID.
    const existingByEmail = await prisma.user.findUnique({
      where: { email: resolvedDemoEmail },
      select: { id: true, email: true, isSuperAdmin: true },
    });

    if (existingByEmail && existingByEmail.id !== authUser.id) {
      throw new Error(
        `DEMO_EMAIL (${resolvedDemoEmail}) is already linked to a different Prisma User ID. ` +
          "Refusing to modify it. Choose a dedicated demo email address."
      );
    }

    // 1. Dedicated isolated demo Tenant (never touches any other tenant)
    const tenant = await prisma.tenant.upsert({
      where: { slug: DEMO_TENANT_SLUG },
      create: {
        name: config.demoWorkspaceName,
        slug: DEMO_TENANT_SLUG,
        plan: "free",
        status: "ACTIVE",
        type: "CUSTOMER",
        isPlatformTenant: false,
        currency: "INR",
        timezone: "utc",
        subscriptionStatus: "ACTIVE",
        mfaPolicy: "OPTIONAL",
        securityStatus: "ACTIVE",
      },
      update: {
        name: config.demoWorkspaceName,
        status: "ACTIVE",
        isPlatformTenant: false,
        securityStatus: "ACTIVE",
      },
      select: { id: true, name: true, slug: true, status: true },
    });

    // 2. Demo Admin Role scoped strictly to this demo Tenant
    const role = await prisma.role.upsert({
      where: {
        tenantId_name: {
          tenantId: tenant.id,
          name: DEMO_ROLE_NAME,
        },
      },
      create: {
        tenantId: tenant.id,
        name: DEMO_ROLE_NAME,
        description: "Full access administrator role for the isolated demo workspace.",
        priority: 100,
        isSystem: true,
        isActive: true,
      },
      update: {
        isActive: true,
      },
      select: { id: true, name: true },
    });

    // 3. Upsert core CRM RolePermission entries for the demo role
    for (const moduleName of DEMO_ROLE_PERMISSIONS) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_module: {
            roleId: role.id,
            module: moduleName,
          },
        },
        create: {
          roleId: role.id,
          module: moduleName,
          action: "ALL",
          scope: "ORGANIZATION",
          hasAccess: true,
        },
        update: {
          action: "ALL",
          scope: "ORGANIZATION",
          hasAccess: true,
        },
      });
    }

    // 4. Upsert Prisma User matching the exact Supabase Auth user.id
    //    Explicitly NOT a super admin and does NOT require password reset or onboarding.
    const dbUser = await prisma.user.upsert({
      where: { id: authUser.id },
      create: {
        id: authUser.id,
        name: DEMO_USER_FULL_NAME,
        email: resolvedDemoEmail,
        status: "ACTIVE",
        securityStatus: "ACTIVE",
        mustResetPassword: false,
        isSuperAdmin: false,
        deletedAt: null,
      },
      update: {
        name: DEMO_USER_FULL_NAME,
        email: resolvedDemoEmail,
        status: "ACTIVE",
        securityStatus: "ACTIVE",
        mustResetPassword: false,
        isSuperAdmin: false,
        deletedAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        status: true,
        isSuperAdmin: true,
        mustResetPassword: true,
      },
    });

    // 5. Upsert active TenantUser linking ONLY this demo user to ONLY this demo tenant
    const membership = await prisma.tenantUser.upsert({
      where: {
        tenantId_userId: {
          tenantId: tenant.id,
          userId: dbUser.id,
        },
      },
      create: {
        tenantId: tenant.id,
        userId: dbUser.id,
        roleId: role.id,
        designation: "Demo Administrator",
        isOrgOwner: true,
        status: "ACTIVE",
        releasedAt: null,
      },
      update: {
        roleId: role.id,
        isOrgOwner: true,
        status: "ACTIVE",
        releasedAt: null,
      },
      select: { id: true, status: true, isOrgOwner: true },
    });

    // 6. Default TenantInvoiceSettings for the demo tenant
    const invoiceSettings = await prisma.tenantInvoiceSettings.upsert({
      where: { tenantId: tenant.id },
      create: {
        tenantId: tenant.id,
        legalName: tenant.name,
        invoicePrefix: "INV",
        nextInvoiceNumber: 1,
        financialYear: "2026-2027",
        taxType: "GST",
        defaultTaxRate: 18.0,
        country: "India",
        defaultNotes: "Thank you for doing business with us.",
        defaultTerms: "Payment is due within 15 days of invoice date.",
      },
      update: {},
      select: { id: true, invoicePrefix: true, financialYear: true },
    });

    console.log("\n[seed-demo] Demo workspace seeded successfully (idempotent).");
    console.log("------------------------------------------------------------");
    console.log(`Supabase Auth User : ${authAction} (${dbUser.id})`);
    console.log(`Demo User Email    : ${dbUser.email}`);
    console.log(`Demo User Flags    : status=${dbUser.status}, isSuperAdmin=${dbUser.isSuperAdmin}, mustResetPassword=${dbUser.mustResetPassword}`);
    console.log(`Demo Tenant        : ${tenant.name} (slug=${tenant.slug}, id=${tenant.id})`);
    console.log(`Demo Role          : ${role.name} (${DEMO_ROLE_PERMISSIONS.length} permissions, isOrgOwner=${membership.isOrgOwner})`);
    console.log(`Membership Status  : ${membership.status} (id=${membership.id})`);
    console.log(`Invoice Settings   : prefix=${invoiceSettings.invoicePrefix}, fy=${invoiceSettings.financialYear}`);
    console.log("------------------------------------------------------------\n");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(`\n[seed-demo] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
