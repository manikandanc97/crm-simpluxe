# ClixPro CRM empty-state audit

## Findings

The CRM had a shared empty-state component, but its dashed border, muted surface, icon container, minimum heights, and custom button recipes were a poor fit for existing cards and table cells. Callers repeatedly overrode those defaults. Reports, Kanban, calendar, settings, and detail tabs also maintained separate markup with different icon treatments and spacing.

The main tables grouped search and filters under the same message even though their toolbars already had working reset handlers. Several empty views inferred success from an absent payload. Calendar, notifications, global search, and project tabs could therefore report zero results after a failed request or before the relevant request had settled. Some creation shortcuts had no permission check or pointed at a placeholder flow.

The audit covered the active App Router pages, shared tables and feedback components, widget and chart implementations, settings sections, record tabs, pickers, and dialogs. The route inventory showed that Leads and My Leads redirect into Contacts. Customers and Companies are Contacts views, Meetings is part of Calendar and task workflows, and Super Admin demo provisioning lives in Settings. The employee API supplies selectors. The frontend has no standalone employee, department, role-management, or support-ticket screen to migrate.

## Shared component

`web/shared/components/EmptyState.tsx` owns the visual hierarchy, spacing, semantic colors, Lucide icon treatment, status text, and shared Button styles. It has records, search, filter, and onboarding variants, with inline, compact, default, and large sizes. The compact and inline sizes serve smaller table cells, widgets, dropdowns, and tabs. The containing card, table, or Kanban column supplies its own surface.

Primary and secondary actions accept either an href or a callback. Disabled link actions render as disabled buttons. Callers supply the action when the existing role, permission, and record state allow it. The component has no client directive or query dependencies. Interactive callers retain control of their own rendering and behavior.

`CRMDataTable.tsx` renders the empty state inside a spanning table row with the existing column headers. Search and filter variants use the list's existing reset handler. The table keeps its skeleton and retry branches and retains cached rows during a failed background request.

## Coverage and changes

| Surface | Updated behavior |
| --- | --- |
| Contacts, Leads, My Leads, Customers, Companies | View-specific record titles, distinct search and filter feedback, reset through the existing toolbar handlers |
| Tasks, Quotations, Invoices, Projects | Shared table feedback, filter and search recovery, existing list loading and paging flows |
| Deals and Pipeline | Standard empty board, compact columns, create actions gated by the existing deal permission |
| Calendar and Meetings | Agenda state for an empty period or excluded event types, filter reset, calendar request failure and retry, compact meeting prerequisites |
| Dashboard | Onboarding actions, hot leads, recent customers and activity, upcoming meetings, task follow-ups, calendar widget, project status, pipeline summary, collections and outstanding payments |
| Reports and Analytics | Shared chart, sales activity, sources, team performance, customer, follow-up, activity, and goal panels. Background fetching keeps settled data visible |
| Notifications and global search | Initial loading, request error, and successful empty results render separately. Search and category resets use current controls |
| Project and invoice details | Compact task, invoice, payment, milestone, audit timeline and activity states. Project child-query failures offer retry |
| Settings and nested controls | Sessions, revenue targets, Super Admin demo setup, custom fields, task checklist, and record and assignee selectors |

The calendar-only adapter and the unused page feedback wrapper were removed. Tables, cards, columns and tabs now share their state styling directly. Creation actions in modified empty states use existing permission checks. The onboarding header's duplicate create and import buttons were consolidated into its shared state. Calendar agenda no longer offers a creation action that only displayed a placeholder toast.

## Before and after

The same browser fixture renders the previous component from HEAD and the current component with the application's Tailwind stylesheet. Screenshot pairs cover desktop, tablet with dark mode, and mobile. Opening these local links requires the workspace artifacts under `web/test-results/empty-state-audit`.

| Viewport | Before | After |
| --- | --- | --- |
| Desktop | [Before](../test-results/empty-state-audit/before-desktop.png) | [After](../test-results/empty-state-audit/after-desktop.png) |
| Tablet, dark theme | [Before](../test-results/empty-state-audit/before-tablet-dark.png) | [After](../test-results/empty-state-audit/after-tablet-dark.png) |
| Mobile | [Before](../test-results/empty-state-audit/before-mobile.png) | [After](../test-results/empty-state-audit/after-mobile.png) |

## Validation

- TypeScript passed with `tsc --noEmit --incremental false`. ESLint passed with `npm run lint`.
- Chromium exercised the actual Contacts, Leads, Customers, Companies, Tasks, Invoices, Quotations and Projects tables with fixture data. Each passed its loading guard, contextual empty title, search reset, and filter reset. The browser also passed calendar agenda reset, Kanban add-action visibility and callback, and the chart empty path.
- Desktop, tablet dark mode, and mobile fixtures passed horizontal overflow, loading/error/empty precedence, retry, cached-row retention, and the onboarding callback. The screenshots are component fixtures. Authenticated navigation across every tenant route, live API transitions, and layout-shift metrics were outside the verified browser coverage.
- The existing browser and session regression selection passed all 15 tests on the isolated server. The broader regression command reported 59 passed, 17 failed, one skipped, and three not run. Ten browser cases were invoked by a runner without a base URL. The other seven source-contract failures reproduced on HEAD in an archived baseline. The full isolated preset also stopped on an existing import of the absent `shared/lib/auth/super-admin-switch` module.
- The npm build script reached Prisma generation, then hit Windows EPERM while renaming its query-engine DLL on both the normal and elevated attempts. The direct Next.js production build passed using the already-generated Prisma client.

## Source files

All paths below are relative to `web`.

- `app/(dashboard)/calendar/page.tsx`
- `app/(dashboard)/contacts/page.tsx`
- `app/(dashboard)/deals/page.tsx`
- `app/(dashboard)/invoices/page.tsx`
- `app/(dashboard)/notifications/page.tsx`
- `app/(dashboard)/quotations/page.tsx`
- `app/(dashboard)/reports/page.tsx`
- `app/(dashboard)/tasks/page.tsx`
- `features/calendar/components/CalendarGrid.tsx`
- `features/calendar/components/EmptyState.tsx`
- `features/calendar/components/MeetingForm.tsx`
- `features/companies/components/CompaniesDataTable.tsx`
- `features/companies/components/company-sections/CompanyFieldsSection.tsx`
- `features/contacts/components/ContactsCompaniesPanel.tsx`
- `features/contacts/components/ContactsDataTable.tsx`
- `features/dashboard/components/CalendarWidget.tsx`
- `features/dashboard/components/DashboardOnboardingHub.tsx`
- `features/dashboard/components/GlobalSearch.tsx`
- `features/dashboard/components/HotLeads.tsx`
- `features/dashboard/components/NotificationPanel.tsx`
- `features/dashboard/components/OutstandingPaymentsWidget.tsx`
- `features/dashboard/components/PendingFollowups.tsx`
- `features/dashboard/components/PipelineSummaryWidget.tsx`
- `features/dashboard/components/ProjectStatusWidget.tsx`
- `features/dashboard/components/RecentActivities.tsx`
- `features/dashboard/components/RecentCustomers.tsx`
- `features/dashboard/components/UpcomingCollectionsWidget.tsx`
- `features/dashboard/components/UpcomingMeetings.tsx`
- `features/deals/components/deal-sections/DealFieldsSection.tsx`
- `features/invoices/components/InvoicesDataTable.tsx`
- `features/invoices/components/invoice-detail/InvoicePaymentsTab.tsx`
- `features/invoices/components/invoice-detail/InvoiceTimelineTab.tsx`
- `features/pipeline/components/DealDrawer.tsx`
- `features/pipeline/components/PipelineColumn.tsx`
- `features/projects/components/ProjectActivityTab.tsx`
- `features/projects/components/ProjectInvoicesTab.tsx`
- `features/projects/components/ProjectMilestonesTab.tsx`
- `features/projects/components/ProjectPaymentsTab.tsx`
- `features/projects/components/ProjectTasksTab.tsx`
- `features/projects/components/ProjectsDataTable.tsx`
- `features/projects/components/ProjectsPageClient.tsx`
- `features/quotations/components/QuotationsDataTable.tsx`
- `features/reports/components/LeadSourceChart.tsx`
- `features/reports/components/PerformanceTable.tsx`
- `features/reports/components/RecentActivities.tsx`
- `features/reports/components/RevenueTarget.tsx`
- `features/reports/components/SalesActivities.tsx`
- `features/reports/components/TopCustomers.tsx`
- `features/reports/components/UpcomingFollowUps.tsx`
- `features/settings/components/DemoManagementSettings.tsx`
- `features/settings/components/RevenueTargetSettings.tsx`
- `features/settings/components/SessionsSettings.tsx`
- `features/tasks/components/TaskChecklistTab.tsx`
- `features/tasks/components/TaskRelatedRecordPicker.tsx`
- `features/tasks/components/TasksDataTable.tsx`
- `shared/components/EmptyState.tsx`
- `shared/components/charts/ChartContainer.tsx`
- `shared/components/crm/ActivityTimeline.tsx`
- `shared/components/crm/AssigneeSelector.tsx`
- `shared/components/crm/CRMDataTable.tsx`
- `shared/components/crm/PageFeedbackStates.tsx`
