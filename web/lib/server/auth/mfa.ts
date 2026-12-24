import { createClient } from "@supabase/supabase-js";
import * as crypto from "crypto";
import type { NextRequest } from "next/server";
import prisma from "@/lib/server/prisma";
import { detectRequestDbMode, getDbMode } from "@/lib/server/db-context";
import { getSupabaseServiceConfig } from "@/lib/server/supabase-service-config";
import type { SupabaseTargetMode } from "../../supabase/config";

export function hashRecoveryCode(code: string): string {
  const normalized = code.trim().replace(/[-\s]/g, "").toUpperCase();
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export function generateRandomRecoveryCode(): string {
  const bytes = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}

export function getSupabaseAdminClient(mode: SupabaseTargetMode = getDbMode()) {
  const {
    url: supabaseUrl,
    serviceRoleKey: supabaseKey,
  } = getSupabaseServiceConfig(mode);

  if (!supabaseUrl || !supabaseKey) {
    return null;
  }

  return createClient(supabaseUrl, supabaseKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export function decodeJwtClaimsFromRequest(request: NextRequest): {
  sessionId?: string;
  aal: "aal1" | "aal2";
} {
  const authHeader =
    request.headers.get("authorization") || request.headers.get("Authorization");
  const match = authHeader?.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();

  if (!token) {
    return { aal: "aal1" };
  }

  try {
    const parts = token.split(".");
    if (parts.length < 2) return { aal: "aal1" };
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as { session_id?: string; aal?: string };

    return {
      sessionId:
        typeof payload.session_id === "string" ? payload.session_id : undefined,
      aal: payload.aal === "aal2" ? "aal2" : "aal1",
    };
  } catch {
    return { aal: "aal1" };
  }
}

interface RawSupabaseFactor {
  id: string;
  friendly_name?: string;
  friendlyName?: string;
  factor_type?: string;
  factorType?: string;
  status: string;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
}

export async function getMfaStatusData(userId: string, tenantId?: string) {
  const mode = await detectRequestDbMode();
  const supabaseAdmin = getSupabaseAdminClient(mode);
  let factors: Array<{
    id: string;
    friendlyName: string;
    factorType: string;
    status: string;
    createdAt?: string;
    updatedAt?: string;
  }> = [];
  let hasVerifiedFactor = false;

  if (supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.auth.admin.mfa.listFactors({
        userId,
      });
      if (!error && data?.factors) {
        factors = (data.factors as RawSupabaseFactor[]).map((f) => ({
          id: f.id,
          friendlyName:
            f.friendly_name || f.friendlyName || "TOTP Authenticator",
          factorType: f.factor_type || f.factorType || "totp",
          status: f.status,
          createdAt: f.created_at || f.createdAt,
          updatedAt: f.updated_at || f.updatedAt,
        }));
        hasVerifiedFactor = factors.some((f) => f.status === "verified");
      }
    } catch (err) {
      console.warn(`[MFA] Failed to list factors for user ${userId}:`, err);
    }
  }

  let orgMfaPolicy: "OPTIONAL" | "REQUIRED" = "OPTIONAL";
  let isEnforcedByOrg = false;

  if (tenantId) {
    const tenant = await prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { mfaPolicy: true },
    });
    orgMfaPolicy = tenant?.mfaPolicy === "REQUIRED" ? "REQUIRED" : "OPTIONAL";
    isEnforcedByOrg = orgMfaPolicy === "REQUIRED";
  }

  const recoveryCodesRemaining = await prisma.mfaRecoveryCode.count({
    where: { userId, used: false },
  });

  return {
    hasVerifiedFactor,
    factors,
    isEnforcedByOrg,
    orgMfaPolicy,
    recoveryCodesRemaining,
  };
}
