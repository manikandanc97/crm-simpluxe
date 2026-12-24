import {
  assertSafeSupabaseTarget,
  resolveAppEnv,
} from "../shared/database-safety.mjs";

export type SupabaseTargetMode = "prod" | "demo";

export const DB_MODE_COOKIE = "simpluxe_db_mode";

function getConfigSafetyEnv(): NodeJS.ProcessEnv {
  if (typeof window !== "undefined") {
    return {
      NEXT_PUBLIC_SIMPLUXE_APP_ENV: process.env.NEXT_PUBLIC_SIMPLUXE_APP_ENV,
      NODE_ENV: process.env.NODE_ENV,
    } as NodeJS.ProcessEnv;
  }
  return process.env;
}

export function getEffectiveTargetMode(mode: SupabaseTargetMode): SupabaseTargetMode {
  try {
    // Local development always selects the demo configuration, regardless of
    // cookies or requested mode, and cannot fall back to production. Use the
    // explicit inlinable public env object in browser bundles.
    if (resolveAppEnv(getConfigSafetyEnv()) === "development") return "demo";
  } catch {
    // Invalid/unknown environments are rejected by the safety guard below.
  }
  return mode;
}

export function isDemoSupabaseConfigured(): boolean {
  const url =
    process.env.NEXT_PUBLIC_DEMO_SUPABASE_URL?.trim() ||
    process.env.DEMO_SUPABASE_URL?.trim();
  const anonKey =
    process.env.NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY?.trim() ||
    process.env.DEMO_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && anonKey);
}

export function getSupabasePublicConfig(mode: SupabaseTargetMode): {
  url: string | undefined;
  anonKey: string | undefined;
} {
  const requestedMode = getEffectiveTargetMode(mode);
  let selectedMode: SupabaseTargetMode = "prod";
  let config: { url: string | undefined; anonKey: string | undefined };

  if (requestedMode === "demo") {
    if (!isDemoSupabaseConfigured()) {
      throw new Error(
        "Demo Supabase public configuration is missing; refusing to fall back to the primary project."
      );
    }
    selectedMode = "demo";
    config = {
      url:
        process.env.NEXT_PUBLIC_DEMO_SUPABASE_URL?.trim() ||
        process.env.DEMO_SUPABASE_URL?.trim(),
      anonKey:
        process.env.NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY?.trim() ||
        process.env.DEMO_SUPABASE_ANON_KEY?.trim(),
    };
  } else {
    config = {
      url:
        process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
        process.env.SUPABASE_URL?.trim(),
      anonKey:
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
        process.env.SUPABASE_ANON_KEY?.trim() ||
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim(),
    };
  }

  assertSafeSupabaseTarget(
    config.url,
    selectedMode,
    getConfigSafetyEnv()
  );
  return config;
}
