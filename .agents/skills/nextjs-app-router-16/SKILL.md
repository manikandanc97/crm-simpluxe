---
name: nextjs-app-router-16
description: Implement or review Next.js 16 App Router routes, rendering boundaries, caching, Proxy, and dynamic imports in Simpluxe CRM.
---

# nextjs-app-router-16

- Follow [web/AGENTS.md](../../../web/AGENTS.md). Use the relevant guide in the installed `web/node_modules/next/dist/docs/app/` for routing, Server and Client Components, rendering, and dynamic imports. Check the installed version against [the lockfile](../../../web/package-lock.json).
- Preserve the route groups and layout boundaries in `web/app/` and the provider boundary in [providers.tsx](../../../web/app/providers.tsx). Check [next.config.ts](../../../web/next.config.ts) before picking a caching strategy. For the current configuration, use the bundled `caching-without-cache-components` guide and keep session or tenant data out of shared caches.
- Preserve the [Proxy](../../../web/proxy.ts) matchers and [Supabase session propagation](../../../web/lib/supabase/proxy.ts). Protected data access and mutations still require server-side authorization.
