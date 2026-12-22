import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAuthContext } from "@/lib/server/auth-context";
import { assertOwnerApiAccess } from "@/lib/server/auth/owner";
import { runWithDbMode } from "@/lib/server/db-context";
import {
  getServiceRoleAdminClient,
  resolveDemoAuthUser,
  resolveVerifiedDemoTenant,
} from "@/lib/server/demo/admin";
import {
  ensureDemoAccountConfig,
  getDemoAccountConfig,
  writeDemoAuditLog,
} from "@/lib/server/demo/config";
import { resetDemoWorkspaceData } from "@/lib/server/demo/reset";
import { ApiError, handleApiError } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const resetSchema = z.object({
  confirmation: z.literal("RESET"),
});

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertOwnerApiAccess(ctx.user);

    return await runWithDbMode("demo", async () => {

    const rawBody = await request.json().catch(() => ({}));
    const parsed = resetSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new ApiError(
        400,
        'Type "RESET" to confirm resetting the demo workspace data.',
        "CONFIRMATION_REQUIRED"
      );
    }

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

    try {
      const result = await resetDemoWorkspaceData({
        demoUserId: demoUser.id,
        demoTenantId: tenant.id,
        actorUserId: ctx.user.id,
      });

      await writeDemoAuditLog({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        targetUserId: demoUser.id,
        targetTenantId: tenant.id,
        action: "DATA_RESET_COMPLETED",
        metadata: {
          tenantSlug: result.tenantSlug,
          createdCounts: result.createdCounts,
        },
      });

      return NextResponse.json(
        {
          success: true,
          message: "Demo workspace data has been reset to the original fictional dataset.",
          data: result,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (resetError) {
      const code = resetError instanceof ApiError ? resetError.code || "RESET_FAILED" : "RESET_FAILED";
      await writeDemoAuditLog({
        actorUserId: ctx.user.id,
        actorEmail: ctx.user.email,
        targetUserId: demoUser.id,
        targetTenantId: tenant.id,
        action: "DATA_RESET_FAILED",
        metadata: { code },
      });
      throw resetError;
    }
    });
  } catch (error) {
    return handleApiError(error);
  }
}
