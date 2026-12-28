import { NextResponse } from "next/server";
import { runWithDbMode } from "@/lib/server/db-context";
import {
  getConfiguredDemoIdentity,
  getConfiguredOwnerEmail,
  normalizeEmail,
} from "@/lib/server/auth/owner";
import { getDemoAccountConfig } from "@/lib/server/demo/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_CONTACT_URL = "https://simpluxe.in/#contact";

function getSafeContactUrl(): string {
  const raw = process.env.NEXT_PUBLIC_CONTACT_URL?.trim();
  if (!raw) return DEFAULT_CONTACT_URL;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // Fall back to canonical contact URL if env value is invalid
  }
  return DEFAULT_CONTACT_URL;
}

export async function GET() {
  const contactUrl = getSafeContactUrl();
  const headers = { "Cache-Control": "no-store" };

  try {
    return await runWithDbMode("demo", async () => {
      const ownerEmail = getConfiguredOwnerEmail();
      const lookup = await getDemoAccountConfig();

      let enabled = false;
      let demoEmail: string | null = null;

      if (lookup.status === "found") {
        enabled = Boolean(lookup.config.isEnabled);
        demoEmail = normalizeEmail(lookup.config.username) || null;
      } else {
        const envDemo = getConfiguredDemoIdentity();
        const fallback = normalizeEmail(envDemo.email || envDemo.username);
        if (fallback && (envDemo.userId || envDemo.email)) {
          enabled = true;
          demoEmail = fallback;
        }
      }

      // Never expose owner credentials or return credentials when disabled
      if (!enabled || !demoEmail || (ownerEmail && demoEmail === ownerEmail)) {
        return NextResponse.json(
          {
            success: true,
            data: {
              enabled: false,
              email: null,
              password: null,
              contactUrl,
            },
          },
          { headers },
        );
      }

      const publicPassword = process.env.DEMO_PUBLIC_PASSWORD?.trim() || null;

      return NextResponse.json(
        {
          success: true,
          data: {
            enabled: true,
            email: demoEmail,
            password: publicPassword,
            contactUrl,
          },
        },
        { headers },
      );
    });
  } catch {
    // Fail closed so the login page remains functional even if demo DB is unavailable
    return NextResponse.json(
      {
        success: true,
        data: {
          enabled: false,
          email: null,
          password: null,
          contactUrl,
        },
      },
      { headers },
    );
  }
}
