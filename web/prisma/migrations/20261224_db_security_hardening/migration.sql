-- Database Security Hardening Migration (Prepared — requires explicit approval before deploy)
-- Additive, idempotent, and non-destructive:
--   1. Pins explicit search_path = public, pg_temp on all custom SQL/PLpgSQL functions
--      to eliminate Supabase Security Advisor "Function Search Path Mutable" findings.
--   2. Revokes EXECUTE on RLS helper functions from anon (never grants PUBLIC access).
--   3. Ensures defense-in-depth RLS enablement and explicit anon/authenticated revokes
--      on sensitive/internal public application tables.
--   4. Does NOT enable FORCE ROW LEVEL SECURITY blindly (verify runtime DB role first).
--   5. Does NOT drop data, tables, columns, or existing policies.

BEGIN;

-- 1. Pin search_path on all custom functions (guarded by pg_proc existence check).
DO $$
DECLARE
  fn_name TEXT;
BEGIN
  FOREACH fn_name IN ARRAY ARRAY[
    'public.current_app_tenant()',
    'public.is_app_super_admin()',
    'public.enforce_project_payment_allocation()',
    'public.guard_project_payment_allocation_delete()',
    'public.phase4b2_guard_allocation_write()',
    'public.phase4b2_guard_allocation_delete()',
    'public.phase4b2_guard_parent_financial_change()'
  ] LOOP
    IF to_regprocedure(fn_name) IS NOT NULL THEN
      EXECUTE format('ALTER FUNCTION %s SET search_path = public, pg_temp', fn_name);
    END IF;
  END LOOP;
END $$;

-- 2. Tighten EXECUTE grants on tenant/admin RLS helper functions (anon must never call them).
DO $$
BEGIN
  IF to_regprocedure('public.current_app_tenant()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION "public"."current_app_tenant"() FROM anon;
  END IF;
  IF to_regprocedure('public.is_app_super_admin()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION "public"."is_app_super_admin"() FROM anon;
  END IF;
END $$;

-- 3. Defense-in-depth RLS enablement & explicit revokes from PostgREST Data API roles.
-- Prisma connects as the server database role; anon/authenticated must have zero table grants.
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'Tenant',
    'User',
    'TenantUser',
    'Role',
    'RolePermission',
    'Department',
    'Product',
    'Customer',
    'Company',
    'Lead',
    'Deal',
    'Task',
    'Meeting',
    'Note',
    'TimelineEvent',
    'Attachment',
    'Notification',
    'RevenueTarget',
    'Quotation',
    'Invoice',
    'InvoiceItem',
    'InvoiceCounter',
    'TenantInvoiceSettings',
    'Payment',
    'Project',
    'ProjectMilestone',
    'ProjectPaymentSchedule',
    'ProjectPaymentAllocation',
    'MfaRecoveryCode',
    'UserSession',
    'DemoAccountConfig',
    'DemoManagementAuditLog',
    '_prisma_migrations'
  ] LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', tbl);
    END IF;
  END LOOP;
END $$;

COMMIT;
