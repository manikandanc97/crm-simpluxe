/** Elevated Supabase keys must never fall back to a public client key. */
export function getSupabaseAdminKey(): string | undefined {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY;
}
