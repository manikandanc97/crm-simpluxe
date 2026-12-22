# Simpluxe CRM page-level empty states

## Audit and implementation

Confirmed-empty modules could still mount their management layout with table columns, filters, toolbars, and pagination. Dashboard used a workspace flag that missed some record types, including pending tasks and meetings. Reports and Calendar showed the currently selected date range, which could never by itself establish that the workspace had no records.

The approved Dashboard design now uses the shared `PageEmptyState` presentation built on `EmptyState`. It uses a green Lucide icon, medium-weight title, muted supporting text, and shared buttons. `CRMPageContainer` fills the available shell content and lets the empty state grow below the existing header. The page state has no surface of its own and uses the existing layout without fixed viewport offsets.

| Audited area | Result |
| --- | --- |
| Dashboard | Workspace-level evidence includes deals, leads, operational records, invoices, customer and company records, projects, and activity. The onboarding state replaces widgets only when the workspace flag confirms emptiness. |
| Contacts, Leads, My Leads, Customers, Companies | The current entity view uses its unfiltered list. The header remains visible while the confirmed-empty branch omits the table, controls, and duplicate create button. Leads and My Leads use the existing Contacts redirect. |
| Tasks and Projects | An unfiltered server total of zero enables the page state. Filtered queries retain the management layout. Empty pages with records elsewhere retain pagination and show a page-specific message. |
| Deals and Kanban | The existing empty board branch uses the same Dashboard presentation. The create action appears once and uses the existing permission. |
| Quotations and Invoices | A successful unfiltered response with zero records replaces the table, filters, and pagination. Existing creation dialogs remain available through the shared action. |
| Calendar and Meetings | The calendar confirms availability across dates when the selected range is empty. Records in another period retain calendar navigation and filters. The empty view has no create shortcut because the existing Calendar creation control is a placeholder. |
| Reports and Analytics | A zero reporting period falls back to workspace availability. A genuinely empty workspace renders one page state. A populated workspace with an empty period retains the period selector and an All Time action. |
| Notifications | An empty feed omits search, categories, bulk actions, and the list card. Notification preferences remain accessible. |
| Settings, Super Admin, and nested detail pages | Settings forms, provisioning workflows, project tabs, invoice tabs, and editors were audited. Their workflows and compact states remain in place. This checkout has no standalone employee, department, role-management, or support-ticket page. |

Create and import actions use the existing permissions and dialogs. Their mutation callbacks and query invalidation refresh the lists that determine the branch. Relevant mutations also refresh the workspace availability signal. There are no new API routes, response fields, or schema changes.

## Browser evidence

Chromium rendered the actual page components with fixture authentication and API responses. The same fixture checked centered, chrome-free empty layouts at 1440 px and 390 px for 13 routes and views. The screenshots use a simulated application shell.

| View | Desktop | Mobile |
| --- | --- | --- |
| Dashboard | [Screenshot](../test-results/page-empty-validation/dashboard-1440.png) | [Screenshot](../test-results/page-empty-validation/dashboard-390.png) |
| Tasks | [Screenshot](../test-results/page-empty-validation/tasks-1440.png) | [Screenshot](../test-results/page-empty-validation/tasks-390.png) |
| Reports | [Screenshot](../test-results/page-empty-validation/reports-1440.png) | [Screenshot](../test-results/page-empty-validation/reports-390.png) |

## Validation and limits

- TypeScript, ESLint, and the direct Next.js production build passed.
- Chromium exercised first lead creation and CSV import through successful fixture responses, refresh after removal of the last row, loading, API error, background refetch, restricted actions, search and filter reset, pagination recovery, and date-range recovery. Live authenticated tenant coverage and sidebar-state visual checks remain open.

- The regression selection covering pipeline stages, report query conditions, analytics accuracy, session isolation, and project APIs passed 24 tests. The live project database test was skipped.
- The dashboard availability check was exercised with fixture responses for an empty tenant and tenants with only tasks, meetings, projects, invoices, customers, companies, or deals.
- In this checkout, the existing import form calls `/crm/leads/import` but the local Next.js API has no handler for that path. The form's successful server response can be simulated to verify that the list replaces the empty state. A live import depends on the backend serving that existing endpoint.
- The full npm build stops at Prisma generation because Windows returns EPERM on the query-engine DLL rename. The direct production build uses the existing generated Prisma client.
