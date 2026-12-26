import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DB_MODE_COOKIE_NAME, runWithDbMode } from "@/lib/server/db-context";
import { getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  getConfiguredOwnerEmail,
  normalizeEmail,
} from "@/lib/server/auth/owner";
import {
  isConfiguredOrPersistedDemoIdentity,
  resolveDemoLoginState,
} from "@/lib/server/demo/config";
import {
  checkLoginRateLimitDistributed,
  clearLoginRateLimitDistributed,
  getClientIpFromHeaders,
  recordLoginAttemptFailureDistributed,
} from "@/lib/server/auth/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ownerEmail = getConfiguredOwnerEmail();
  if (!ownerEmail) {
    return NextResponse.json(
      {
        success: false,
        code: "OWNER_CONFIG_MISSING",
        message: "Owner authentication is not configured.",
      },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    identifier?: string;
    username?: string;
    email?: string;
    password?: string;
    rememberMe?: boolean;
  };

  const identifier = normalizeEmail(body?.identifier ?? body?.username ?? body?.email);
  const password = typeof body?.password === "string" ? body.password : "";
  const rememberMe = Boolean(body?.rememberMe);
  const clientIp = getClientIpFromHeaders(request.headers);

  // Enforce rate limiting before inspecting identity or contacting Supabase Auth
  const rateLimit = await checkLoginRateLimitDistributed(clientIp, identifier);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        code: "RATE_LIMITED",
        message: "Too many login attempts. Please wait a few minutes before trying again.",
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      }
    );
  }

  if (!identifier) {
    await recordLoginAttemptFailureDistributed(clientIp, identifier);
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Never allow password login for the production owner account
  if (identifier === ownerEmail) {
    await recordLoginAttemptFailureDistributed(clientIp, identifier);
    return NextResponse.json(
      {
        success: false,
        code: "PASSWORD_LOGIN_DISABLED",
        message:
          "Email and password login is disabled for production accounts. Please use Continue with Google.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Securely resolve persisted demo username or email server-side against Demo DB
  return runWithDbMode("demo", async () => {
  const demoLoginState = await resolveDemoLoginState(identifier);
  if (!demoLoginState.isDemoIdentifier || !demoLoginState.email) {
    await recordLoginAttemptFailureDistributed(clientIp, identifier);
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (!demoLoginState.enabled) {
    return NextResponse.json(
      {
        success: false,
        code: "DEMO_DISABLED",
        message: "Demo access is currently disabled by the administrator.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const resolvedEmail = demoLoginState.email;

  // Backwards-compatible pre-check mode when no password is supplied
  if (!password) {
    return NextResponse.json(
      { ok: true, demo: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const { url: supabaseUrl, anonKey: supabaseAnonKey } =
    getSupabasePublicConfig("demo");

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      {
        success: false,
        code: "AUTH_NOT_CONFIGURED",
        message: "Authentication service is not configured.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const cookiesToApply: Array<{
    name: string;
    value: string;
    options?: Record<string, unknown>;
  }> = [];

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          const cookieOpts = { ...options };
          if (cookieOpts.maxAge !== 0) {
            if (rememberMe) {
              cookieOpts.maxAge = 30 * 24 * 60 * 60;
            } else {
              delete cookieOpts.maxAge;
              delete cookieOpts.expires;
            }
          }
          cookiesToApply.push({ name, value, options: cookieOpts });
        });
      },
    },
  });

  const { data, error } = await supabase.auth.signInWithPassword({
    email: resolvedEmail,
    password,
  });

  if (error || !data?.user || !data?.session) {
    await recordLoginAttemptFailureDistributed(clientIp, identifier);
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_CREDENTIALS",
        message: "Invalid email or password.",
      },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Strictly verify the authenticated Supabase user is the controlled demo account
  const matchesAuthoritativeId =
    !demoLoginState.userId || data.user.id === demoLoginState.userId;
  if (
    !matchesAuthoritativeId ||
    !(await isConfiguredOrPersistedDemoIdentity(data.user)) ||
    normalizeEmail(data.user.email) === ownerEmail
  ) {
    await supabase.auth.signOut().catch(() => {});
    await recordLoginAttemptFailureDistributed(clientIp, identifier);
    return NextResponse.json(
      {
        success: false,
        code: "FORBIDDEN",
        message: "This account is not permitted to sign in via demo password login.",
      },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  await clearLoginRateLimitDistributed(clientIp, identifier);

  const response = NextResponse.json(
    {
      success: true,
      ok: true,
      demo: true,
      accessToken: data.session.access_token,
      user: { id: data.user.id },
    },
    { headers: { "Cache-Control": "no-store" } }
  );

  for (const { name, value, options } of cookiesToApply) {
    response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2]);
  }

  if (rememberMe) {
    response.cookies.set("simpluxe_remember_me", "1", {
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
    response.cookies.set(DB_MODE_COOKIE_NAME, "demo", {
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
      sameSite: "lax",
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
    });
  } else {
    response.cookies.set("simpluxe_remember_me", "", {
      path: "/",
      maxAge: 0,
      sameSite: "lax",
    });
    response.cookies.set(DB_MODE_COOKIE_NAME, "demo", {
      path: "/",
      sameSite: "lax",
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response;
  });
}
