---
name: crm-security-auth
description: Implement or review Simpluxe CRM authentication, Supabase SSR sessions, Google OAuth, API authorization, RBAC, super-admin access, CSP, or payment controls.
---

# crm-security-auth

- Read [SECURITY.md](../../../web/SECURITY.md), then inspect the current [auth context](../../../web/lib/server/auth-context.ts) and [server permission checks](../../../web/lib/server/auth/permissions.ts). Use current code for implementation details. Supabase SSR 0.12.4 and supabase-js 2.112.2 were verified at setup.
- Preserve verified identity, cookie refresh and propagation through `web/lib/supabase/`, and the Google OAuth code exchange and redirect rules in [the callback](../../../web/app/api/auth/callback/route.ts). Follow the [Supabase SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client). Validate redirect targets with the existing helper.
- Require server auth and permission checks before protected work. Derive workspace access from verified membership or the existing privileged flow. Check record scope on every protected action, including bulk operations and exports. Require the configured owner and applicable MFA checks for super-admin actions. Client guards and tenant selectors are UI inputs.
- Use existing API error handling and rate-limit helpers where applicable. Keep service credentials and session material server-only and out of logs. Review [CSP and related headers](../../../web/next.config.ts) alongside the popup and checkout contracts when changing origins or policies.
- For payment changes, enforce existing server-side permissions, tenant ownership, authoritative amounts, and transaction invariants. For any provider callback, use the provider's verification API before trusting the event and make processing idempotent. Find the affected payment routes under `web/app/api/crm/`.
