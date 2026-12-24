"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";

// Only these static CRM paths are eligible for telemetry. Record and auth
// routes are excluded, including any new routes added outside this list.
const trackedPaths = new Set([
  "/",
  "/calendar",
  "/companies",
  "/contacts",
  "/deals",
  "/invoices",
  "/leads",
  "/my-leads",
  "/notifications",
  "/projects",
  "/quotations",
  "/reports",
  "/settings",
  "/tasks",
]);

function isTrackedUrl(url: URL) {
  return (
    url.origin === window.location.origin &&
    trackedPaths.has(url.pathname) &&
    !url.search &&
    !url.hash
  );
}

function filterEvent<T extends { url: string }>(event: T): T | null {
  try {
    const page = new URL(event.url, window.location.origin);
    if (!isTrackedUrl(page) || !isTrackedUrl(new URL(window.location.href))) {
      return null;
    }

    if (document.referrer) {
      const referrer = new URL(document.referrer);
      const isOriginOnly = referrer.pathname === "/" && !referrer.search && !referrer.hash;
      if (!isOriginOnly && !isTrackedUrl(referrer)) return null;
    }

    return { ...event, url: `${page.origin}${page.pathname}` };
  } catch {
    return null;
  }
}

export function VercelTelemetry() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [started, setStarted] = useState(false);
  const eligible = trackedPaths.has(pathname) && searchParams?.size === 0;

  // Keep the SDKs mounted once started so Speed Insights can update its route
  // after a visit to an excluded page. Every event still passes the URL filter.
  if (!started && eligible) setStarted(true);
  if (!started) return null;

  return (
    <>
      <Analytics beforeSend={filterEvent} />
      <SpeedInsights beforeSend={filterEvent} />
    </>
  );
}
