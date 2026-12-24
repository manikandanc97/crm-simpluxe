# Responsive Design, Accessibility, Cross-Device Compatibility & Visual Verification Audit

**Repository:** `crm-simpluxe`  
**Date:** 2026-12-24  
**Continues from:** [`docs/audits/ui-ux-standardization-audit.md`](ui-ux-standardization-audit.md)  
**Environment:** Isolated local Next.js 16.5.1 production build (`http://127.0.0.1:3100`) using loopback mock Supabase auth (`http://127.0.0.1:54321`), synthetic INR datasets (including long names/emails and `₹1,24,56,789` values), and Playwright + `@axe-core/playwright`. No Production or Demo customer records were accessed or modified.

---

## 1. Executive Summary

This audit resolved the authenticated visual verification gap from the previous UI standardization audit by running a live isolated production server with loopback mock authentication across **8 viewport sizes** (`320×568` through `1920×1080`). Real visual inspection caught several high-impact responsive and accessibility defects that static code review alone had missed — including a clipped mobile profile avatar across every authenticated page, a collapsed mobile `CRMToolbar` search input overlapping filter dropdowns, a `CalendarWidget` header overlap on desktop, missing bottom padding beneath the fixed mobile bottom navigation bar, a vertically collapsed button on mobile auth error cards, and 37 critical/serious non-contrast WCAG 2.2 AA axe violations.

All confirmed non-contrast axe violations were reduced to **0** across every verified route at both desktop (`1440×900`) and mobile (`390×844`), and zero page-level horizontal overflow was observed at any tested viewport.

---

## 2. Screen-by-Screen Verification Matrix

| Screen | Mobile (`320–430`) | Tablet (`768–1024`) | Laptop (`1280–1366`) | Desktop (`1440–1920`) | Accessibility (WCAG 2.2 AA) | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `/login` | Pass | Pass | Pass | Pass | Brand contrast note* | Verified (no overflow) |
| `/` (Dashboard) | Fixed | Pass | Pass | Fixed | Pass (0 non-contrast) | Fixed & Verified |
| `/tasks` | Fixed | Pass | Pass | Pass | Pass (0 non-contrast) | Fixed & Verified |
| `/calendar` | Fixed | Pass | Pass | Pass | Pass (0 non-contrast) | Fixed & Verified |
| `/quotations` | Fixed | Pass | Pass | Pass | Pass (0 non-contrast) | Fixed & Verified |
| `/invoices` | Fixed | Pass | Pass | Pass | Pass (0 non-contrast) | Fixed & Verified (empty mock state) |
| `/reports` | Fixed | Pass | Pass | Pass | Pass (0 non-contrast) | Fixed & Verified |
| `/settings` | Fixed | Pass | Pass | Pass | Pass (0 non-contrast) | Fixed & Verified |
| `/projects/new` | Pass | Pass | Pass | Pass | Pass (0 non-contrast) | Verified |
| `/projects/[id]` | Pass | Pass | Pass | Pass | Pass (0 non-contrast) | Verified |
| `/contacts`, `/deals`, `/projects` | Partial** | Partial** | Partial** | Partial** | Not completed** | Mock schema error boundary** |
| `/invoices/[id]/pdf`, `/quotations/[id]/pdf` | Unverified | Unverified | Unverified | Unverified | Unverified | Not rendered in mock run |
| Demo Management / Super Admin | Unverified | Unverified | Unverified | Unverified | Unverified | Requires separate admin fixture |

\* **Brand color contrast (`#FFFFFF` on `#009650`):** Ratio is **3.86:1** (WCAG 2.2 AA requires `4.5:1` for normal text). Preserved because the approved brand palette must not be modified without design approval.  
\** Our synthetic mock payloads for `/api/crm/customers`, `/api/crm/deals`, and `/api/crm/projects` did not match all required response fields, triggering the app's error boundary (`Something went wrong`). Those routes require richer fixture alignment in a follow-up test pass.

---

## 3. Confirmed Responsive & Accessibility Issues Fixed

| # | Severity | Scope / Route | Root Cause | Fix Implemented |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **High** | Global mobile topbar (`320px`, `390px`) | Left flex wrapper in `topbar.tsx` and container in `GlobalSearch.tsx` lacked `min-w-0`, causing the search button to push the `AK` profile avatar off the right edge. | Added `min-w-0` to both `topbar.tsx` and `GlobalSearch.tsx`. |
| 2 | **High** | Global mobile shell (`< 768px`) | `DashboardShell.tsx` `<main>` had no bottom clearance for the fixed `MobileBottomNav` bar, obscuring bottom content. | Added `pb-20 md:pb-0` to `<main>`. |
| 3 | **High** | `CRMToolbar` mobile (`tasks-390x844`, all table pages) | Search input container used `flex-1 min-w-0`, collapsing to ~20px and overlapping `"All Status"` dropdown when filters sat beside it. | Changed to `w-full basis-full sm:w-auto sm:basis-auto sm:flex-1 sm:max-w-xs md:max-w-sm group sm:min-w-[200px]`. |
| 4 | **High** | Dashboard `CalendarWidget` (`1440×900`) | Header `flex items-center justify-between` without wrapping collided `"SCHEDULE"` / `"Dec 2026"` into `<` `>` prev/next chevron buttons. | Switched to `flex flex-wrap items-center justify-between gap-2 px-4 py-3` and hid the `Today` icon below `2xl`. |
| 5 | **Medium** | `protected-route.tsx` mobile error cards | `flex-1` inside `flex-col sm:flex-row` set `flex-basis: 0%` vertically, squishing the `Refresh Profile` button to `16px` height on mobile. | Updated all 3 action buttons to `w-full sm:flex-1`. |
| 6 | **Medium** | `DialogContent` (all short mobile viewports) | Missing vertical max-height and scroll container risked clipping tall dialogs on `320×568` or when the virtual keyboard is open. | Added `max-h-[calc(100dvh-2rem)] overflow-y-auto`. |
| 7 | **Critical (a11y)** | `/calendar` (`aria-required-parent`, 35 nodes) | Day cells had `role="gridcell"` without wrapping `role="grid"` / `role="row"` ancestors. | Removed orphaned `role="gridcell"` / `aria-selected`, added valid `aria-current={isToday ? "date" : undefined}` and `data-selected`. |
| 8 | **Critical (a11y)** | `/` Dashboard mobile (`button-name`) | `+ Create New` trigger hid its text with `hidden sm:inline` without an `aria-label`. | Added `aria-label="Create New"` and `aria-hidden="true"` on the icon. |
| 9 | **Critical (a11y)** | `/calendar` mobile (`button-name`) | `+ New Event` button hid its text with `hidden sm:inline` without an `aria-label`. | Added `aria-label="New Event"` and `aria-hidden="true"` on the icon. |
| 10 | **Serious (a11y)** | `/reports` & all tables (`scrollable-region-focusable`) | Inner `.overflow-auto` table wrapper lacked keyboard focusability. | Added `tabIndex={0}` and focus-visible ring on the scrollable table wrapper in `web/shared/ui/table.tsx`. |
| 11 | **Medium (a11y)** | `BaseSidebar.tsx` | Sidebar group labels used `<h4>` before page `<h1>` and multiple `<nav>` elements lacked distinct `aria-label`s. | Changed group labels to `<p>` and added `aria-label={group.label || "Sidebar navigation"}` to each `<nav>`. |

---

## 4. Branding Consistency Investigation (`C` Monogram)

A full repository search confirmed that **only 3 image assets exist** in the codebase:
- `web/app/icon.svg` — green rounded square (`#009650`) with white **`C`**
- `web/app/apple-icon.png` — green rounded square with white **`C`**
- `web/app/favicon.ico` — app favicon

`web/public/brand/` is currently empty, and `web/features/auth/components/simple-brand-logo.tsx` renders the same `#009650` square with white **`C`** next to `"Simpluxe CRM"`.

Per scope restrictions (*"Do not create a new logo or introduce a different brand palette"*), no new logo graphic was invented. **Decision needed from owner:** either provide the approved Simpluxe logo asset files for `web/public/brand/` (and app icons), or authorize replacing the legacy `C` glyph with `S` inside the existing `#009650` rounded square.

---

## 5. Changed Files

- `web/features/dashboard/components/topbar.tsx`
- `web/features/dashboard/components/GlobalSearch.tsx`
- `web/features/dashboard/components/DashboardShell.tsx`
- `web/features/dashboard/components/CalendarWidget.tsx`
- `web/features/dashboard/components/CreateNewMenu.tsx`
- `web/features/calendar/components/CalendarGrid.tsx`
- `web/features/calendar/components/CalendarHeader.tsx`
- `web/features/auth/components/protected-route.tsx`
- `web/shared/components/crm/CRMToolbar.tsx`
- `web/shared/components/sidebar/BaseSidebar.tsx`
- `web/shared/ui/dialog.tsx`
- `web/shared/ui/table.tsx`

---

## 6. Tested Browsers, Viewports & Screenshots

- **Browser engine tested:** Headless Chromium (Playwright `1.62.1`).
- **Browser engines NOT installed locally:** Firefox and WebKit are not installed in `%LOCALAPPDATA%\ms-playwright` on this machine. No physical Safari/iOS/Android devices were tested.
- **Viewports tested:** `320×568`, `360×800`, `390×844`, `768×1024`, `1024×768`, `1280×720`, `1440×900`, `1920×1080`.
- **Before/After screenshots directory:** `C:\Users\Hp\.gemini\antigravity\brain\50f90104-66ae-40bd-b465-d6dfa79f8195\scratch\screenshots\{before,after}\`
  - Key pairs inspected visually:
    - `dashboard-1440x900.png` (`CalendarWidget` header overlap → clean aligned layout)
    - `dashboard-390x844.png` (clipped `AK` avatar → fully visible unclipped header)
    - `tasks-390x844.png` (collapsed overlapping search bar → crisp full-width search row)
    - `dashboard-320x568.png` / `tasks-320x568.png` / `quotations-390x844.png`

---

## 7. Remaining Limitations & Follow-Up Items

1. **Brand primary contrast:** `#FFFFFF` text on `#009650` is `3.86:1` (fails AA `4.5:1` for normal text). Deepening `--primary` slightly (e.g., to `#007A41`) would meet AA contrast if approved by design.
2. **Tasks `320px` filter row:** At `320×568`, the `All Priorities` select trigger slightly touches the right edge of the toolbar card; tightening mobile select min-width or adding `flex-wrap` on the inner filter group would give extra breathing room.
3. **Touch target sizes (`< 24px`):** Standard `16×16` checkboxes (`login` "Keep me signed in", table "Select all" checkboxes) and compact `20px` table sort header buttons remain below WCAG 2.2 AA `24×24px` target size unless given expanded hit-area padding.
4. **Full fixture alignment:** Align mock fixtures for `/contacts`, `/deals`, `/projects`, `/invoices`, and PDF preview routes (`/invoices/[id]/pdf`, `/quotations/[id]/pdf`) to complete live visual verification of those remaining views.
5. **Cross-engine verification:** Install Firefox/WebKit Playwright binaries in CI or a dedicated QA environment to verify non-Chromium engines and print/PDF rendering.
6. **Legacy `clixpro` localStorage cleanup:** `web/app/account-deleted/page.tsx` line 24 removes a legacy `clixpro` key during account deletion; harmless and retained for backwards compatibility.
