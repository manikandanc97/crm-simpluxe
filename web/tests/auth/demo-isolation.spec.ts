import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import {
  assertAuthorizedOwner,
  isDemoAccountIdentity,
  resolveDemoLoginEmail,
} from "../../lib/server/auth/owner";
import {
  checkDemoMutationRateLimit,
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordLoginAttemptFailure,
} from "../../lib/server/auth/rate-limit";
import { POST as loginPost } from "../../app/api/auth/login/route";

const OWNER_EMAIL = "owner@example.com";
const DEMO_EMAIL = "demo-internal@example.com";
const DEMO_USERNAME = "simpluxe-demo-user";
const DEMO_ID = "9f21d714-6feb-46d9-96c7-f05eca642337";

function restoreEnv(snapshot: Record<string, string | undefined>) {
  for (const [key, value] of Object.entries(snapshot)) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
}

test.describe("Phase 4 Demo Authentication & Isolation", () => {
  let envSnapshot: Record<string, string | undefined>;

  test.beforeEach(() => {
    envSnapshot = {
      SUPER_ADMIN_EMAIL: process.env.SUPER_ADMIN_EMAIL,
      DEMO_ACCOUNT_EMAIL: process.env.DEMO_ACCOUNT_EMAIL,
      DEMO_ACCOUNT_USERNAME: process.env.DEMO_ACCOUNT_USERNAME,
      DEMO_ACCOUNT_USER_ID: process.env.DEMO_ACCOUNT_USER_ID,
    };
    process.env.SUPER_ADMIN_EMAIL = OWNER_EMAIL;
    process.env.DEMO_ACCOUNT_EMAIL = DEMO_EMAIL;
    process.env.DEMO_ACCOUNT_USERNAME = DEMO_USERNAME;
    process.env.DEMO_ACCOUNT_USER_ID = DEMO_ID;
  });

  test.afterEach(() => {
    restoreEnv(envSnapshot);
  });

  test("resolves configured demo username and email server-side without allowing owner email", () => {
    expect(resolveDemoLoginEmail(DEMO_USERNAME)).toBe(DEMO_EMAIL);
    expect(resolveDemoLoginEmail(DEMO_USERNAME.toUpperCase())).toBe(DEMO_EMAIL);
    expect(resolveDemoLoginEmail(DEMO_EMAIL)).toBe(DEMO_EMAIL);
    expect(resolveDemoLoginEmail(OWNER_EMAIL)).toBeNull();
    expect(resolveDemoLoginEmail("attacker@example.com")).toBeNull();
    expect(resolveDemoLoginEmail("")).toBeNull();
  });

  test("demo user identity is strictly rejected from production owner assertions", () => {
    const demoUser = {
      id: DEMO_ID,
      email: DEMO_EMAIL,
      email_confirmed_at: "2026-01-01T00:00:00Z",
      app_metadata: { provider: "google", providers: ["google"] },
      user_metadata: {},
      aud: "authenticated",
      created_at: "",
    };

    expect(isDemoAccountIdentity(demoUser)).toBe(true);
    expect(() => assertAuthorizedOwner(demoUser as never)).toThrow(/Demo accounts cannot access/i);
  });

  test("login route blocks owner and unknown emails, allows demo username pre-check, and rate limits", async () => {
    const ownerReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.10" },
      body: JSON.stringify({ identifier: OWNER_EMAIL, password: "wrong" }),
    });
    const ownerRes = await loginPost(ownerReq);
    expect(ownerRes.status).toBe(403);

    const demoPreReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.11" },
      body: JSON.stringify({ identifier: DEMO_USERNAME }),
    });
    const demoPreRes = await loginPost(demoPreReq);
    expect(demoPreRes.status).toBe(200);
    const demoPreBody = await demoPreRes.json();
    expect(demoPreBody.demo).toBe(true);
    // Internal email identity must never be leaked in login responses
    expect(JSON.stringify(demoPreBody)).not.toContain(DEMO_EMAIL);

    // Rate limiting check
    const ip = "198.51.100.42";
    const id = "rate-limit-probe";
    clearLoginRateLimit(ip, id);
    for (let i = 0; i < 8; i++) {
      expect(checkLoginRateLimit(ip, id).allowed).toBe(true);
      recordLoginAttemptFailure(ip, id);
    }
    const blocked = checkLoginRateLimit(ip, id);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    const limitedReq = new NextRequest("http://localhost:3000/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ identifier: id, password: "wrong" }),
    });
    const limitedRes = await loginPost(limitedReq);
    expect(limitedRes.status).toBe(429);
    expect(limitedRes.headers.get("Retry-After")).toBeTruthy();
  });

  test("demo mutation usage limiter enforces per-minute cap", () => {
    const uid = `demo-user-${Date.now()}`;
    const tid = `demo-tenant-${Date.now()}`;
    for (let i = 0; i < 120; i++) {
      expect(checkDemoMutationRateLimit(uid, tid).allowed).toBe(true);
    }
    const capped = checkDemoMutationRateLimit(uid, tid);
    expect(capped.allowed).toBe(false);
    expect(capped.retryAfterSeconds).toBeGreaterThan(0);
  });
});
