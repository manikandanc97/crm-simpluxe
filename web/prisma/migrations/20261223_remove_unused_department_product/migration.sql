-- Remove unused legacy Department and Product tables (no frontend/API usage)
-- Also remove TenantUser.departmentId column and clean up auto-seeded demo notifications.

BEGIN;

ALTER TABLE "public"."TenantUser" DROP CONSTRAINT IF EXISTS "TenantUser_departmentId_fkey";
DROP INDEX IF EXISTS "public"."TenantUser_departmentId_idx";
ALTER TABLE "public"."TenantUser" DROP COLUMN IF EXISTS "departmentId";

DROP TABLE IF EXISTS "public"."Department";
DROP TABLE IF EXISTS "public"."Product";

DELETE FROM "public"."Notification"
WHERE "title" IN (
  'AI Daily Intelligence Briefing',
  'New High-Value Lead Assigned',
  'Deal Advanced to Proposal Stage',
  'Invoice Payment Received',
  'Task Reminder: Contract Review',
  'Security Session Verified'
);

COMMIT;
