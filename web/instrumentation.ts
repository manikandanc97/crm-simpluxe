export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    try {
      const dns = await import('dns');
      dns.setDefaultResultOrder('ipv4first');
    } catch {
      // dns order setting fallback
    }

    const { assertSafeDatabaseEnvironment, formatDatabaseSafetySummary } =
      await import('./lib/shared/database-safety.mjs');
    const safety = assertSafeDatabaseEnvironment(process.env);
    if (process.env.NODE_ENV === 'development') {
      console.info(`[db-safety] ${formatDatabaseSafetySummary(safety)}`);
    }
  }
}
