import { expect, test } from "@playwright/test";
import { NextRequest } from "next/server";
import {
  assertOwnerApiAccess,
  isAuthorizedOwnerContext,
} from "../../lib/server/auth/owner";
import {
  isMissingDemoTableError,
  isTokenIssuedBeforeInvalidation,
} from "../../lib/server/demo/config";
import {
  getAuthorizedSettingsNav,
  isSectionAuthorized,
} from "../../features/settings/constants/settings-nav-config";
import {
  GET as demoAccountGet,
  PATCH as demoAccountPatch,
  POST as demoAccountPost,
} from "../../app/api/auth/demo-account/route";
import { POST as revokeSessionsPost } from "../../app/api/auth/demo-account/revoke-sessions/route";
import { POST as resetDemoPost } from "../../app/api/auth/demo-account/reset/route";

const OWNER_EMAIL = "manibct1817@gmail.com";
const DEMO_EMAIL = "demo-internal@example.com";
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

test.describe("Phase 5 Owner-Only Demo Account Management", () => {
  let envSnapshot: Record<string, string | undefined>;

  test.beforeEach(() => {
    envSnapshot = {
      SUPER_ADMIN_EMAIL: process.env.SUPER_ADMIN_EMAIL,
      DEMO_ACCOUNT_EMAIL: process.env.DEMO_ACCOUNT_EMAIL,
      DEMO_ACCOUNT_USER_ID: process.env.DEMO_ACCOUNT_USER_ID,
    };
    process.env.SUPER_ADMIN_EMAIL = OWNER_EMAIL;
    process.env.DEMO_ACCOUNT_EMAIL = DEMO_EMAIL;
    process.env.DEMO_ACCOUNT_USER_ID = DEMO_ID;
  });

  test.afterEach(() => {
    restoreEnv(envSnapshot);
  });

  test("only the verified owner context passes centralized owner authorization", () => {
    expect(
      isAuthorizedOwnerContext({
        id: "owner-uuid",
        email: OWNER_EMAIL,
        isSuperAdmin: true,
      })
    ).toBe(true);

    expect(
      isAuthorizedOwnerContext({
        id: "owner-uuid",
        email: OWNER_EMAIL.toUpperCase(),
        isSuperAdmin: true,
      })
    ).toBe(true);

    // Demo account must never pass even if misconfigured with isSuperAdmin
    expect(
      isAuthorizedOwnerContext({
        id: DEMO_ID,
        email: DEMO_EMAIL,
        isSuperAdmin: true,
      })
    ).toBe(false);

    // Non-owner or missing flag rejected
    expect(
      isAuthorizedOwnerContext({
        id: "other-uuid",
        email: "other@example.com",
        isSuperAdmin: true,
      })
    ).toBe(false);

    expect(
      isAuthorizedOwnerContext({
        id: "owner-uuid",
        email: OWNER_EMAIL,
        isSuperAdmin: false,
      })
    ).toBe(false);

    expect(() =>
      assertOwnerApiAccess({
        id: DEMO_ID,
        email: DEMO_EMAIL,
        isSuperAdmin: false,
      })
    ).toThrow(/Only the authorized Super Admin owner/i);
  });

  test("session invalidation timestamp accurately rejects older and unverifiable JWTs", () => {
    const invalidatedAt = new Date("2026-12-21T12:00:00.500Z");
    const invalidatedSec = Math.floor(invalidatedAt.getTime() / 1000);

    // No invalidation timestamp allows token
    expect(isTokenIssuedBeforeInvalidation(invalidatedSec - 60, null)).toBe(false);

    // Token issued strictly before invalidation is rejected
    expect(isTokenIssuedBeforeInvalidation(invalidatedSec - 1, invalidatedAt)).toBe(true);
    expect(isTokenIssuedBeforeInvalidation(invalidatedSec, invalidatedAt)).toBe(true);

    // Token issued strictly after invalidation is allowed
    expect(isTokenIssuedBeforeInvalidation(invalidatedSec + 1, invalidatedAt)).toBe(false);

    // Missing iat fails closed when invalidation is set
    expect(isTokenIssuedBeforeInvalidation(undefined, invalidatedAt)).toBe(true);
  });

  test("Demo Management settings tab is strictly gated by canManageDemoAccount", () => {
    expect(isSectionAuthorized("demo-management", "ADMIN", ["*"], false, false)).toBe(false);
    expect(isSectionAuthorized("demo-management", "SUPER_ADMIN", ["*"], true, false)).toBe(false);
    expect(isSectionAuthorized("demo-management", "SUPER_ADMIN", ["*"], true, true)).toBe(true);

    const demoNav = getAuthorizedSettingsNav("ADMIN", ["settings.manage"], false, false)
      .flatMap((c) => c.items)
      .map((i) => i.id);
    expect(demoNav).not.toContain("demo-management");

    const ownerNav = getAuthorizedSettingsNav("SUPER_ADMIN", ["*"], true, true)
      .flatMap((c) => c.items)
      .map((i) => i.id);
    expect(ownerNav).toContain("demo-management");
  });

  test("detects unmigrated DemoAccountConfig table errors safely", () => {
    expect(
      isMissingDemoTableError(new Error('relation "DemoAccountConfig" does not exist'))
    ).toBe(true);
    expect(isMissingDemoTableError(new Error("connection timeout"))).toBe(false);
  });

  test("all demo management API routes fail closed without verified owner auth", async () => {
    const getReq = new NextRequest("http://localhost:3000/api/auth/demo-account", {
      method: "GET",
    });
    const getRes = await demoAccountGet(getReq);
    expect([401, 403, 500]).toContain(getRes.status);

    const patchReq = new NextRequest("http://localhost:3000/api/auth/demo-account", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "new-demo" }),
    });
    const patchRes = await demoAccountPatch(patchReq);
    expect([401, 403, 500]).toContain(patchRes.status);

    const postReq = new NextRequest("http://localhost:3000/api/auth/demo-account", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "demo@simpluxe.in", password: "Simpluxe@4829" }),
    });
    const postRes = await demoAccountPost(postReq);
    expect([401, 403, 500]).toContain(postRes.status);

    const revokeReq = new NextRequest(
      "http://localhost:3000/api/auth/demo-account/revoke-sessions",
      { method: "POST" }
    );
    const revokeRes = await revokeSessionsPost(revokeReq);
    expect([401, 403, 500]).toContain(revokeRes.status);

    const resetReq = new NextRequest(
      "http://localhost:3000/api/auth/demo-account/reset",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ confirmation: "RESET" }),
      }
    );
    const resetRes = await resetDemoPost(resetReq);
    expect([401, 403, 500]).toContain(resetRes.status);
  });
});
