import { AsyncLocalStorage } from "node:async_hooks";

export type DbMode = "prod" | "demo";

export const DB_MODE_COOKIE_NAME = "simpluxe_db_mode";

const dbModeStorage = new AsyncLocalStorage<DbMode>();

export function isDemoDualDbEnabled(): boolean {
  return Boolean(process.env.DEMO_DATABASE_URL?.trim());
}

export function getDbMode(): DbMode {
  const stored = dbModeStorage.getStore();
  if (stored) return stored;
  return "prod";
}

export function hasExplicitDbMode(): boolean {
  return dbModeStorage.getStore() !== undefined;
}

export function runWithDbMode<T>(mode: DbMode, fn: () => T): T {
  return dbModeStorage.run(mode, fn);
}

/**
 * Resolves the active DB mode for the current Next.js request context.
 * Prefers explicit `runWithDbMode()` scope, then falls back to the
 * `simpluxe_db_mode=demo` request cookie when dual-DB is enabled.
 */
export async function detectRequestDbMode(): Promise<DbMode> {
  const stored = dbModeStorage.getStore();
  if (stored) return stored;
  if (!isDemoDualDbEnabled()) return "prod";

  try {
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    return cookieStore.get(DB_MODE_COOKIE_NAME)?.value === "demo"
      ? "demo"
      : "prod";
  } catch {
    return "prod";
  }
}
