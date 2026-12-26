import { test, expect } from "@playwright/test";

test.describe("Health, Infrastructure & Security Headers", () => {
  test("TC-INF-001: /api/health returns 200 with ok status and no-store cache headers", async ({
    request,
  }) => {
    const res = await request.get("/api/health");
    expect(res.status()).toBe(200);

    const cacheControl = res.headers()["cache-control"] ?? "";
    expect(cacheControl).toContain("no-store");

    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.checks?.config).toBe("ok");
    expect(body.checks?.database).toBe("ok");
    expect(typeof body.timestamp).toBe("string");
  });

  test("TC-SEC-001: Global security headers are present on /login", async ({
    request,
  }) => {
    const res = await request.get("/login");
    expect(res.status()).toBe(200);

    const headers = res.headers();
    expect(headers["content-security-policy"]).toBeTruthy();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain(
      "frame-src 'self' https://accounts.google.com"
    );
    expect(headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toBe(
      "camera=(), microphone=(), geolocation=()"
    );
    expect(headers["cross-origin-opener-policy"]).toBe("unsafe-none");
    expect(headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  test("TC-SEC-002: Public verification API rejects invalid, XSS, SQLi & traversal tokens safely", async ({
    request,
  }) => {
    const badTokens = [
      "invalid-token-12345",
      "short",
      "<script>alert(1)</script>",
      "' OR '1'='1",
      "../../../etc/passwd",
      "a".repeat(256),
    ];

    for (const token of badTokens) {
      const encoded = encodeURIComponent(token);
      const res = await request.get(`/api/verify/${encoded}`);
      expect(
        [400, 404],
        `Unexpected status ${res.status()} for token: ${token.slice(0, 30)}`
      ).toContain(res.status());

      const headers = res.headers();
      if (res.status() === 404) {
        expect(headers["cache-control"] ?? "").toContain("no-store");
        expect(headers["x-robots-tag"] ?? "").toContain("noindex");
        expect(headers["referrer-policy"] ?? "").toBe("no-referrer");
      }

      const text = await res.text();
      expect(text).not.toContain("Prisma");
      expect(text).not.toContain("postgres");
      expect(text).not.toContain("stack");
    }
  });

  test("TC-SEC-003: /api/auth/login validates empty and nonexistent credentials without leaking stack traces", async ({
    request,
  }) => {
    const emptyRes = await request.post("/api/auth/login", { data: {} });
    expect([401, 429]).toContain(emptyRes.status());
    const emptyBody = await emptyRes.json();
    expect(emptyBody.success).toBe(false);
    expect(emptyBody.message).toBeTruthy();

    const invalidRes = await request.post("/api/auth/login", {
      data: {
        email: "qa-nonexistent-user@example.invalid",
        password: "WrongPassword123!",
      },
    });
    expect([401, 429]).toContain(invalidRes.status());
    const invalidBody = await invalidRes.json();
    expect(invalidBody.success).toBe(false);
    expect(["INVALID_CREDENTIALS", "RATE_LIMITED"]).toContain(invalidBody.code);
    expect(invalidRes.headers()["cache-control"] ?? "").toContain("no-store");
  });

  test("TC-SEC-004: /api/auth/login handles malformed JSON gracefully (no 500)", async ({
    request,
  }) => {
    const res = await request.post("/api/auth/login", {
      headers: { "content-type": "application/json" },
      data: "{not-valid-json",
    });
    expect(res.status()).toBeLessThan(500);
    expect([400, 401, 429]).toContain(res.status());
  });
});
