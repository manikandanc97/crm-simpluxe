import type { User as SupabaseAuthUser } from "@supabase/supabase-js";

export interface AuthContext {
  isDemo: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    status: string;
    mustResetPassword: boolean;
    isSuperAdmin: boolean;
  };
  tenantId: string;
  tenantUser: {
    id: string;
    tenantId: string;
    userId: string;
    roleId: string;
    departmentId: string | null;
    designation: string | null;
    dataScope: string | null;
    isOrgOwner: boolean;
    status: string;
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
  };
  role: {
    id: string;
    name: string;
    permissions: Array<{
      module: string;
      action: string | null;
      scope: string;
      hasAccess: boolean;
    }>;
  };
}

export type PrismaUserWithMemberships = {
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
    joinedAt: Date | string;
    releasedAt: Date | string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
    role: {
      id: string;
      tenantId: string;
      name: string;
      description: string | null;
      color: string | null;
      priority: number;
      isSystem: boolean;
      isActive: boolean;
      createdAt: Date | string;
      updatedAt: Date | string;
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
  }>;
} | null;

export interface AuthCacheEntry {
  userId: string;
  supabaseUser: SupabaseAuthUser;
  dbUser: PrismaUserWithMemberships;
  expiresAt: number;
}
