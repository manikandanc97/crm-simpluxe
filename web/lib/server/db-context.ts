import { AsyncLocalStorage } from "node:async_hooks";
import { resolveAppEnv } from "../shared/database-safety.mjs";

export type DbMode = "prod" | "demo";

export const DB_MODE_COOKIE_NAME = "simpluxe_db_mode";

const dbModeStorage = new AsyncLocalStorage<DbMode>();

function isLocalDevelopment(): boolean {
  return resolveAppEnv(process.env) === "development";
}

export function isDemoDualDbEnabled(): boolean {
  return Boolean(process.env.DEMO_DATABASE_URL?.trim());
}

export function getDbMode(): DbMode {
  // Local development always uses the verified non-production demo
  // configuration; cookies/flags cannot switch it to the production project.
  if (isLocalDevelopment()) return "demo";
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
 * Local development is pinned to the demo project configuration.
 */
export async function detectRequestDbMode(): Promise<DbMode> {
  if (isLocalDevelopment()) return "demo";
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
