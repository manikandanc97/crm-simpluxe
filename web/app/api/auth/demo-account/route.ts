import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { assertOwnerApiAccess, normalizeEmail } from "@/lib/server/auth/owner";
import { runWithDbMode } from "@/lib/server/db-context";
import {
  getServiceRoleAdminClient,
  resolveDemoAuthUser,
  resolveVerifiedDemoTenant,
  revokeDemoSessions,
  setDemoAuthBanStatus,
  validateDemoUsername,
} from "@/lib/server/demo/admin";
import {
  DEMO_CONFIG_KEY,
  ensureDemoAccountConfig,
  getDemoAccountConfig,
  isMissingDemoTableError,
  writeDemoAuditLog,
} from "@/lib/server/demo/config";
import {
  generateSimpleDemoEmail,
  generateSimpleDemoPassword,
  provisionDemoAccount,
} from "@/lib/server/demo/provision";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateDemoAccountSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email("Please enter a valid demo login email address.")
      .max(128, "Email must be 128 characters or fewer.")
      .transform((v) => v.toLowerCase())
      .optional(),
    username: z
      .string()
      .trim()
      .email("Please enter a valid demo login email address.")
      .max(128, "Email must be 128 characters or fewer.")
      .transform((v) => v.toLowerCase())
      .optional(),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer.")
      .optional(),
    isEnabled: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.email !== undefined ||
      data.username !== undefined ||
      data.password !== undefined ||
      data.isEnabled !== undefined,
    { message: "Provide a login email, password, or access status change to save." }
  );

const provisionDemoAccountSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Please enter a valid demo login email address.")
    .max(128, "Email must be 128 characters or fewer.")
    .transform((v) => v.toLowerCase())
    .optional(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer.")
    .optional(),
});

function assertMigrationAppliedError(): never {
  throw new ApiError(
    503,
    "Demo management database tables are not migrated yet. Apply the Phase 5 migration SQL before updating settings.",
    "MIGRATION_REQUIRED"
  );
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertOwnerApiAccess(ctx.user);

    return await runWithDbMode("demo", async () => {

    const supabaseAdmin = getServiceRoleAdminClient();
    if (!supabaseAdmin) {
      return NextResponse.json({
        success: true,
        data: {
          configured: false,
          serviceRoleReady: false,
          migrationRequired: false,
          userId: null,
          username: null,
          isEnabled: true,
          activeSessions: 0,
          lastPasswordChangedAt: null,
          lastResetAt: null,
          resetInProgress: false,
          lastUpdatedAt: null,
          configSource: null,
        },
      });
    }

    const { configured, user: demoUser, configSource } =
      await resolveDemoAuthUser(supabaseAdmin);

    if (!configured || !demoUser) {
      return NextResponse.json({
        success: true,
        data: {
          configured,
          serviceRoleReady: true,
          migrationRequired: false,
          userId: process.env.DEMO_ACCOUNT_USER_ID?.trim() || null,
          username: null,
          isEnabled: false,
          activeSessions: 0,
          lastPasswordChangedAt: null,
          lastResetAt: null,
          resetInProgress: false,
          lastUpdatedAt: null,
          configSource,
          notFound: configured && !demoUser,
        },
      });
    }

    const { tenant, dbUser } = await resolveVerifiedDemoTenant(demoUser.id);
    const lookup = await getDemoAccountConfig();

    let config = lookup.status === "found" ? lookup.config : null;
    let migrationRequired = lookup.status === "migration_required";

    if (lookup.status === "missing") {
      try {
        config = await ensureDemoAccountConfig({
          userId: demoUser.id,
          tenantId: tenant.id,
          actorUserId: ctx.user.id,
        });
      } catch (err) {
        if (isMissingDemoTableError(err)) {
          migrationRequired = true;
        } else {
          throw err;
        }
      }
    }

    const activeSessions = await prisma.userSession.count({
      where: { userId: demoUser.id, revokedAt: null },
    });

    const fallbackEmail = normalizeEmail(
      process.env.DEMO_ACCOUNT_EMAIL || demoUser.email || dbUser.email
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          configured: true,
          serviceRoleReady: true,
          migrationRequired,
          userId: demoUser.id,
          email: config?.username ?? fallbackEmail,
          username: config?.username ?? fallbackEmail,
          isEnabled: config ? config.isEnabled : true,
          activeSessions,
          lastPasswordChangedAt: config?.lastPasswordChangedAt?.toISOString() ?? null,
          lastResetAt: config?.lastResetAt?.toISOString() ?? null,
          resetInProgress: Boolean(config?.resetInProgress),
          sessionInvalidatedAt: config?.sessionInvalidatedAt?.toISOString() ?? null,
          lastUpdatedAt:
            config?.updatedAt?.toISOString() ??
            demoUser.updated_at ??
            dbUser.updatedAt.toISOString(),
          configSource,
          notFound: false,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertOwnerApiAccess(ctx.user);

    return await runWithDbMode("demo", async () => {

    const rawBody = await request.json().catch(() => ({}));
    const parsed = updateDemoAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid request payload.";
      throw new ApiError(400, firstIssue, "VALIDATION_ERROR");
    }

    const {
      email: requestedEmail,
      username: requestedUsername,
      password: nextPassword,
      isEnabled: requestedEnabled,
    } = parsed.data;
    const requestedLoginEmail = requestedEmail ?? requestedUsername;

    const supabaseAdmin = getServiceRoleAdminClient();
    if (!supabaseAdmin) {
      throw new ApiError(
        503,
        "SUPABASE_SERVICE_ROLE_KEY is not configured on the server.",
        "SERVICE_ROLE_MISSING"
      );
    }

    const { configured, user: demoUser, configSource } =
      await resolveDemoAuthUser(supabaseAdmin);

    if (!configured) {
      throw new ApiError(
        400,
        "Demo account is not configured. Set DEMO_ACCOUNT_USER_ID in server environment.",
        "DEMO_NOT_CONFIGURED"
      );
    }
    if (!demoUser) {
      throw new ApiError(
        404,
        "Configured demo account was not found in Supabase Auth.",
        "NOT_FOUND"
      );
    }

    if (demoUser.id === ctx.user.id) {
      throw new ApiError(
        400,
        "Cannot modify your own Super Admin account via Demo Management."
      );
    }

    const { tenant, dbUser } = await resolveVerifiedDemoTenant(demoUser.id);
    const lookup = await getDemoAccountConfig();
    if (lookup.status === "migration_required") {
      assertMigrationAppliedError();
    }

    const currentConfig =
      lookup.status === "found"
        ? lookup.config
        : await ensureDemoAccountConfig({
            userId: demoUser.id,
            tenantId: tenant.id,
            actorUserId: ctx.user.id,
          });

    let validatedUsername: string | undefined;
    const usernameChanged =
      requestedLoginEmail !== undefined &&
      normalizeEmail(requestedLoginEmail) !== normalizeEmail(currentConfig.username);

    if (usernameChanged && requestedLoginEmail !== undefined) {
      validatedUsername = await validateDemoUsername({
        rawUsername: requestedLoginEmail,
        demoUserId: demoUser.id,
      });
    }

    const passwordChanged = Boolean(nextPassword);
    const statusChanged =
      requestedEnabled !== undefined && requestedEnabled !== currentConfig.isEnabled;

    if (!usernameChanged && !passwordChanged && !statusChanged) {
      return NextResponse.json({
        success: true,
        message: "No changes were needed.",
        data: {
          userId: demoUser.id,
          username: currentConfig.username,
          isEnabled: currentConfig.isEnabled,
          lastPasswordChangedAt: currentConfig.lastPasswordChangedAt?.toISOString() ?? null,
          lastUpdatedAt: currentConfig.updatedAt.toISOString(),
          configSource,
        },
      });
    }

    // 1. Update password securely via Supabase Admin Auth API (never stored in app DB or logged)
    if (passwordChanged && nextPassword) {
      const { error: passwordError } = await supabaseAdmin.auth.admin.updateUserById(
        demoUser.id,
        { password: nextPassword }
      );
      if (passwordError) {
        throw new ApiError(
          400,
          passwordError.message || "Failed to update demo account password.",
          "PASSWORD_UPDATE_FAILED"
        );
      }
    }

    // 2. Sync Supabase Auth ban state when enabling / disabling demo access
    if (statusChanged && requestedEnabled !== undefined) {
      await setDemoAuthBanStatus(supabaseAdmin, demoUser.id, requestedEnabled);
    }

    // 3. Persist editable configuration in DemoAccountConfig
    const now = new Date();
    const updatedConfig = await prisma.demoAccountConfig.update({
      where: { key: DEMO_CONFIG_KEY },
      data: {
        ...(validatedUsername !== undefined ? { username: validatedUsername } : {}),
        ...(requestedEnabled !== undefined ? { isEnabled: requestedEnabled } : {}),
        ...(passwordChanged ? { lastPasswordChangedAt: now } : {}),
        updatedByUserId: ctx.user.id,
      },
    });

    // 4. Revoke existing sessions immediately on password change or account disable
    let revokedCount = 0;
    if (passwordChanged || (statusChanged && requestedEnabled === false)) {
      const revocation = await revokeDemoSessions({
        demoUserId: demoUser.id,
        actorUserId: ctx.user.id,
      });
      revokedCount = revocation.revokedCount;
    } else {
      invalidateAuthContextCache(dbUser.id);
    }

    // 5. Write non-secret audit logs
    if (usernameChanged && validatedUsername) {
      await writeDemoAuditLog({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        targetUserId: demoUser.id,
        targetTenantId: tenant.id,
        action: "USERNAME_UPDATED",
        metadata: {
          previousUsername: currentConfig.username,
          newUsername: validatedUsername,
        },
      });
    }
    if (passwordChanged) {
      await writeDemoAuditLog({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        targetUserId: demoUser.id,
        targetTenantId: tenant.id,
        action: "PASSWORD_UPDATED",
        metadata: { revokedSessions: revokedCount },
      });
    }
    if (statusChanged && requestedEnabled !== undefined) {
      await writeDemoAuditLog({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        targetUserId: demoUser.id,
        targetTenantId: tenant.id,
        action: requestedEnabled ? "STATUS_ENABLED" : "STATUS_DISABLED",
        metadata: requestedEnabled ? { isEnabled: true } : { isEnabled: false, revokedSessions: revokedCount },
      });
    }

    const activeSessions = await prisma.userSession.count({
      where: { userId: demoUser.id, revokedAt: null },
    });

    const parts: string[] = [];
    if (usernameChanged) parts.push("login email");
    if (passwordChanged) parts.push("password");
    if (statusChanged) parts.push(requestedEnabled ? "access enabled" : "access disabled");

    return NextResponse.json(
      {
        success: true,
        message: `Demo account updated (${parts.join(", ")}).`,
        data: {
          userId: demoUser.id,
          email: updatedConfig.username,
          username: updatedConfig.username,
          isEnabled: updatedConfig.isEnabled,
          activeSessions,
          revokedSessions: revokedCount,
          lastPasswordChangedAt: updatedConfig.lastPasswordChangedAt?.toISOString() ?? null,
          lastUpdatedAt: updatedConfig.updatedAt.toISOString(),
          configSource,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertOwnerApiAccess(ctx.user);

    return await runWithDbMode("demo", async () => {

    const rawBody = await request.json().catch(() => ({}));
    const parsed = provisionDemoAccountSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid request payload.";
      throw new ApiError(400, firstIssue, "VALIDATION_ERROR");
    }

    const supabaseAdmin = getServiceRoleAdminClient();
    if (!supabaseAdmin) {
      throw new ApiError(
        503,
        "SUPABASE_SERVICE_ROLE_KEY is not configured on the server.",
        "SERVICE_ROLE_MISSING"
      );
    }

    const email = parsed.data.email || generateSimpleDemoEmail();
    const password = parsed.data.password || generateSimpleDemoPassword();

    const result = await provisionDemoAccount({
      supabaseAdmin,
      email,
      password,
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Demo account created and sample CRM data added.",
        data: {
          configured: true,
          serviceRoleReady: true,
          migrationRequired: false,
          userId: result.userId,
          email: result.username,
          username: result.username,
          isEnabled: result.isEnabled,
          activeSessions: 0,
          lastPasswordChangedAt: result.lastPasswordChangedAt,
          lastResetAt: result.resetResult.resetAt,
          resetInProgress: false,
          lastUpdatedAt: result.resetResult.resetAt,
          configSource: "DEMO_ACCOUNT_CONFIG",
          notFound: false,
          createdCounts: result.resetResult.createdCounts,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    });
  } catch (error) {
    return handleApiError(error);
  }
}
