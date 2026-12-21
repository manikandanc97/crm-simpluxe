import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

const _publicPaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/onboarding",
  "/account-deleted",
];

const _publicApiPaths = [
  "/api/auth/callback",
];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/_next/image/") ||
    (pathname.startsWith("/brand/") && /\.(png|jpg|jpeg|gif|svg|ico|webp|avif|woff2)$/.test(pathname)) ||
    /^\/[^/]+\.(png|jpg|jpeg|gif|svg|ico|webp|avif|woff2)$/.test(pathname) ||
    pathname === "/favicon.ico"
  ) {
    return;
  }

  // Update session and verify authentication via Supabase
  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
