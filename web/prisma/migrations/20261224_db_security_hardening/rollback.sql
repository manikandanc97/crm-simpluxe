-- Rollback script for 20261224_db_security_hardening (review before executing).
-- Note: Reverting search_path or anon revokes reduces security posture and should
-- only be executed if a specific compatibility regression is confirmed.

BEGIN;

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
      EXECUTE format('ALTER FUNCTION %s RESET search_path', fn_name);
    END IF;
  END LOOP;
END $$;

-- Re-granting anon EXECUTE on helper functions is intentionally NOT included.
-- Re-granting anon/authenticated table privileges is intentionally NOT included.

COMMIT;
