export type SupabaseTargetMode = "prod" | "demo";

export const DB_MODE_COOKIE = "simpluxe_db_mode";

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
  if (mode === "demo" && isDemoSupabaseConfigured()) {
    return {
      url:
        process.env.NEXT_PUBLIC_DEMO_SUPABASE_URL?.trim() ||
        process.env.DEMO_SUPABASE_URL?.trim(),
      anonKey:
        process.env.NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY?.trim() ||
        process.env.DEMO_SUPABASE_ANON_KEY?.trim(),
    };
  }

  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim(),
    anonKey:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      process.env.SUPABASE_ANON_KEY?.trim(),
  };
}

export function getSupabaseServiceConfig(mode: SupabaseTargetMode): {
  url: string | undefined;
  serviceRoleKey: string | undefined;
} {
  if (mode === "demo") {
    const demoUrl =
      process.env.NEXT_PUBLIC_DEMO_SUPABASE_URL?.trim() ||
      process.env.DEMO_SUPABASE_URL?.trim();
    const demoKey =
      process.env.DEMO_SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.DEMO_SUPABASE_SERVICE_KEY?.trim();
    if (demoUrl && demoKey) {
      return { url: demoUrl, serviceRoleKey: demoKey };
    }
  }

  return {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || process.env.SUPABASE_URL?.trim(),
    serviceRoleKey:
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
      process.env.SUPABASE_SERVICE_KEY?.trim(),
  };
}
