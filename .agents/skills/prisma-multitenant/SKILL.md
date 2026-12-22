---
name: prisma-multitenant
description: Write or review Simpluxe CRM Prisma queries, PostgreSQL schema and RLS changes, pagination, indexes, and tenant-scoped transactions.
---

# prisma-multitenant

- Start with [schema.prisma](../../../web/prisma/schema.prisma), `web/prisma/migrations/`, and the existing service under `web/lib/server/`. Check the installed Prisma CLI and client against [the lockfile](../../../web/package-lock.json). Use the official Prisma ORM v6 guides for [transactions](https://www.prisma.io/docs/orm/v6/prisma-client/queries/transactions), [pagination](https://www.prisma.io/docs/orm/v6/prisma-client/queries/pagination), and [query optimization](https://www.prisma.io/docs/orm/v6/prisma-client/queries/query-optimization-performance#solving-the-n1-problem). Preserve the installed Prisma 6 client and the existing datasource setup.
- Take tenant and record scope from the authorized server context. Scope reads, counts, aggregates, joins, nested writes, and mutations to that context. Check related IDs against the same tenant and preserve ownership, assignment, and soft-delete filters where applicable.
- Use [prisma.ts](../../../web/lib/server/prisma.ts) and preserve the demo versus production routing in [db-context.ts](../../../web/lib/server/db-context.ts). Keep all steps of a multi-write invariant on the same transaction client. Use parameterized SQL for raw queries. Evaluate RLS with the actual database role and retain app-side tenant predicates even when tables have RLS enabled.
- Preserve existing page contracts and stable ordering. Match indexes to tenant-first filtering, joins, and sort order, checking existing migrations first.
- Preserve database constraints and make retryable writes idempotent. Exercise same-tenant and cross-tenant cases on an isolated database when changing data access.
