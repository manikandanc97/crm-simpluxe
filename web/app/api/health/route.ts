import { NextResponse } from "next/server";
import prisma from "@/lib/server/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const revalidate = 0;

const DB_TIMEOUT_MS = 3000;

function hasRequiredConfig(): boolean {
  const hasDb = Boolean(process.env.DATABASE_URL?.trim());
  const hasSupabaseUrl = Boolean(
    (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)?.trim()
  );
  const hasSupabaseAnon = Boolean(
    (
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_ANON_KEY
    )?.trim()
  );
  const hasEncryptionKey = /^[0-9a-f]{64}$/i.test(
    process.env.FIELD_ENCRYPTION_KEY?.trim() ?? ""
  );
  return hasDb && hasSupabaseUrl && hasSupabaseAnon && hasEncryptionKey;
}

async function checkDatabase(): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const query = prisma.$queryRaw`SELECT 1`;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("timeout")), DB_TIMEOUT_MS);
    });
    await Promise.race([query, timeout]);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET() {
  const configOk = hasRequiredConfig();
  const dbOk = configOk ? await checkDatabase() : false;
  const healthy = configOk && dbOk;

  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checks: {
        config: configOk ? "ok" : "incomplete",
        database: dbOk ? "ok" : "unavailable",
      },
      timestamp: new Date().toISOString(),
    },
    {
      status: healthy ? 200 : 503,
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}
