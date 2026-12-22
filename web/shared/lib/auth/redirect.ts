const DEFAULT_AUTH_REDIRECT = "/";

const DISALLOWED_NEXT_PREFIXES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/onboarding",
  "/api/auth/callback",
];

/**
 * Validates a relative redirect path to prevent open-redirect attacks.
 * Only allows single-slash relative paths on the same origin.
 */
export function sanitizeRedirectPath(
  candidate: string | null | undefined,
  fallback: string = DEFAULT_AUTH_REDIRECT
): string {
  if (!candidate || typeof candidate !== "string") {
    return fallback;
  }

  const trimmed = candidate.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\") ||
    trimmed.includes("\\") ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return fallback;
    }

    const normalized = `${parsed.pathname}${parsed.search}${parsed.hash}`;
    const isDisallowed = DISALLOWED_NEXT_PREFIXES.some(
      (prefix) =>
        parsed.pathname === prefix || parsed.pathname.startsWith(`${prefix}/`)
    );

    if (isDisallowed) {
      return fallback;
    }

    return normalized;
  } catch {
    return fallback;
  }
}

const EXACT_APPROVED_ORIGINS = new Set([
  "http://localhost:3000",
  "https://crm.simpluxe.in",
  "https://simpluxe.in",
  "https://Simpluxe CRM.vercel.app",
  "https://Simpluxe CRM.com",
  "https://app.Simpluxe CRM.com",
]);

/**
 * Checks whether an origin is an approved ClixPro CRM application origin
 * for OAuth redirect_to and callback handling.
 */
export function isApprovedAuthOrigin(origin: string | null | undefined): boolean {
  if (!origin || typeof origin !== "string") {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const normalized = parsed.origin;
  if (EXACT_APPROVED_ORIGINS.has(normalized)) {
    return true;
  }

  const configuredOrigin = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ]
    .filter((v): v is string => Boolean(v))
    .map((v) => {
      try {
        return new URL(v).origin;
      } catch {
        return "";
      }
    });

  if (configuredOrigin.includes(normalized)) {
    return true;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase();
  return (
    hostname === "simpluxe.in" ||
    hostname.endsWith(".simpluxe.in") ||
    hostname.endsWith(".vercel.app") ||
    hostname.endsWith(".Simpluxe CRM.com")
  );
}
