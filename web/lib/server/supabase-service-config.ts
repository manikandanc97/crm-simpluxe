import { assertSafeSupabaseTarget } from "../shared/database-safety.mjs";
import { getEffectiveTargetMode, type SupabaseTargetMode } from "../supabase/config";

export function getSupabaseServiceConfig(mode: SupabaseTargetMode): {
  url: string | undefined;
  serviceRoleKey: string | undefined;
} {
  const requestedMode = getEffectiveTargetMode(mode);

  if (requestedMode === "demo") {
    const demoUrl =
      process.env.NEXT_PUBLIC_DEMO_SUPABASE_URL?.trim() ||
      process.env.DEMO_SUPABASE_URL?.trim();
    const demoKey =
      process.env.DEMO_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.DEMO_SUPABASE_SERVICE_KEY?.trim();
    if (!demoUrl || !demoKey) {
      throw new Error(
        "Demo Supabase service configuration is missing; refusing to fall back to the primary project."
      );
    }
    assertSafeSupabaseTarget(demoUrl, "demo", process.env);
    return { url: demoUrl, serviceRoleKey: demoKey };
  }

  const primaryUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim();
  const primaryKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_KEY?.trim();

  if (!primaryUrl || !primaryKey) {
    throw new Error("Supabase service configuration is missing.");
  }
  assertSafeSupabaseTarget(primaryUrl, "prod", process.env);
  return { url: primaryUrl, serviceRoleKey: primaryKey };
}
