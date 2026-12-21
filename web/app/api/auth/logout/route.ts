import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Ignore logout errors if token is already invalidated
  }

  return NextResponse.json({
    success: true,
    message: "Logged out successfully",
  });
}
