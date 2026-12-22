import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertOwnerApiAccess } from "@/lib/server/auth/owner";
import { runWithDbMode } from "@/lib/server/db-context";
import {
  getServiceRoleAdminClient,
  resolveDemoAuthUser,
  resolveVerifiedDemoTenant,
  revokeDemoSessions,
} from "@/lib/server/demo/admin";
import {
  ensureDemoAccountConfig,
  getDemoAccountConfig,
  writeDemoAuditLog,
} from "@/lib/server/demo/config";
import { ApiError, handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertOwnerApiAccess(ctx.user);

    return await runWithDbMode("demo", async () => {

    const supabaseAdmin = getServiceRoleAdminClient();
    if (!supabaseAdmin) {
      throw new ApiError(
        503,
        "SUPABASE_SERVICE_ROLE_KEY is not configured on the server.",
        "SERVICE_ROLE_MISSING"
      );
    }

    const { configured, user: demoUser } = await resolveDemoAuthUser(supabaseAdmin);
    if (!configured || !demoUser) {
      throw new ApiError(404, "Configured demo account was not found.", "NOT_FOUND");
    }

    if (demoUser.id === ctx.user.id) {
      throw new ApiError(403, "Cannot revoke owner sessions via Demo Management.", "FORBIDDEN");
    }

    const { tenant } = await resolveVerifiedDemoTenant(demoUser.id);
    const lookup = await getDemoAccountConfig();
    if (lookup.status === "migration_required") {
      throw new ApiError(
        503,
        "Demo management database tables are not migrated yet.",
        "MIGRATION_REQUIRED"
      );
    }

    if (lookup.status === "missing") {
      await ensureDemoAccountConfig({
        userId: demoUser.id,
        tenantId: tenant.id,
        actorUserId: ctx.user.id,
      });
    }

    const result = await revokeDemoSessions({
      demoUserId: demoUser.id,
      actorUserId: ctx.user.id,
    });

    await writeDemoAuditLog({
      actorUserId: ctx.user.id,
      actorEmail: ctx.user.email,
      targetUserId: demoUser.id,
      targetTenantId: tenant.id,
      action: "SESSIONS_REVOKED",
      metadata: { revokedSessions: result.revokedCount },
    });

    return NextResponse.json(
      {
        success: true,
        message: "All demo sessions have been revoked.",
        data: {
          revokedSessions: result.revokedCount,
          sessionInvalidatedAt: result.sessionInvalidatedAt.toISOString(),
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
    });
  } catch (error) {
    return handleApiError(error);
  }
}
