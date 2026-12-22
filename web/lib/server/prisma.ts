import { PrismaClient } from "@prisma/client";
import {
  detectRequestDbMode,
  getDbMode,
  hasExplicitDbMode,
  isDemoDualDbEnabled,
} from "./db-context";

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

export const prodPrisma = globalForPrisma.prodPrisma ?? createPrismaClient();

const demoDatabaseUrl = process.env.DEMO_DATABASE_URL?.trim();
export const demoPrisma = demoDatabaseUrl
  ? (globalForPrisma.demoPrisma ?? createPrismaClient(demoDatabaseUrl))
  : prodPrisma;

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prodPrisma = prodPrisma;
  if (demoDatabaseUrl) {
    globalForPrisma.demoPrisma = demoPrisma;
  }
}

async function resolveActivePrisma(): Promise<PrismaClient> {
  if (!isDemoDualDbEnabled()) return prodPrisma;
  const mode = await detectRequestDbMode();
  return mode === "demo" ? demoPrisma : prodPrisma;
}

function getSyncPrisma(): PrismaClient {
  if (!isDemoDualDbEnabled()) return prodPrisma;
  return getDbMode() === "demo" ? demoPrisma : prodPrisma;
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

export const prisma: PrismaClient = isDemoDualDbEnabled()
  ? (new Proxy(prodPrisma, {
      get(_target, prop) {
        if (hasExplicitDbMode()) {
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
    }) as PrismaClient)
  : prodPrisma;

export default prisma;
