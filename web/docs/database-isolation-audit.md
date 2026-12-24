# Simpluxe CRM database isolation audit

## Independent audit

The audit followed the repository instructions and the Prisma multitenancy, CRM security, Next.js App Router, Playwright, and React best-practices skills. It reviewed the uncommitted isolation work alongside the quotation changes. It preserved the Demo project allowlist, cookie-aware production routing, and separate database, Auth, and storage clients.

The previous database guard accepted a project-shaped username independently of the database host. It also rejected the documented direct Supabase hostname, allowed explicit development processes to claim production mode, and allowed seed commands that can alter existing Demo records or Auth users. The browser's Supabase SDK singleton could keep the previous project's browser client after a production/demo mode switch. Field encryption returned plaintext on missing keys and returned opaque ciphertext on a decryption failure. The contract runner omitted an app server and a base URL for browser specs.

The corrected guard verifies the actual Supabase endpoint form, blocks datasource overrides through the guarded CLI commands, and rejects shared Demo seeds. The local development command pins its server and browser environment labels. A missing Demo database now rejects an explicit Demo operation. Browser clients are cached by resolved target in the app, and service credentials are selected in a server module. The Next configuration rejects privileged keys in public Supabase variables before bundling. Database-backed tests and real authentication state are outside the mock runner.

## Read-only Demo findings

| Check | Observed result |
| --- | --- |
| Approved project | Database and Auth checks targeted `smstdqflpsxewklyhfgv`. |
| Demo user | Configured `DEMO_ACCOUNT_USER_ID` matched both Supabase Auth and the CRM user, with an active CRM tenant membership. A read using the configured Demo service client also matched the Auth UUID. |
| Owner | The configured `SUPER_ADMIN_EMAIL` matched zero Auth accounts in the Demo project. Google was disabled and email authentication was enabled. |
| Encryption | The application's decryptor rejected all 16 sampled stored field values with the current local key. The app has one `FIELD_ENCRYPTION_KEY` per process. The deployed Demo write-time key and its provenance could not be verified from the repository. |
| Storage | Neither required bucket existed. The read-only policy inspection returned no `storage.objects` policies. |
| Quotation migration | Prisma reported one pending migration out of ten. The database still requires `Quotation.leadId` and lacks the three new project fields. Quotation RLS is enabled and is not forced. No lead-dependent quotation policy was found. The app database role owns the table and can bypass RLS, so application tenant predicates remain essential. |

The running local development server reported the approved Demo target. The login page returned HTTP 200, an unauthenticated quotation page with a primary-mode cookie redirected to login, and an anonymous quotation API request with a Demo-mode cookie returned HTTP 401. Authenticated provider and mutation smoke checks require the approved configuration and operator participation.

## Configuration and approvals

### Field key

1. Locate the original Demo dataset's write-time `FIELD_ENCRYPTION_KEY` in the secret manager or deployment environment that originally wrote the Demo records. For a Demo deployment hosted separately, check that deployment's **Settings → Environment Variables**. For data created by a seed job, check the secret used by that job.
2. Set the matching 64-character hexadecimal value as `FIELD_ENCRYPTION_KEY` in `web/.env.local`. Restart `npm run dev` and repeat a Demo read. Keep the value out of chat, Git, logs, and public variables.
3. If provenance shows that the original data used a key shared with production, stop and agree on a separately approved compatibility or key migration plan. A single process currently cannot choose a separate field key by database target. The audit made no key rotation, re-encryption, or deployed secret changes.

### Google Super Admin

1. In the approved Demo project, open **Authentication → Sign In / Providers → Google** and configure the approved Google OAuth client after authorization.
2. In Google Cloud **Google Auth Platform → Clients → Web application**, add the Demo project callback `https://smstdqflpsxewklyhfgv.supabase.co/auth/v1/callback` to the authorized redirect URIs.
3. In Supabase **Authentication → URL Configuration → Redirect URLs**, add `http://localhost:3000/api/auth/callback`. Keep the deployed Demo site's existing Site URL. Use `NEXT_PUBLIC_SITE_URL=http://localhost:3000` for local development.
4. With approval, arrange first verified Google sign-in for the authorized owner account whose email matches local `SUPER_ADMIN_EMAIL`. Confirm the resulting Auth identity maps to the intended CRM identity and active tenant membership, and complete the existing MFA requirements. The shared demo account is a separate identity and is excluded from owner authorization.

[Supabase Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect configuration](https://supabase.com/docs/guides/auth/redirect-urls)

### Storage

Prepare these buckets in the approved Demo project after approval.

| Bucket | Access | Limit and types | Paths |
| --- | --- | --- | --- |
| `workspace-logos` | Public logo and avatar reads. Server-only uploads. | 5 MiB. PNG, JPEG, WebP, SVG under the current image validator. | `{tenantId}/logo.{ext}` and `avatars/{userId}/avatar.{ext}` |
| `crm-attachments` | Private. Server checks the attachment, lead, and tenant and issues a five-minute signed download. | 10 MiB. The existing attachment API accepts arbitrary MIME types. | `{tenantId}/leads/{leadId}/{timestamp}-{sanitizedName}` |

Leave direct browser object writes and bucket listing ungranted. The server service key handles upload and signing. Public logo delivery works via public object URLs. Attachment records retain a stored reference and return an authenticated app download URL. Logo and avatar uploads overwrite the same extension-specific path. Changing the extension can leave the older object. Attachment upload and database persistence are separate operations, and the current app has no storage-object garbage collection. Bucket creation and any existing-object cleanup require separate approval.

[Supabase bucket access models](https://supabase.com/docs/guides/storage/buckets/fundamentals) · [Supabase storage access control](https://supabase.com/docs/guides/storage/security/access-control)

### Quotation migration

The SQL adds nullable `projectTitle` and `projectDescription` text columns and a nullable `quotationDate` date column. It drops `NOT NULL` on `leadId` while retaining the lead foreign key and existing indexes. It defines no defaults, backfill, table drop, or data deletion. The predecessor migration is already applied. The DDL requires a table lock.

Apply the schema before running the new Prisma client against shared Demo data. Coordinate the public Demo application upgrade before creating quotations with a null `leadId`. An older Prisma client can still read existing rows after the DDL, but may fail when it reads a leadless quotation using its required-lead schema.

From `web/`, after explicit approval:

```powershell
npm.cmd run db:status
$env:ALLOW_SHARED_DEMO_SCHEMA_CHANGE = '1'
try { npm.cmd run db:migrate:deploy } finally { Remove-Item Env:ALLOW_SHARED_DEMO_SCHEMA_CHANGE }
npm.cmd run db:status
```

The preflight should show only the reviewed quotation migration pending. The approval flag opens the guarded deploy command for the current Demo environment and expires when removed. This audit did not apply it.

## Deployment boundary

Keep the production primary and its Demo variables on their respective projects. The server and public application environment labels must agree when both are present. The public primary URL requires a public anon or publishable key. The public Demo requires its own public URL, anon key, and matching server service credentials. Validate those bindings before releasing the new build. The audit made no changes to production data, deployed environment variables, Demo Auth users, or Demo buckets.

## Regression results

The baseline reproduced **71 passed, 17 failed, 1 skipped, and 3 unexecuted**. The final runnable set finished with **100 passed, 4 failed, 1 skipped, and 0 unexecuted**. It included 14 target-safety tests, one field encryption test, six OAuth tests, and four quotation tests that all passed. The explicit database-backed Projects test remained skipped because a disposable database was unavailable. The separately attempted Super Admin tenant-switch spec failed discovery because its imported `shared/lib/auth/super-admin-switch` module is absent from the baseline repository.

| Baseline case | Classification and outcome |
| --- | --- |
| Browser diagnostics for login, register, and unauthorized | The regression configuration had no base URL. All three passed against the isolated app server. |
| Public auth code split, public route errors, and protected redirects | The same missing base URL prevented navigation. All three passed after the runner fix. |
| Brand rendering, login initialization, and browser Web Worker | The same missing base URL prevented navigation. All three passed after the runner fix. |
| Hardening REG-001 | The missing base URL caused the original failure. After mock authentication, the route rendered the current Contacts heading. The test now navigates through a second protected module and passes. |
| Hardening REG-002 | Initially unexecuted after the preceding serial failure. The isolated rerun reaches Invoices and finds no Customize action on the rendered page. It remains failing. |
| Hardening REG-003 and REG-004 | Initially unexecuted after the preceding serial failure. Quotations and Deals both passed using the synthetic authenticated fixture. |
| Dashboard collected revenue | The test expected a literal UTC expression after the query moved to bounded payment-date comparisons. The revised test asserts both half-open boundaries and passed. |
| Financial overview and collections | Widget labels are still present under the current formatting. The test expects the old `&tab=payments` link. The current link uses a project detail route with `?tab=payments`, and the client receives but does not use the initial tab. The existing navigation contract remains unresolved. |
| Project schema defaults | The assertion predated the checked-in migration that changes the GST default to `EXCLUSIVE_OF_TAX`. The test now checks the migration and matching Prisma default and passed. |
| Project creation and edit modal | The canonical modal uses a large create size and a medium edit size. The exact assertion now reflects both and passed. |
| Project summary footer | Its border and background token values changed in the baseline. The refreshed assertion retained the footer placement and styling contract and passed. |
| Project details tabs | The existing single-screen detail renders payment history and overview instead of the expected payment and invoice tabs. It remains failing. |
| Project payment and schedule dialogs | The payment UI wires receipt creation and reversal, while the allocation and schedule hooks exist without the expected UI wiring. It remains failing. |

`npm run build` passed with loopback-only build configuration, including Prisma client generation and TypeScript checking. Prisma schema validation and targeted ESLint passed. Browser bundle inspection found zero matches for the configured private credential samples. A first shell-based build attempt lost the empty environment overrides and the guard correctly stopped it before database access. The successful retry passed an explicit environment object to the child process.
