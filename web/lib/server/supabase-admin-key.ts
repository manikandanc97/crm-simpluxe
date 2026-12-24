import { getSupabaseServiceConfig } from "@/lib/server/supabase-service-config";
import type { SupabaseTargetMode } from "../supabase/config";

/** Elevated Supabase keys must never fall back to a public client key. */
export function getSupabaseAdminKey(mode: SupabaseTargetMode = "prod"): string | undefined {
  return getSupabaseServiceConfig(mode).serviceRoleKey;
}
