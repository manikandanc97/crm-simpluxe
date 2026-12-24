# Simpluxe CRM — Dynamic Single & Multi-Project Quotation System Report

Date: 2026-12-23

## 1. Implementation Summary

Implemented the unified single-project and multi-project quotation workflow using **one single-page editor**, **one dynamic A4 document/PDF renderer**, **deterministic paise-based pricing and allocation**, and the existing **four-stage connected business lifecycle** (`PROPOSAL`, `NEGOTIATION`, `WON`, `LOST`).

- **Single-page editor (`QuoteForm.tsx`):** Reuses existing shadcn/ui primitives, design tokens, React Hook Form, Zod, and TanStack Query. Displays one project by default with no multi-project clutter. Supports existing customer selection (`useCustomers`) or inline customer creation, project-level pricing only (no per-service qty/rate/amount/discount/tax fields), multiline service descriptions, dynamic `Additional Scope` (single project) / `Common Scope` (multi-project) with include/exclude toggle and editable sections/items, live paise-precision subtotal/discount/tax/total summary, and per-project allocation breakdown when multiple projects share a discount or tax.
- **Dynamic PDF / preview renderer (`QuotationDocument.tsx` + `quotation-document.module.css`):** Single shared renderer for preview and print-to-PDF. Preserves Simpluxe branding, green accent, clean white background, subtle alternating table rows, A4 pagination, page numbering (`Page X of Y`), and minimal business contact footer. Automatically adapts layout between single-project (project name as `h1`, no redundant numbering, 2-column `Services` / `Description` table, `02 / ADDITIONAL SCOPE`) and multi-project (quotation title as `h1`, numbered project blocks with individual amounts, combined `Total Project Investment`, `02 / COMMON SCOPE` with `"Applies to all included projects."`). Completely omits scope sections when disabled or empty.
- **Backward-compatible structured data model (`Quotation.items` JSON v2):** Stores `{ version: 2, projects, commonScope }` in the existing `Quotation.items` `Json?` column. Historical flat-item array quotations are transparently normalized into a single-project view without data loss or database backfill.
- **Quotation → Contact → Deals synchronization:** Creating a quotation resolves or creates **one** Customer (by ID or `emailHash`, never silently merging by name) and **one Deal per project** starting in `PROPOSAL`. Stable project UUIDs maintain Deal associations across edits, reordering, and revisions.
- **Independent negotiation & lock protection:** Editing one project in a multi-project quotation updates only that project's linked Deal and recalculates the quotation total without duplicating Deals. Projects whose linked Deal is `WON` or `LOST` are locked (`409 Conflict` on modification/removal and disabled in the UI). Removing an unlocked project preserves the Deal and logs `QUOTATION_PROJECT_REMOVED` instead of deleting business history.
- **Deal Won → Automatic Project Creation:** Extended `ensureProjectForWonDeal()` to discover multi-project quotations via `TimelineEvent` linkage metadata when `Quotation.dealId !== dealId`, extract the exact matching project by `dealId`, copy its services and applicable Additional/Common Scope into `Project.description`, use its confirmed `finalAmount`, and persist the immutable snapshot in `PROJECT_AUTO_CREATED`.
- **Financial consistency:** Reuses `computeProjectFinancials()`, `Invoice`, `Payment`, `ProjectPaymentAllocation`, and `syncCustomerRevenue()`. Partial acceptance (e.g. ₹45,000 quote → ₹25,000 WON, ₹20,000 LOST, ₹10,000 paid → ₹15,000 outstanding) preserves quotation history while keeping confirmed bookings, collections, and outstanding balances exact.

## 2. Files Modified & Added

### Modified
- `shared/types/quotation.ts` — Added `QuotationServiceItem`, `QuotationProjectItem`, `QuotationScopeItem`, `QuotationScopeSection`, `QuotationCommonScope`, `QuotationStructuredPayload`, and optional `projects` / `commonScope` on `QuotationType`.
- `shared/validations/quotation.ts` — Added structured v2 Zod schemas, `scaled()`, `paiseToNumber()`, `allocatePaiseDeterministically()` (largest-remainder method), `quotationProjectTotals()`, `isStructuredQuotationPayload()`, `normalizeQuotationStructure()`, `filterActiveScopeSections()`, and retained `legacyQuotationFormSchema` for backward compatibility.
- `lib/server/crm/lifecycle-rules.ts` — Added `formatProjectDescriptionFromStructuredQuotation()` and `hasProjectCommercialChanged()`.
- `lib/server/crm/quotations.ts` — Added `loadDealStageMap()`, `buildStructuredPayload()`, structured v2 support in `quotationWriteData()` and `serializeQuotation()`, and optional overrides on `syncDealFromQuotation()`.
- `app/api/crm/quotations/route.ts` — One Customer + one Deal per project in `PROPOSAL`, stable project UUIDs, and `TimelineEvent` linkage metadata.
- `app/api/crm/quotations/[id]/route.ts` — Per-project stable-ID matching, `WON`/`LOST` lock guards (`409`), safe removal audit trail (`QUOTATION_PROJECT_REMOVED`), independent Deal sync, revision preservation, and live `dealStage` hydration.
- `lib/server/crm/projects.ts` — Extended `ensureProjectForWonDeal()` to resolve multi-project quotations via `TimelineEvent` metadata and copy project-specific services + applicable Additional/Common Scope.
- `features/quotations/utils/quotation-duplicate.ts` — Clones structured `projects` (with fresh UUIDs and cleared `dealId`/`dealStage`) and `commonScope`.
- `features/quotations/components/QuoteForm.tsx` — Unified single/multi-project editor with existing customer picker, project-level pricing, multiline services, dynamic Additional/Common Scope, and live deterministic allocation summary.
- `features/quotations/components/QuotationDocument.tsx` — Dynamic single/multi-project document renderer shared by preview and print-to-PDF.
- `features/quotations/components/quotation-document.module.css` — Approved Simpluxe A4 print styles, subtle alternating rows, green brand accent, dynamic pagination, and page numbering.
- `tests/quotations/quotation-pricing.spec.ts` — Updated legacy pricing test to import `legacyQuotationFormSchema`.
- `tests/lifecycle/unified-lifecycle.spec.ts` — Updated legacy quotation-first test to import `legacyQuotationFormSchema`.

### Added
- `tests/quotations/multi-project-quotation.spec.ts` — 8 tests covering single/multi-project validation, deterministic paise allocation, legacy normalization, commercial change detection, structured project description snapshots, partial acceptance financials, and empty/disabled scope omission.
- `docs/multi-project-quotation-report.md` — This implementation report.

## 3. Database Schema Changes

**None required.** Structured single/multi-project data and Additional/Common Scope are stored in the existing `Quotation.items` (`Json?`) column with `version: 2`, and multi-project Deal linkage is persisted in both `Quotation.items.projects[i].dealId` and `TimelineEvent.metadata`. All existing historical quotations remain readable without migration or backfill.

- `npx prisma validate --schema=prisma/schema.prisma`: **PASS** (`exit 0`).
- Production and shared Demo databases were **not** modified, migrated, or seeded.

## 4. Verification Results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | **PASS** (`0 errors`) |
| `npx prisma validate` | **PASS** (`exit 0`) |
| `npx eslint` (all modified/added files) | **PASS** (`0 errors, 0 warnings`) |
| `tests/lifecycle/unified-lifecycle.spec.ts` | **PASS** (`8 passed, 0 failed, 0 skipped`) |
| `tests/quotations/multi-project-quotation.spec.ts` | **PASS** (`8 passed, 0 failed, 0 skipped`) |
| `tests/quotations/quotation-pricing.spec.ts` | **PASS** (`2 passed, 0 failed, 0 skipped`) |
| **Total tests executed** | **18 passed, 0 failed, 0 skipped** (`23.7s`) |

## 5. Remaining Blockers

- **Database-backed E2E & live browser PDF screenshots:** No disposable isolated PostgreSQL database or authenticated Demo session (with matching `FIELD_ENCRYPTION_KEY` and applied `20261224_quotation_project_fields` migration) was available in this environment. Per repository database safety rules, shared Demo and production databases were not modified.
- Once an isolated test database (or authorized Demo environment) is configured, run authenticated Playwright flows to capture rendered browser screenshots and exported A4 PDFs for: single-project without scope, single-project with Additional Scope, multi-project with Common Scope, and multi-page overflow.
