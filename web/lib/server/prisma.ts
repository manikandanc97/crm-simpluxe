import { PrismaClient } from "@prisma/client";
import {
  assertSafeDatabaseEnvironment,
  formatDatabaseSafetySummary,
} from "../shared/database-safety.mjs";
import {
  detectRequestDbMode,
  getDbMode,
  hasExplicitDbMode,
  isDemoDualDbEnabled,
} from "./db-context";

const databaseSafety = assertSafeDatabaseEnvironment(process.env);
if (process.env.NODE_ENV === "development") {
  console.info(`[db-safety] ${formatDatabaseSafetySummary(databaseSafety)}`);
}

const globalForPrisma = globalThis as unknown as {
  prodPrisma: PrismaClient | undefined;
  demoPrisma: PrismaClient | undefined;
};

function createPrismaClient(url?: string): PrismaClient {
  const log =
    process.env.NODE_ENV === "development"
      ? (["warn", "error"] as const)
      : (["error"] as const);

  if (url) {
    return new PrismaClient({
      datasources: { db: { url } },
      log: [...log],
    });
  }
  return new PrismaClient({ log: [...log] });
}

const prodPrisma = globalForPrisma.prodPrisma ?? createPrismaClient();

const primaryDatabaseUrl = process.env.DATABASE_URL?.trim();
const demoDatabaseUrl = process.env.DEMO_DATABASE_URL?.trim();
// Reuse prodPrisma when both URLs point to the exact same database (e.g. local dev)
// to avoid opening two redundant connection pools against Supavisor.
const demoPrisma = demoDatabaseUrl
  ? demoDatabaseUrl === primaryDatabaseUrl
    ? prodPrisma
    : (globalForPrisma.demoPrisma ?? createPrismaClient(demoDatabaseUrl))
  : null;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prodPrisma = prodPrisma;
  if (demoPrisma && demoPrisma !== prodPrisma) {
    globalForPrisma.demoPrisma = demoPrisma;
  }
}

async function resolveActivePrisma(): Promise<PrismaClient> {
  return prismaForMode(await detectRequestDbMode());
}

function getSyncPrisma(): PrismaClient {
  return prismaForMode(getDbMode());
}

function prismaForMode(mode: "prod" | "demo"): PrismaClient {
  if (mode === "prod") return prodPrisma;
  if (!demoPrisma) throw new Error("Demo database configuration is missing.");
  return demoPrisma;
}

const DELEGATE_ASYNC_WRAPPER_SKIP = new Set([
  "$connect",
  "$disconnect",
  "$on",
  "$use",
  "$extends",
]);

function createModelDelegateProxy(modelName: string | symbol) {
  return new Proxy(
    {},
    {
      get(_target, methodName) {
        if (hasExplicitDbMode() || !isDemoDualDbEnabled()) {
          const client = getSyncPrisma();
          const delegate = Reflect.get(client, modelName, client);
          const fn = Reflect.get(delegate, methodName, delegate);
          return typeof fn === "function" ? fn.bind(delegate) : fn;
        }

        return (...args: unknown[]) =>
          resolveActivePrisma().then((client) => {
            const delegate = Reflect.get(client, modelName, client);
            const fn = Reflect.get(delegate, methodName, delegate);
            if (typeof fn !== "function") {
              throw new TypeError(
                `Property ${String(methodName)} on Prisma model ${String(modelName)} is not a function`
              );
            }
            return fn.apply(delegate, args);
          });
      },
    }
  );
}

const delegateCache = new Map<string | symbol, unknown>();

export const prisma: PrismaClient = new Proxy(prodPrisma, {
      get(_target, prop) {
        if (hasExplicitDbMode() || !isDemoDualDbEnabled()) {
          const client = getSyncPrisma();
          const val = Reflect.get(client, prop, client);
          return typeof val === "function" ? val.bind(client) : val;
        }

        if (typeof prop === "symbol" || DELEGATE_ASYNC_WRAPPER_SKIP.has(prop)) {
          const val = Reflect.get(prodPrisma, prop, prodPrisma);
          return typeof val === "function" ? val.bind(prodPrisma) : val;
        }

        if (
          prop === "$transaction" ||
          prop === "$queryRaw" ||
          prop === "$queryRawUnsafe" ||
          prop === "$executeRaw" ||
          prop === "$executeRawUnsafe"
        ) {
          return (...args: unknown[]) =>
            resolveActivePrisma().then((client) => {
              const fn = Reflect.get(client, prop, client) as (
                ...a: unknown[]
              ) => unknown;
              return fn.apply(client, args);
            });
        }

        let cached = delegateCache.get(prop);
        if (!cached) {
          cached = createModelDelegateProxy(prop);
          delegateCache.set(prop, cached);
        }
        return cached;
      },
    });

export default prisma;
