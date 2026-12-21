-- Phase 5: Owner-Only Demo Account Management (Additive & Non-Destructive)
-- Does NOT modify or delete any existing tables, columns, or data.

CREATE TABLE IF NOT EXISTS "DemoAccountConfig" (
  "id"                    TEXT NOT NULL,
  "key"                   TEXT NOT NULL DEFAULT 'default',
  "userId"                TEXT NOT NULL,
  "tenantId"              TEXT NOT NULL,
  "username"              TEXT NOT NULL,
  "isEnabled"             BOOLEAN NOT NULL DEFAULT true,
  "sessionInvalidatedAt"  TIMESTAMP(3),
  "lastPasswordChangedAt" TIMESTAMP(3),
  "lastResetAt"           TIMESTAMP(3),
  "resetInProgress"       BOOLEAN NOT NULL DEFAULT false,
  "updatedByUserId"       TEXT,
  "createdAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"             TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DemoAccountConfig_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "DemoAccountConfig_key_key" ON "DemoAccountConfig"("key");
CREATE UNIQUE INDEX IF NOT EXISTS "DemoAccountConfig_userId_key" ON "DemoAccountConfig"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "DemoAccountConfig_username_key" ON "DemoAccountConfig"("username");
CREATE INDEX IF NOT EXISTS "DemoAccountConfig_tenantId_idx" ON "DemoAccountConfig"("tenantId");

CREATE TABLE IF NOT EXISTS "DemoManagementAuditLog" (
  "id"             TEXT NOT NULL,
  "actorUserId"    TEXT NOT NULL,
  "actorEmail"     TEXT NOT NULL,
  "targetUserId"   TEXT,
  "targetTenantId" TEXT,
  "action"         TEXT NOT NULL,
  "metadata"       JSONB,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "DemoManagementAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "DemoManagementAuditLog_action_createdAt_idx" ON "DemoManagementAuditLog"("action", "createdAt");
CREATE INDEX IF NOT EXISTS "DemoManagementAuditLog_actorUserId_createdAt_idx" ON "DemoManagementAuditLog"("actorUserId", "createdAt");

-- Defense in depth: enable RLS so anon/authenticated Data API roles cannot read or mutate these tables.
ALTER TABLE "DemoAccountConfig" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DemoManagementAuditLog" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "DemoAccountConfig" FROM anon, authenticated;
REVOKE ALL ON TABLE "DemoManagementAuditLog" FROM anon, authenticated;
