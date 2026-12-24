import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdminClient } from "@/lib/server/auth/mfa";
import { detectRequestDbMode } from "@/lib/server/db-context";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    if (ctx.isDemo) {
      throw new ApiError(403, "Security and MFA controls cannot be modified in the demo account.");
    }
    const body = (await request.json().catch(() => ({}))) as { factorId?: string };
    const factorId = body?.factorId;
    const mode = await detectRequestDbMode();
    const supabaseAdmin = getSupabaseAdminClient(mode);

    if (!supabaseAdmin) {
      throw new ApiError(500, "Supabase authentication is not configured.");
    }

    try {
      if (factorId) {
        await supabaseAdmin.auth.admin.mfa.deleteFactor({
          userId: ctx.user.id,
          id: factorId,
        });
      } else {
        const { data } = await supabaseAdmin.auth.admin.mfa.listFactors({
          userId: ctx.user.id,
        });
        if (data?.factors && data.factors.length > 0) {
          for (const factor of data.factors) {
            await supabaseAdmin.auth.admin.mfa.deleteFactor({
              userId: ctx.user.id,
              id: factor.id,
            });
          }
        }
      }
    } catch (err) {
      console.error("[MFA Disable] Error deleting MFA factors:", err);
      throw new ApiError(
        400,
        "Failed to disable MFA factors in authentication provider."
      );
    }

    await prisma.mfaRecoveryCode.deleteMany({
      where: { userId: ctx.user.id },
    });

    invalidateAuthContextCache(ctx.user.id);

    return NextResponse.json({
      success: true,
      data: {
        success: true,
        message: "Two-factor authentication disabled successfully",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
