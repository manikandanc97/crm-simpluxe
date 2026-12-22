import { NextResponse } from "next/server";
import { invalidateAuthContextCache } from "@/lib/server/auth-context";
import { DB_MODE_COOKIE_NAME } from "@/lib/server/db-context";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
    await supabase.auth.signOut();
    invalidateAuthContextCache(user?.id);
  } catch {
    invalidateAuthContextCache();
  }

  const response = NextResponse.json({
    success: true,
    message: "Logged out successfully",
  });
  response.cookies.set(DB_MODE_COOKIE_NAME, "", {
    path: "/",
    maxAge: 0,
    sameSite: "lax",
  });
  return response;
}
