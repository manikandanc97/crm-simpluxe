import { test, expect } from "@playwright/test";
import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import {
  assertAuthorizedOwner,
  assertOwnerApiAccess,
  getConfiguredOwnerEmail,
  hasVerifiedGoogleIdentity,
  isAuthorizedOwnerContext,
  isAuthorizedOwnerUser,
  isConfiguredDemoEmail,
  isDemoAccountIdentity,
  isOwnerConfigured,
  requireConfiguredOwnerEmail,
} from "../../lib/server/auth/owner";

function makeUser(overrides: Partial<SupabaseAuthUser> = {}): SupabaseAuthUser {
  return {
    id: "owner-uuid-1234",
    email: "manibct1817@gmail.com",
    aud: "authenticated",
    created_at: "2025-01-01T00:00:00.000Z",
    email_confirmed_at: "2025-01-01T00:00:00.000Z",
    app_metadata: {
      provider: "google",
      providers: ["google"],
    },
    user_metadata: {},
    identities: [
      {
        id: "ident-1",
        identity_id: "ident-1",
        user_id: "owner-uuid-1234",
        provider: "google",
        identity_data: { email: "manibct1817@gmail.com", email_verified: true },
        last_sign_in_at: "2025-01-01T00:00:00.000Z",
        created_at: "2025-01-01T00:00:00.000Z",
        updated_at: "2025-01-01T00:00:00.000Z",
      },
    ],
    ...overrides,
  };
}

test.describe("Single-Owner Authorization Guard (Phase 3)", () => {
  const originalEnv = { ...process.env };

  test.beforeEach(() => {
    process.env.SUPER_ADMIN_EMAIL = "manibct1817@gmail.com";
    process.env.DEMO_ACCOUNT_USER_ID = "demo-uuid-9999";
    process.env.DEMO_ACCOUNT_EMAIL = "demo@simpluxecrm.test";
  });

  test.afterEach(() => {
    process.env = { ...originalEnv };
  });

  test("fails closed when SUPER_ADMIN_EMAIL is missing or invalid", () => {
    delete process.env.SUPER_ADMIN_EMAIL;
    expect(isOwnerConfigured()).toBe(false);
    expect(getConfiguredOwnerEmail()).toBeNull();
    expect(isAuthorizedOwnerUser(makeUser())).toBe(false);
    expect(() => requireConfiguredOwnerEmail()).toThrow();
    expect(() => assertAuthorizedOwner(makeUser())).toThrow();
    expect(() =>
      assertOwnerApiAccess({
        id: "owner-uuid-1234",
        email: "manibct1817@gmail.com",
        isSuperAdmin: true,
      })
    ).toThrow();

    process.env.SUPER_ADMIN_EMAIL = "not-an-email";
    expect(isOwnerConfigured()).toBe(false);
    expect(isAuthorizedOwnerUser(makeUser())).toBe(false);
  });

  test("authorizes exact verified Google OAuth owner", () => {
    const owner = makeUser({ email: "  ManiBCT1817@Gmail.com " });
    expect(hasVerifiedGoogleIdentity(owner)).toBe(true);
    expect(isAuthorizedOwnerUser(owner)).toBe(true);
    expect(() => assertAuthorizedOwner(owner)).not.toThrow();

    expect(
      isAuthorizedOwnerContext({
        id: owner.id,
        email: owner.email,
        isSuperAdmin: true,
      })
    ).toBe(true);
    expect(() =>
      assertOwnerApiAccess({
        id: owner.id,
        email: owner.email,
        isSuperAdmin: true,
      })
    ).not.toThrow();
  });

  test("rejects unauthorized Google accounts", () => {
    const otherUser = makeUser({
      id: "attacker-uuid",
      email: "other@gmail.com",
      identities: [
        {
          id: "ident-2",
          identity_id: "ident-2",
          user_id: "attacker-uuid",
          provider: "google",
          identity_data: { email: "other@gmail.com", email_verified: true },
          last_sign_in_at: "2025-01-01T00:00:00.000Z",
          created_at: "2025-01-01T00:00:00.000Z",
          updated_at: "2025-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(isAuthorizedOwnerUser(otherUser)).toBe(false);
    expect(() => assertAuthorizedOwner(otherUser)).toThrow();
  });

  test("rejects email/password identity even with matching owner email or spoofed user_metadata", () => {
    const spoofed = makeUser({
      email_confirmed_at: "2025-01-01T00:00:00.000Z",
      app_metadata: { provider: "email", providers: ["email"] },
      user_metadata: {
        provider: "google",
        email_verified: true,
        role: "SUPER_ADMIN",
        isSuperAdmin: true,
      },
      identities: [
        {
          id: "ident-email",
          identity_id: "ident-email",
          user_id: "owner-uuid-1234",
          provider: "email",
          identity_data: { email: "manibct1817@gmail.com" },
          last_sign_in_at: "2025-01-01T00:00:00.000Z",
          created_at: "2025-01-01T00:00:00.000Z",
          updated_at: "2025-01-01T00:00:00.000Z",
        },
      ],
    });
    expect(hasVerifiedGoogleIdentity(spoofed)).toBe(false);
    expect(isAuthorizedOwnerUser(spoofed)).toBe(false);
    expect(() => assertAuthorizedOwner(spoofed)).toThrow();
  });

  test("rejects unconfirmed owner email", () => {
    const unconfirmed = makeUser({
      email_confirmed_at: undefined,
      user_metadata: { email_verified: true },
    });
    expect(hasVerifiedGoogleIdentity(unconfirmed)).toBe(false);
    expect(isAuthorizedOwnerUser(unconfirmed)).toBe(false);
  });

  test("prevents demo-to-owner privilege escalation even if misconfigured", () => {
    const demoUser = makeUser({
      id: "demo-uuid-9999",
      email: "demo@simpluxecrm.test",
    });
    expect(isDemoAccountIdentity(demoUser)).toBe(true);
    expect(isConfiguredDemoEmail("DEMO@simpluxecrm.test")).toBe(true);
    expect(isAuthorizedOwnerUser(demoUser)).toBe(false);
    expect(
      isAuthorizedOwnerContext({
        id: "demo-uuid-9999",
        email: "demo@simpluxecrm.test",
        isSuperAdmin: true,
      })
    ).toBe(false);
    expect(() => assertAuthorizedOwner(demoUser)).toThrow();

    // Even if DEMO_ACCOUNT_USER_ID collides with owner, demo never gets owner privileges
    const collidingDemo = makeUser({
      id: "demo-uuid-9999",
      email: "manibct1817@gmail.com",
    });
    expect(isAuthorizedOwnerUser(collidingDemo)).toBe(false);
  });
});
