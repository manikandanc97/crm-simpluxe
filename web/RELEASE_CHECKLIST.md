# Release Checklist (Pre-Flight)

Before deploying Simpluxe CRM to a production environment (Vercel, AWS, etc.), follow this checklist to ensure stability and security.

## 1. Environment Variables
- [ ] `.env` is fully populated based on `.env.example`.
- [ ] `SIMPLUXE_APP_ENV=production` (or Vercel production environment) is set; production primary database/auth/storage targets use the production project.
- [ ] Public demo variables (`DEMO_DATABASE_URL`, `DEMO_DIRECT_URL`, `NEXT_PUBLIC_DEMO_SUPABASE_URL`, `NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY`, `DEMO_SUPABASE_SERVICE_ROLE_KEY`/`DEMO_SUPABASE_SERVICE_KEY`) either are unset or all consistently target the verified non-production project, never production.
- [ ] Local development `.env.local` contains no production credentials and points all primary + `DEMO_*` targets at the same verified non-production project with `SIMPLUXE_APP_ENV=development`.
- [ ] `NEXT_PUBLIC_API_URL` is set to the live production NestJS backend URL (e.g. `https://api.yourdomain.com/api` or `https://backend.Simpluxe CRM.com/api`).
- [ ] `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are valid.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` is kept strictly secret on the backend and NOT prefixed with `NEXT_PUBLIC_`.
- [ ] `DATABASE_URL` is pointing to the production pooler (e.g. Supabase port `6543` with `?pgbouncer=true`).
- [ ] `DIRECT_URL` is pointing to the production direct connection (e.g. Supabase port `5432`).
- [ ] `ALLOWED_ORIGINS` on the backend includes the production frontend domain (e.g. `https://Simpluxe CRM.vercel.app`).
- [ ] `UPSTASH_REDIS_REST_URL` and `TOKEN` are populated for rate-limiting.


## 2. Database & Migrations
- [ ] Verified that NO developer uses `npx prisma db push` on the production database.
- [ ] Migration/reset/push commands are run through the guarded scripts from `/web` (or guarded `npx prisma migrate deploy`); `prisma.config.ts` blocks destructive commands for production/shared demo.
- [ ] The deployment pipeline executes `npm run db:migrate:deploy` or guarded `npx prisma migrate deploy` successfully and only after migration review/approval.
- [ ] No shared demo data reset/truncate/delete, destructive demo seed, or demo account overwrite has been performed without explicit approval; encryption keys have not been rotated/replaced.
- [ ] Automated tests use loopback mock resources or a separately supplied disposable PostgreSQL test database. `PLAYWRIGHT_AUTH_STATE`, when used, contains synthetic loopback sessions.
- [ ] Install the quotation migration before releasing Prisma clients that select the new fields. Upgrade all readers before enabling creation of deal-linked quotations without a lead.
- [ ] Point-in-time recovery and database backups are enabled in Supabase.

## 3. Storage & Buckets
- [ ] `workspace-logos` is public for logos and avatars, with a 5 MiB limit and PNG, JPEG, WebP, and SVG enabled.
- [ ] `crm-attachments` is private with a 10 MiB limit. The CRM checks tenant and lead access before issuing a five-minute signed download.
- [ ] Storage object writes and attachment signing use the server service key. Keep browser object write and listing grants disabled for these buckets.

## 4. Build & Smoke Test
- [ ] Run `npx tsc --noEmit` and confirm 0 errors.
- [ ] Run `npm run build` and ensure Next.js generated the static/dynamic routing matrix without failures.
- [ ] Verify you can log in, create a Lead, convert it to a Deal, and issue a Quotation successfully.

## 5. Security & Domain
- [ ] Custom domain is configured with HTTPS strictly enforced.
- [ ] OAuth providers (Google, GitHub) are updated to accept the new production callback URLs.
