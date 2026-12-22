import crypto from "node:crypto";
import { getConfiguredOwnerEmail, normalizeEmail } from "@/lib/server/auth/owner";
import type { getServiceRoleAdminClient } from "@/lib/server/demo/admin";
import {
  DEMO_CONFIG_KEY,
  DEMO_TENANT_SLUG,
  getDemoAccountConfig,
  writeDemoAuditLog,
} from "@/lib/server/demo/config";
import { resetDemoWorkspaceData, type DemoResetResult } from "@/lib/server/demo/reset";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const DEMO_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DEMO_WORKSPACE_NAME = "Simpluxe Demo Workspace";
const DEMO_ROLE_NAME = "ADMIN";
const DEMO_USER_FULL_NAME = "Demo Admin";

export const DEMO_ROLE_PERMISSIONS = [
  "dashboard.view",
  "customers.create",
  "customers.read",
  "customers.update",
  "customers.delete",
  "companies.create",
  "companies.read",
  "companies.update",
  "companies.delete",
  "leads.create",
  "leads.read",
  "leads.read_assigned",
  "leads.update",
  "leads.update_assigned",
  "leads.delete",
  "deals.create",
  "deals.read",
  "deals.read_assigned",
  "deals.update",
  "deals.update_assigned",
  "deals.delete",
  "pipeline.create",
  "pipeline.read",
  "pipeline.update",
  "pipeline.delete",
  "tasks.create",
  "tasks.read",
  "tasks.read_assigned",
  "tasks.update",
  "tasks.update_assigned",
  "tasks.delete",
  "calendar",
  "quotations.create",
  "quotations.read",
  "quotations.read_assigned",
  "quotations.update",
  "quotations.update_assigned",
  "quotations.delete",
  "quotations.approve",
  "invoices.create",
  "invoices.read",
  "invoices.update",
  "invoices.delete",
  "invoices.send",
  "invoices.payment",
  "reports.read",
  "settings.read",
  "settings.manage",
] as const;

export function generateSimpleDemoEmail(suffix?: string): string {
  const tag = suffix || String(crypto.randomInt(100, 999));
  return `demo.${tag}@simpluxe.in`;
}

export function generateSimpleDemoPassword(): string {
  const words = ["Simpluxe", "DemoCrm", "Welcome", "Preview"];
  const word = words[crypto.randomInt(0, words.length)];
  const num = crypto.randomInt(1000, 9999);
  const symbols = ["@", "#", "!"];
  const sym = symbols[crypto.randomInt(0, symbols.length)];
  return `${word}${sym}${num}`;
}

async function findSupabaseUserByEmail(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceRoleAdminClient>>,
  targetEmail: string
) {
  let page = 1;
  const perPage = 100;
  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => normalizeEmail(u.email) === targetEmail);
    if (match) return match;
    if (data.users.length < perPage) break;
    page += 1;
  }
  return null;
}

export interface ProvisionDemoAccountResult {
  userId: string;
  tenantId: string;
  username: string;
  isEnabled: boolean;
  lastPasswordChangedAt: string;
  resetResult: DemoResetResult;
}

/**
 * Provisions or repairs the isolated demo account in Supabase Auth and PostgreSQL,
 * ensures `simpluxe-demo` workspace membership and permissions, and populates
 * the workspace with meaningful, simple sample CRM data.
 */
export async function provisionDemoAccount(params: {
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceRoleAdminClient>>;
  email: string;
  password: string;
  actorUserId: string;
  actorEmail: string;
}): Promise<ProvisionDemoAccountResult> {
  const email = normalizeEmail(params.email);

  if (!DEMO_EMAIL_PATTERN.test(email) || email.length > 128) {
    throw new ApiError(400, "Please enter a valid demo login email address.", "VALIDATION_ERROR");
  }

  if (!params.password || params.password.length < 8 || params.password.length > 128) {
    throw new ApiError(
      400,
      "Password must be between 8 and 128 characters.",
      "VALIDATION_ERROR"
    );
  }

  const ownerEmail = getConfiguredOwnerEmail();
  if (ownerEmail && email === ownerEmail) {
    throw new ApiError(
      400,
      "Demo login email cannot match the production owner email.",
      "USERNAME_COLLISION"
    );
  }

  const lookup = await getDemoAccountConfig();
  if (lookup.status === "migration_required") {
    throw new ApiError(
      503,
      "Demo management database tables are not migrated yet. Apply the Phase 5 migration SQL first.",
      "MIGRATION_REQUIRED"
    );
  }

  const existingConfig = lookup.status === "found" ? lookup.config : null;

  // Reject email collisions with non-demo DB users
  const conflictingDbUser = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      ...(existingConfig?.userId ? { NOT: { id: existingConfig.userId } } : {}),
    },
    select: { id: true, isSuperAdmin: true },
  });

  if (conflictingDbUser) {
    throw new ApiError(
      409,
      "This email already belongs to another user account. Please choose a different demo email.",
      "USERNAME_COLLISION"
    );
  }

  // 1. Resolve or create the Supabase Auth user
  let authUser = null;
  if (existingConfig?.userId) {
    const { data, error } = await params.supabaseAdmin.auth.admin.getUserById(
      existingConfig.userId
    );
    if (!error && data?.user) {
      authUser = data.user;
    }
  }

  if (!authUser) {
    const byEmail = await findSupabaseUserByEmail(params.supabaseAdmin, email);
    if (byEmail) {
      if (byEmail.id === params.actorUserId) {
        throw new ApiError(
          400,
          "Cannot use your own Super Admin account as the demo account.",
          "DEMO_ISOLATION_VIOLATION"
        );
      }
      authUser = byEmail;
    }
  }

  if (authUser) {
    if (authUser.id === params.actorUserId) {
      throw new ApiError(
        400,
        "Cannot modify your own Super Admin account via Demo Management.",
        "DEMO_ISOLATION_VIOLATION"
      );
    }

    const { data: updated, error: updateError } =
      await params.supabaseAdmin.auth.admin.updateUserById(authUser.id, {
        email,
        password: params.password,
        email_confirm: true,
        ban_duration: "none",
        user_metadata: {
          ...(authUser.user_metadata ?? {}),
          full_name: DEMO_USER_FULL_NAME,
          is_demo_account: true,
        },
      });
    if (updateError || !updated?.user) {
      throw new ApiError(
        400,
        updateError?.message || "Failed to update demo user in Supabase Auth.",
        "PROVISION_FAILED"
      );
    }
    authUser = updated.user;
  } else {
    const { data: created, error: createError } =
      await params.supabaseAdmin.auth.admin.createUser({
        email,
        password: params.password,
        email_confirm: true,
        user_metadata: {
          full_name: DEMO_USER_FULL_NAME,
          is_demo_account: true,
        },
      });
    if (createError || !created?.user) {
      throw new ApiError(
        400,
        createError?.message || "Failed to create demo user in Supabase Auth.",
        "PROVISION_FAILED"
      );
    }
    authUser = created.user;
  }

  // 2. Ensure isolated demo tenant, role, permissions, user, membership, and config
  const now = new Date();
  const { tenant } = await prisma.$transaction(async (tx) => {
    let demoTenant = await tx.tenant.findUnique({
      where: { slug: DEMO_TENANT_SLUG },
      select: { id: true, slug: true, isPlatformTenant: true },
    });

    if (demoTenant?.isPlatformTenant) {
      throw new ApiError(
        403,
        "Safety check failed: target workspace cannot be a platform tenant.",
        "DEMO_ISOLATION_VIOLATION"
      );
    }

    if (!demoTenant) {
      demoTenant = await tx.tenant.create({
        data: {
          name: DEMO_WORKSPACE_NAME,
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
        select: { id: true, slug: true, isPlatformTenant: true },
      });
    }

    let adminRole = await tx.role.findUnique({
      where: {
        tenantId_name: {
          tenantId: demoTenant.id,
          name: DEMO_ROLE_NAME,
        },
      },
      select: { id: true },
    });

    if (!adminRole) {
      adminRole = await tx.role.create({
        data: {
          tenantId: demoTenant.id,
          name: DEMO_ROLE_NAME,
          description: "Full access administrator role for the isolated demo workspace.",
          priority: 100,
          isSystem: true,
          isActive: true,
        },
        select: { id: true },
      });
    }

    await tx.rolePermission.createMany({
      data: DEMO_ROLE_PERMISSIONS.map((moduleName) => ({
        roleId: adminRole.id,
        module: moduleName,
        action: "ALL",
        scope: "ORGANIZATION",
        hasAccess: true,
      })),
      skipDuplicates: true,
    });

    await tx.user.upsert({
      where: { id: authUser.id },
      update: {
        email,
        name: DEMO_USER_FULL_NAME,
        status: "ACTIVE",
        securityStatus: "ACTIVE",
        isSuperAdmin: false,
        mustResetPassword: false,
        deletedAt: null,
      },
      create: {
        id: authUser.id,
        email,
        name: DEMO_USER_FULL_NAME,
        status: "ACTIVE",
        securityStatus: "ACTIVE",
        isSuperAdmin: false,
        mustResetPassword: false,
        deletedAt: null,
      },
      select: { id: true },
    });

    await tx.tenantUser.upsert({
      where: {
        tenantId_userId: {
          tenantId: demoTenant.id,
          userId: authUser.id,
        },
      },
      update: {
        roleId: adminRole.id,
        isOrgOwner: true,
        status: "ACTIVE",
        releasedAt: null,
      },
      create: {
        tenantId: demoTenant.id,
        userId: authUser.id,
        roleId: adminRole.id,
        designation: "Demo Administrator",
        isOrgOwner: true,
        status: "ACTIVE",
        releasedAt: null,
      },
      select: { id: true },
    });

    await tx.demoAccountConfig.upsert({
      where: { key: DEMO_CONFIG_KEY },
      update: {
        userId: authUser.id,
        tenantId: demoTenant.id,
        username: email,
        isEnabled: true,
        lastPasswordChangedAt: now,
        resetInProgress: false,
        updatedByUserId: params.actorUserId,
      },
      create: {
        key: DEMO_CONFIG_KEY,
        userId: authUser.id,
        tenantId: demoTenant.id,
        username: email,
        isEnabled: true,
        lastPasswordChangedAt: now,
        resetInProgress: false,
        updatedByUserId: params.actorUserId,
      },
      select: { id: true },
    });

    return { tenant: demoTenant };
  });

  // 3. Populate meaningful, simple sample CRM data
  const resetResult = await resetDemoWorkspaceData({
    demoUserId: authUser.id,
    demoTenantId: tenant.id,
    actorUserId: params.actorUserId,
  });

  await writeDemoAuditLog({
    actorUserId: params.actorUserId,
    actorEmail: params.actorEmail,
    targetUserId: authUser.id,
    targetTenantId: tenant.id,
    action: "DEMO_PROVISIONED",
    metadata: {
      username: email,
      tenantSlug: tenant.slug,
      createdCounts: resetResult.createdCounts,
    },
  });

  return {
    userId: authUser.id,
    tenantId: tenant.id,
    username: email,
    isEnabled: true,
    lastPasswordChangedAt: now.toISOString(),
    resetResult,
  };
}
