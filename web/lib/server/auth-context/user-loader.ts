import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { getConfiguredOwnerEmail, isAuthorizedOwnerUser } from "../auth/owner";
import prisma from "../prisma";
import type { PrismaUserWithMemberships } from "./types";

interface RawAuthUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  status: string;
  securityStatus: string;
  mustResetPassword: boolean;
  isSuperAdmin: boolean;
  notificationPrefs: unknown;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  memberships: Array<{
    id: string;
    tenantId: string;
    userId: string;
    roleId: string;
    departmentId: string | null;
    reportingManagerId: string | null;
    branchId: string | null;
    designation: string | null;
    dataScope: string | null;
    isOrgOwner: boolean;
    status: string;
    joinedAt: string;
    releasedAt: string | null;
    createdAt: string;
    updatedAt: string;
    role: {
      id: string;
      tenantId: string;
      name: string;
      description: string | null;
      color: string | null;
      priority: number;
      isSystem: boolean;
      isActive: boolean;
      createdAt: string;
      updatedAt: string;
      permissions: Array<{
        roleId: string;
        module: string;
        action: string | null;
        scope: string;
        hasAccess: boolean;
      }>;
    };
    tenant: {
      id: string;
      name: string;
      slug: string;
      plan: string;
      status: string;
      logo: string | null;
      brandPrimaryColor: string | null;
      currency: string;
      timezone: string;
      taxId: string | null;
      address: string | null;
    };
  }> | null;
}

/**
 * Loads the User + active TenantUser memberships + Role + RolePermissions + Tenant
 * in a single PostgreSQL round-trip (eliminating Prisma's 3-4 sequential include queries).
 */
async function loadUserWithMembershipsSingleQuery(where: {
  id?: string;
  ownerEmail?: string;
}): Promise<PrismaUserWithMemberships> {
  const rows = where.id
    ? await prisma.$queryRaw<RawAuthUserRow[]>`
        SELECT
          u."id", u."name", u."email", u."phone", u."avatar", u."status",
          u."securityStatus", u."mustResetPassword", u."isSuperAdmin",
          u."notificationPrefs", u."deletedAt", u."createdAt", u."updatedAt",
          COALESCE(
            (
              SELECT json_agg(m_row ORDER BY m_row."createdAt" ASC)
              FROM (
                SELECT
                  tu."id", tu."tenantId", tu."userId", tu."roleId",
                  tu."reportingManagerId", tu."branchId",
                  tu."designation", tu."dataScope", tu."isOrgOwner",
                  tu."status", tu."joinedAt", tu."releasedAt",
                  tu."createdAt", tu."updatedAt",
                  json_build_object(
                    'id', r."id", 'tenantId', r."tenantId", 'name', r."name",
                    'description', r."description", 'color', r."color",
                    'priority', r."priority", 'isSystem', r."isSystem",
                    'isActive', r."isActive", 'createdAt', r."createdAt",
                    'updatedAt', r."updatedAt",
                    'permissions', COALESCE(
                      (SELECT json_agg(json_build_object(
                        'roleId', rp."roleId", 'module', rp."module",
                        'action', rp."action", 'scope', rp."scope", 'hasAccess', rp."hasAccess"
                      )) FROM "RolePermission" rp WHERE rp."roleId" = r."id"),
                      '[]'::json
                    )
                  ) AS role,
                  json_build_object(
                    'id', t."id", 'name', t."name", 'slug', t."slug",
                    'plan', t."plan", 'status', t."status", 'logo', t."logo",
                    'brandPrimaryColor', t."brandPrimaryColor",
                    'currency', t."currency", 'timezone', t."timezone",
                    'taxId', t."taxId", 'address', t."address"
                  ) AS tenant
                FROM "TenantUser" tu
                JOIN "Role" r ON r."id" = tu."roleId"
                JOIN "Tenant" t ON t."id" = tu."tenantId"
                WHERE tu."userId" = u."id" AND tu."status" = 'ACTIVE'
              ) m_row
            ),
            '[]'::json
          ) AS memberships
        FROM "User" u
        WHERE u."id" = ${where.id}
        LIMIT 1
      `
    : where.ownerEmail
      ? await prisma.$queryRaw<RawAuthUserRow[]>`
          SELECT
            u."id", u."name", u."email", u."phone", u."avatar", u."status",
            u."securityStatus", u."mustResetPassword", u."isSuperAdmin",
            u."notificationPrefs", u."deletedAt", u."createdAt", u."updatedAt",
            COALESCE(
              (
                SELECT json_agg(m_row ORDER BY m_row."createdAt" ASC)
                FROM (
                  SELECT
                    tu."id", tu."tenantId", tu."userId", tu."roleId",
                    tu."reportingManagerId", tu."branchId",
                    tu."designation", tu."dataScope", tu."isOrgOwner",
                    tu."status", tu."joinedAt", tu."releasedAt",
                    tu."createdAt", tu."updatedAt",
                    json_build_object(
                      'id', r."id", 'tenantId', r."tenantId", 'name', r."name",
                      'description', r."description", 'color', r."color",
                      'priority', r."priority", 'isSystem', r."isSystem",
                      'isActive', r."isActive", 'createdAt', r."createdAt",
                      'updatedAt', r."updatedAt",
                      'permissions', COALESCE(
                        (SELECT json_agg(json_build_object(
                          'roleId', rp."roleId", 'module', rp."module",
                          'action', rp."action", 'scope', rp."scope", 'hasAccess', rp."hasAccess"
                        )) FROM "RolePermission" rp WHERE rp."roleId" = r."id"),
                        '[]'::json
                      )
                    ) AS role,
                    json_build_object(
                      'id', t."id", 'name', t."name", 'slug', t."slug",
                      'plan', t."plan", 'status', t."status", 'logo', t."logo",
                      'brandPrimaryColor', t."brandPrimaryColor",
                      'currency', t."currency", 'timezone', t."timezone",
                      'taxId', t."taxId", 'address', t."address"
                    ) AS tenant
                  FROM "TenantUser" tu
                  JOIN "Role" r ON r."id" = tu."roleId"
                  JOIN "Tenant" t ON t."id" = tu."tenantId"
                  WHERE tu."userId" = u."id" AND tu."status" = 'ACTIVE'
                ) m_row
              ),
              '[]'::json
            ) AS memberships
          FROM "User" u
          WHERE LOWER(u."email") = LOWER(${where.ownerEmail})
          LIMIT 1
        `
      : [];

  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    memberships: Array.isArray(row.memberships) ? row.memberships : [],
  };
}

export async function loadPrismaUserWithMemberships(supabaseUser: SupabaseAuthUser) {
  let dbUser = await loadUserWithMembershipsSingleQuery({ id: supabaseUser.id });

  // Never trust user_metadata for email verification and never rebind arbitrary users.
  // Only allow matching the existing owner record by verified Google email if IDs differ.
  if (!dbUser && isAuthorizedOwnerUser(supabaseUser)) {
    const ownerEmail = getConfiguredOwnerEmail();
    if (ownerEmail) {
      const emailUser = await loadUserWithMembershipsSingleQuery({ ownerEmail });

      if (emailUser) {
        dbUser = emailUser;
      }
    }
  }

  return dbUser;
}
