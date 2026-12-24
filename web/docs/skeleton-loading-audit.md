# Simpluxe CRM loading audit

The inventory covers 27 App Router page entries. It includes 20 CRM entries, three of which redirect to Contacts, and seven public or account entries. Settings tabs, contextual drawers, document previews, and dialog states are listed separately where they share a route.

## Coverage

| Measure | Count |
| --- | ---: |
| Page entries discovered | 27 |
| Existing route loading files | 17 |
| Existing route fallbacks corrected directly or through shared skeletons | 16 |
| New route loading files | 2 |
| New named skeleton components for calendar, document, notifications, projects, and settings | 8 |
| Routes with at least one passing browser check recorded below | 13 |
| Routes without a passing browser check recorded below | 14 |
| Routes with passing desktop, tablet, and mobile loading scenarios | 2 |

Route files and skeleton components are counted separately. One component can serve both route navigation and client query loading. Static pages and redirects require no independent data skeleton. Browser coverage below refers to the named scenarios, so a passing smoke test does not establish every loading state for that route.

## Routes

| Route | Original loading issue | Implementation and coverage | Browser verification |
| --- | --- | --- | --- |
| `/` | The route fallback showed a CRUD table while the dashboard uses metrics and widgets. | Reused the dashboard composition for route and initial data loading. The skeleton uses neutral theme tokens and one loading announcement. | Desktop delayed dashboard and empty-workspace onboarding passed. Populated widget comparisons, tablet, and mobile pending. |
| `/contacts` | Initial and uncached contact view changes replaced the header and toolbar. | Kept search, filters, and the table header visible while rows load. Retained cached results on background errors. | Desktop delayed navigation, retained shell, and empty-state tests passed. Tablet and mobile pending. |
| `/companies` | Redirect fallback used a generic page header, and company query failures could replace cached rows. | Route fallback uses the shared CRM header. The destination Companies view keeps table controls and cached data during a failed refetch. | Pending responsive Companies tab and redirect checks. |
| `/leads` | The old lead module skeleton could flash on the way to Contacts. | The redirect uses the Contacts skeleton. | Desktop redirect smoke passed. Pending loading capture. |
| `/my-leads` | The redirect could show an unrelated role-module fallback. | Shares the Contacts fallback. | Pending redirect check. |
| `/deals` | Kanban skeleton columns had fixed widths on large screens. | Used the board's four-column desktop grid and compact horizontal columns. The existing details drawer uses the selected card data. | Desktop smoke passed. Pending populated board and narrow-width comparisons. |
| `/tasks` | Route loading hid the page title, and a refetch failure could hide cached tasks. | Shared page loading displays the task header. Main view preserves cached task data on refetch failures. | Pending task list, pagination, and detail dialog checks. |
| `/calendar` | Initial and availability loads replaced the entire page. Period changes could show a single block. | Kept the date toolbar and filters mounted. Added event-grid and sidebar placeholders, with empty and query error states resolved from the relevant requests. | Desktop, tablet, and mobile delayed load, refresh, populated and empty responses, and event dialog. The screenshot review found a clipped tablet heading. The toolbar now stacks until the desktop breakpoint. |
| `/quotations` | Route loading used a generic header, and a refetch failure could hide previously loaded quotations. | Shared list fallback shows the module header. Query errors preserve cached quotations. | Desktop smoke passed. Pending responsive list and filter verification. |
| `/quotations/new` | The parent list skeleton could appear while route data resolved. The editor had a text spinner during initialization. | Added a create route fallback and reused its section, customer field, summary, and action placeholders in the editor. | Pending wizard and submission verification. |
| `/quotations/[id]/edit` | Navigation and client query loading showed different layouts. | Both fallbacks use the editor grid and persistent edit heading. | Pending delayed edit fixture and submission verification. |
| `/quotations/[id]/pdf` | The preview showed a loading sentence. | Added placeholders within the document's page geometry and held space for the print button. Query failures expose retry. | Desktop, tablet, and mobile failure, retry, and populated preview. The screenshot review found a currency amount wrapping on mobile, which the final layout keeps on one line. |
| `/invoices` | The route skeleton showed too few columns. Refetch errors could replace cached invoice data. | Updated the column count and shared header, and kept cached invoices after failed refetches. | Desktop list mounted. Existing Customize-button regression failed. Pending responsive invoice states. |
| `/projects` | The fallback showed a metrics grid above a solid table block. | Matched the page header, filter toolbar, table, and summary footer. Cached project data remains visible on refetch errors. | Pending populated projects, filter, and pagination checks. |
| `/projects/new` | The route fallback used an unlabelled field stack. | Used a grouped project form skeleton with identity and ownership sections and footer actions. | Pending create and linked-deal selector verification. |
| `/projects/[id]` | Route and client query fallbacks contained anonymous blocks and an obsolete horizontal tab placeholder. | Reused a breadcrumb, title, action, and context-card skeleton for both query and route loading. | Pending financial and nonfinancial layouts and detail dialogs. |
| `/projects/[id]/edit` | The fallback resembled the larger creation form and lacked a retry path after failed fetches. | Matched the shorter edit form and added retry. Existing project data stays visible on refetch failures. | Desktop failed fetch, retry, and prefilled edit form passed. Submission, tablet, and mobile pending. |
| `/reports` | Selecting an uncached period or checking historical availability unmounted the period selector. | Kept the header and selector visible during content loading and after request errors. Export is disabled without report data. | Desktop cold period request and loaded report passed. Tablet, mobile, and period switching pending. |
| `/settings` | Profile, notifications, workspace, and CRM used the same dynamic fallback. Demo Management showed the Security fallback before its query loader. | Added tab-local notification, module grid, and demo skeletons. Demo Management shares one fallback for module and data loading and exposes retry. | Pending settings tab, drawer, and administrator checks. |
| `/notifications` | Navigation could use the dashboard fallback, and query rows lacked the list's spacing. | Added a notification-center loading boundary and shared feed-row placeholders. | Desktop delayed and empty feeds passed. Populated notifications, filters, tablet, and mobile pending. |
| `/login` | No independent page data fetch. | Existing form and sign-in pending states apply. | Isolated render and Google OAuth regressions passed. |
| `/register` | Redirect to login. | Redirect applies. | Isolated redirect and runtime checks passed. |
| `/forgot-password` | Redirect to login. | Redirect applies. | Pending dedicated redirect check. |
| `/reset-password` | Redirect to login. | Redirect applies. | Pending dedicated redirect check. |
| `/onboarding` | Redirect to login. | Redirect applies. | Pending dedicated redirect check. |
| `/unauthorized` | Static access-denied page. | Existing static UI applies. | Isolated render and runtime checks passed. |
| `/account-deleted` | Static account feedback with a client redirect. | Existing feedback applies. | Pending dedicated browser check. |

## Nested states

| Surface | Coverage | Remaining verification |
| --- | --- | --- |
| Dashboard metrics, charts, recent activity, collections, project status, schedule, search, and notification popover | Existing widget and popover placeholders remain. Route fallback now uses the dashboard composition. | Delayed independent queries, reference screenshots, and cached/timeframe transitions. |
| Contact, company, and deal forms and drawers | Existing form chunk and selected-record patterns apply. Shared skeleton shapes are decorative for assistive technology. | Dialog open, editing, linked record selectors, and mutations. |
| Bulk import mapping, validation, progress, and summary | Replaced chunk-loading spinners with compact step-specific placeholders. Upload and progress behavior use the existing flow. | Browser transitions and upload completion. Import utility regressions passed. |
| Task record picker, activity, and task modal | Existing localized loading and mutation feedback apply. | Delayed linked-record options, form submission, and activity. |
| Calendar event details | Existing deferred dialog opens from the selected event. | Tested opening a loaded event. The first deferred chunk has no dialog skeleton. |
| Quotation preview and customer/deal pickers | PDF skeleton and editor skeleton implemented. Existing picker controls and inline pending indicators apply. | In-app preview dialog, customer/deal failures, and save-and-preview flow. |
| Invoice details, payments, and timeline | Fixed the invoice details query's indefinite skeleton on failed requests. Added a localized retry state while keeping tabs in place. | Delayed invoice details, switching tabs, payment mutations, and invoice settings drawers. |
| Project payment history and activity | Payment rows load under the real table headers, with a retry for failed history loads. Existing activity skeleton applies where the activity surface is mounted. | Payment error and retry, role-specific details, available project subsections, and receipt mutations. |
| Settings Profile, Business, CRM, Notifications, Security, and Demo Management | Added distinct tab-level fallbacks for Notifications, CRM, and Demo Management. Profile still uses the shared identity layout. Existing workspace and security placeholders apply. Administration uses the existing Settings permissions and sections. | MFA enrollment, contextual settings chunks, media processing, and administrator-only actions. |
| Authentication and application shell | Existing auth initialization feedback and route guard remain. The added route fallbacks sit below the dashboard layout. | Protected hard refresh for all roles and auth failure paths. |
| Standard mutations | Existing button-level pending and submission guards apply. | Comprehensive create, update, delete, duplicate, and error checks. |

## Verification limits

Lint, TypeScript, and the isolated Next.js production build passed. All 14 focused loading tests passed and generated screenshot pairs. The isolated Next.js build used the existing generated Prisma client. The package-level build stopped during Prisma generation with Windows `EPERM` while another Node process had loaded `query_engine-windows.dll.node`.

The test database and Supabase endpoints used loopback isolation, with synthetic browser fixtures. The existing isolated suite has a collection error because the super-admin switch spec imports a removed module. The remaining seven spec files passed 36 tests. In the separate authenticated hardening spec, Leads, Quotations, and Deals smoke checks passed. Its invoice settings case failed because the mock page had no Customize button. The baseline invoice route also lacks that toolbar button.

The visual comparison uses screenshots of sampled states at desktop, tablet, and mobile sizes. Placeholder heights are estimates for content whose number of rows, permissions, or optional sections are unknown before data loads. No pixel-diff threshold or measured layout-shift limit was asserted across the application. Full route, nested-state, and mutation verification remains open. The Playwright tests and their screenshot pairs are recorded in [the focused suite](../tests/regression/skeleton-loading.spec.ts) and [its local results directory](../test-results/).
