# Simpluxe CRM

Simpluxe CRM is an enterprise-grade Customer Relationship Management (CRM) platform built with a modern Next.js stack. It supports multi-tenancy, Role-Based Access Control (RBAC), advanced pipeline management, task delegation, and AI-driven insights.

## Core Features
- **Multi-Tenant Architecture**: Strict row-level logic ensuring data isolation per workspace/tenant.
- **Robust RBAC**: Role-Based Access Control down to the database mutation level.
- **Lead & Pipeline Management**: KanBan drag-and-drop interfaces for tracking deal progression.
- **Financial Documents**: Seamless Quotation to Invoice workflows with dynamic item calculations.
- **AI Integration**: RAG-ready AI insights and intelligent conversational agents.
- **Advanced Global Search**: Tenant-aware, debounced, database-driven global search.
- **Enterprise Grade Security**: Sliding window rate-limiting, secure headers, and Supabase SSR integration.

## Tech Stack
- **Framework**: Next.js 16.2 (App Router, Turbopack)
- **Language**: TypeScript
- **Database**: PostgreSQL
- **ORM**: Prisma 
- **Authentication**: Supabase Auth (SSR)
- **Styling**: Tailwind CSS & Shadcn UI
- **State Management**: Zustand & React Query

## Requirements
- Node.js 20+
- PostgreSQL Database (Local or Supabase)

## Local Setup & Installation

### 1. Clone & Install
```bash
git clone https://github.com/your-org/Simpluxe CRM.git
cd Simpluxe CRM/crm
npm install
```

### 2. Environment Setup (local development)
Never use production Supabase credentials for local development. Local `.env.local` must set:
- `SIMPLUXE_APP_ENV=development` and `NEXT_PUBLIC_SIMPLUXE_APP_ENV=development`. The `npm run dev` entry point pins both values.
- Primary `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_KEY` / `SUPABASE_SERVICE_ROLE_KEY`
- Matching `DEMO_DATABASE_URL`, `DEMO_DIRECT_URL`, `NEXT_PUBLIC_DEMO_SUPABASE_URL`, `NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY`, and `DEMO_SUPABASE_SERVICE_KEY` / `DEMO_SUPABASE_SERVICE_ROLE_KEY` aliases
- The original Demo dataset's `FIELD_ENCRYPTION_KEY` from its approved secret store. A new key or a production key cannot substitute for the Demo key.

All primary and `DEMO_*` values must resolve to the same verified non-production Supabase project. The shared non-production/demo project is also used by the deployed public demo; do not reset, truncate, reseed, or otherwise delete its existing data/accounts unless explicitly approved. Placeholders and the complete variable reference are in [`.env.example`](./.env.example) (use the demo/non-production section for local dev, never production secrets). The guard validates database, Supabase Auth, and storage targets consistently and fails closed on missing, mixed, unknown, or production targets.

### 3. Database Initialization
Use the guarded scripts from `/web`. They load `.env.local` and run the centralized safety checks before any Prisma command:
```bash
npm run db:status
npm run db:migrate:deploy        # shared demo requires ALLOW_SHARED_DEMO_SCHEMA_CHANGE=1 after review/approval
```
`prisma generate`/`prisma validate` remain safe read-only commands. `migrate reset`, `migrate dev`, `db push`, `db execute`, `db pull`, and `migrate resolve` are blocked against the shared demo/production projects; use a disposable isolated localhost test database for destructive schema work. Prisma CLI invocations run from `web/` are also guarded by `prisma.config.ts`. Do not bypass the guard by running Prisma from another directory.

> [!WARNING]
> Do NOT use `npx prisma db push` against the production or shared demo database. Never run destructive demo seeds (`--reset-demo`) or overwrite existing demo accounts/data without explicit approval.

### 4. Run Development Server
```bash
npm run dev
```
Normal local development always resolves database, auth, and storage to the demo project configuration, regardless of mode cookies or dual-DB flags.

### 5. Tests
The mock Playwright runners replace DB and Supabase configuration with loopback targets. The optional `PLAYWRIGHT_AUTH_STATE` accepts synthetic loopback state only. Run browser and contract regressions with `npx playwright test --config playwright.regression.config.ts` from `web/`. Live PostgreSQL tests require a separately supplied disposable loopback database and `RUN_PHASE4B2_PG=1` with `SIMPLUXE_APP_ENV=test`.

## Production Deployment
The application is pre-configured for deployment on Vercel or any standard Node.js environment.
1. Populate production `.env` variables in your hosting provider (keep `SIMPLUXE_APP_ENV=production` or rely on `VERCEL_ENV=production`/`NODE_ENV=production`; keep production primary and verified non-production `DEMO_*` targets separate).
2. Ensure build command is `npm run build` (which includes `prisma generate`).
3. Deploy your database migrations using `npm run db:migrate:deploy` or `npx prisma migrate deploy` from `/web`; the guard allows production deploys only for the production project and blocks destructive commands.

## Documentation
For security architectures and release preparation, see:
- [SECURITY.md](./SECURITY.md)
- [CHANGELOG.md](./CHANGELOG.md)
- [RELEASE_CHECKLIST.md](./RELEASE_CHECKLIST.md)
- [FEATURE_MATRIX.md](./FEATURE_MATRIX.md)
