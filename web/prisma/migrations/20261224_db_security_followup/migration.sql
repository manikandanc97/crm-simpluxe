-- Follow-up Database Security Hardening (additive, idempotent, non-destructive)
--   1. Revoke inherited PUBLIC EXECUTE on tenant/admin RLS helper functions so
--      anon/authenticated cannot invoke them directly via PostgREST RPC.
--      (The postgres/table-owner role retains full EXECUTE privileges.)
--   2. Prevent future tables created by postgres in public from auto-granting
--      ALL privileges to anon/authenticated.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.current_app_tenant()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION "public"."current_app_tenant"() FROM PUBLIC, anon, authenticated;
  END IF;
  IF to_regprocedure('public.is_app_super_admin()') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION "public"."is_app_super_admin"() FROM PUBLIC, anon, authenticated;
  END IF;
END $$;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, authenticated;

COMMIT;
