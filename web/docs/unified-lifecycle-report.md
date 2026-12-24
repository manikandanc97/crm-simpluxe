# Simpluxe CRM — Unified Business Lifecycle Integration Report

Date: 2026-12-23

## 1. Original Architecture Gaps

The pre-implementation audit confirmed the following disconnects between modules:

1. **Quotation creation was Deal/Lead-locked:** `POST /api/crm/quotations` threw `400 Select a related deal` when no `dealId` or `leadId` was provided, forcing manual pre-creation of Contacts and Deals.
2. **No Quotation → Deal synchronization:** Creating, editing, revising, or changing the status of a Quotation did not update the linked Deal's `value`, `description`, or `stage`.
3. **No issued quotation revision preservation:** Editing a `SENT`, `VIEWED`, or `APPROVED` quotation mutated the row in place without preserving the issued commercial history.
4. **No Quotation → Project handoff on Deal Won:** `ensureProjectForWonDeal()` automatically created a Project when a Deal moved to `WON`, but never queried the linked Quotation, leaving `projectTitle`, `projectDescription`, `items`, and final quotation amount unused.
5. **Payment Timeline & Customer Revenue drift:**
   - Direct invoice payments did not attach `projectId` on the `PAYMENT_RECORDED` `TimelineEvent`.
   - `Customer.revenue` was never synchronized from authoritative `Payment` rows.
   - `GET /api/crm/customers` calculated `revenueValue` by summing all non-LOST Deals (including `PROPOSAL` and `NEGOTIATION`).
6. **Analytics revenue conflated sales bookings with collections:** `lib/server/insights/analytics.ts` computed `revenueOverview` and `getRevenueGrowthData()` from `Deal.value` (`stage = 'WON'`) rather than successful, non-reversed `Payment` rows.
7. **Incomplete TanStack Query cache invalidations:** Quotation, Deal, Pipeline, Invoice, and Project mutations did not consistently invalidate all affected downstream queries.

## 2. Implemented Business Workflow

```text
Quotation Creation (with or without existing Deal/Customer)
  → Automatic Customer reuse (by ID or emailHash) or creation
  → Automatic Deal creation in PROPOSAL (or reuse existing Deal)
  → Sync Deal value, description, and customer association
  → Send / View Quotation (Deal stays PROPOSAL unless already NEGOTIATION)
  → Start Negotiation (Deal moves PROPOSAL → NEGOTIATION)
  → Revise issued Quotation (preserves old version, creates new revision, updates active Deal value)
  → Explicitly mark Deal WON (Deal → WON; never auto-WON from quotation save/send/approve)
  → Automatic idempotent Project creation via ensureProjectForWonDeal() using final quotation snapshot
  → Invoice creation & Payment recording (advance / partial / milestone / final / allocation / reversal)
  → Automatic recalculation of Project financials, Invoice balances, Customer.revenue, Dashboard, Reports, and Analytics
```

Only the existing four Deal stages are used: `PROPOSAL`, `NEGOTIATION`, `WON`, and `LOST`. No new Deal stages were added, and the Kanban board layout was preserved.

## 3. Files Modified & Added

### Added
- `lib/server/crm/lifecycle-rules.ts` — Pure lifecycle rules (`isDealLockedForQuotationSync`, `resolveDealStageForQuotationAction`, `selectActiveQuotation`, `shouldCreateQuotationRevision`, `formatProjectDescriptionFromQuotation`).
- `lib/server/crm/customer-revenue.ts` — Atomic `syncCustomerRevenue(tx, tenantId, customerId)` helper deriving collected revenue from deduplicated `SUCCESS`, non-reversed `Payment` rows linked via `Invoice` or `Project`.
- `tests/lifecycle/unified-lifecycle.spec.ts` — Unit tests verifying quotation-first schema, stage locks, stage transitions, revision rules, active quotation selection, scope/deliverables snapshot formatting, and ₹45,000/₹20,000/₹25,000 financial settlement and reversal math.
- `docs/unified-lifecycle-report.md` — This implementation report.

### Modified
- `shared/validations/quotation.ts` — Added optional `customerId`, `customerEmail`, `customerCompany` fields to `quotationFields`.
- `shared/types/quotation.ts` — Added optional `dealStage`, `customerEmail`, `customerCompany`.
- `lib/server/crm/quotations.ts` — Added `resolveOrCreateQuotationCustomer()` (exact match by ID or `emailHash`, never silently merges by name), `syncDealFromQuotation()` (locks terminal deals, blocks stale revisions from overwriting Deal value), and included `deal.stage` in `quotationInclude` / `serializeQuotation`.
- `app/api/crm/quotations/route.ts` — Removed hard Deal/Lead prerequisite; atomically creates Customer (when needed) and Deal in `PROPOSAL` (when no Deal selected), logs `DEAL_AUTO_CREATED` & `QUOTATION_CREATED` timeline events, and syncs existing Deal when attached.
- `app/api/crm/quotations/[id]/route.ts` — Rejects commercial edits on quotations linked to `WON`/`LOST` deals (`409`); preserves issued (`SENT`/`VIEWED`/`APPROVED`) quotation history by creating a new revision with next `quoteNumber` and logging `QUOTATION_REVISED`; edits `DRAFT` quotations in place and syncs Deal value when active.
- `app/api/crm/quotations/[id]/status/route.ts` — Added `action: "START_NEGOTIATION"` support inside a transaction; syncs `PROPOSAL → NEGOTIATION` without ever regressing stage or auto-marking `WON`; logs `QUOTATION_NEGOTIATION_STARTED` / `QUOTATION_STATUS_CHANGED`.
- `lib/server/crm/deals.ts` — Accepts optional `quotationId` on `UpdateDealPayload`; blocks unsafe transitions away from `WON` when linked Project has invoices or successful payments (`409`); passes `quotationId` and `preferQuotationAmount` to `ensureProjectForWonDeal()`.
- `lib/server/crm/projects.ts` — Extended `ensureProjectForWonDeal()` to pick the final accepted/active quotation, copy `projectTitle` → `Project.name`, format `projectDescription` + `items` → `Project.description`, store immutable snapshot in `PROJECT_AUTO_CREATED` timeline event metadata, and return `finalQuotation` snapshot on `getProjectByIdForTenant()`.
- `app/api/crm/payments/invoice/[invoiceId]/route.ts` — Added duplicate `referenceNumber` guard (`409`), set `projectId` on created payment and `TimelineEvent`, and called `syncCustomerRevenue()`.
- `app/api/crm/projects/[id]/payments/route.ts` — Added duplicate `referenceNumber` guard (`409`), selected `customerId` under row lock, attached `customerId` to `TimelineEvent`, and called `syncCustomerRevenue()`.
- `app/api/crm/payments/[paymentId]/route.ts` — Calls `syncCustomerRevenue()` for all affected invoice/project customers on reversal.
- `app/api/crm/customers/route.ts` — Stopped summing open deals as `revenueValue`; returns authoritative `collectedRevenue` (`revenueValue`) separately from `wonDealValue`.
- `lib/server/insights/analytics.ts` — Updated `revenueOverview` and `getRevenueGrowthData()` to aggregate successful, non-reversed `Payment` rows for collected revenue while keeping `wonDeals`, `lostDeals`, `winRate`, and `averageDealSize` sourced from Deals.
- `shared/lib/api/quotations.api.ts` — Extended `updateQuotationStatus` with optional `action: "START_NEGOTIATION"` and `QuotationInput` with `createRevision` / `startNegotiation`.
- `shared/hooks/crm/use-quotations.ts` — Added `invalidateQuotationLifecycle()` invalidating `quotations`, `quotation-deals`, `deals`, `pipeline`, `customers`, `dashboardData`, `reports`, and `analytics`.
- `shared/hooks/crm/use-deals.ts` — Invalidates `projects`, `quotations`, `customers`, `dashboardData`, `reports`, and `analytics` on deal update.
- `shared/hooks/crm/use-pipeline.ts` — Invalidates `projects` and `quotations` on pipeline updates.
- `shared/hooks/use-invoices.ts` — Invalidates `customers`, `dashboardData`, `reports`, and `analytics` on payment record/reversal.
- `shared/hooks/use-projects.ts` — Invalidates `customers` and `analytics` in `invalidateFinancialViews()`.
- `features/quotations/components/QuoteForm.tsx` — Removed client-side `dealId` blocker; added optional `customerEmail` and `customerCompany` fields and inline note when creating a quotation without an existing Deal.

## 4. Database Schema Changes

**Zero breaking or unapplied schema changes.** All new behavior reuses the existing Prisma schema (`Quotation`, `Customer`, `Deal`, `Project`, `Invoice`, `Payment`, `ProjectPaymentAllocation`, `TimelineEvent.metadata`) with full backward compatibility and zero risk of `column does not exist` failures against existing databases.

- `npx prisma validate --schema=prisma/schema.prisma` passed (`PRISMA_EXIT=0`).
- No shared Demo or production database was modified, migrated, or seeded.

## 5. Financial Sources of Truth

| Metric | Authoritative Source |
|---|---|
| Quotation value | `Quotation.amount` (paise-precision calculation via `shared/validations/quotation.ts`) |
| Deal value | `Deal.value` (synced from active quotation while `PROPOSAL`/`NEGOTIATION`; locked on `WON`/`LOST`) |
| Won deal bookings | `SUM(Deal.value)` where `stage = 'WON'` |
| Project contract value | `Project.contractValue` (snapshot from final accepted quotation or won deal override) |
| Invoiced amount | `SUM(Invoice.totalAmount)` excluding `DRAFT`, `CANCELLED`, `VOID`, `REFUNDED` |
| Collected revenue | `SUM(Payment.amount)` where `status = 'SUCCESS'` and `reversedAt IS NULL` |
| Customer revenue | `Customer.revenue` synchronized atomically via `syncCustomerRevenue()` from deduplicated `Payment` rows |
| Project outstanding | Derived dynamically via `computeProjectFinancials()` |
| Invoice outstanding | `Invoice.balanceAmount` recalculated on direct payment, allocation, and reversal |

## 6. Verification Results

- **TypeScript (`npx tsc --noEmit`):** PASS (`exit 0`, 0 errors).
- **ESLint (all modified/added files):** PASS (`exit 0`, 0 errors, 0 warnings).
- **Prisma Validate (`npx prisma validate`):** PASS (`exit 0`).
- **Playwright Isolated Lifecycle Tests (`tests/lifecycle/unified-lifecycle.spec.ts`):** PASS (`8 passed, 0 failed, 0 skipped`, 30.8s).
- **Database-backed E2E / live Demo mutations:** Not executed because no disposable isolated PostgreSQL database was authorized/configured in this session. Refer to `docs/database-isolation-audit.md` for the pending `20261224_quotation_project_fields` migration and `FIELD_ENCRYPTION_KEY` alignment required before live Demo mutation testing.
