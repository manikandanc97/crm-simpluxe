import {
  User,
  Bell,
  Building2,
  ShieldAlert,
  SlidersHorizontal,
  UserCog,
  DatabaseBackup,
  type LucideIcon,
} from "lucide-react";
import { CRM_ROLES, normalizeRole, PERMISSIONS } from "@/shared/lib/auth/rbac";

export interface SettingsNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  description: string;
  badge?: string;
  aliases?: string[];
  /**
   * Permission predicate. If true or undefined, accessible.
   */
  isAuthorized?: (ctx: {
    role: string;
    permissions: string[];
    isSuperAdmin?: boolean;
    canManageDemoAccount?: boolean;
  }) => boolean;
}

export interface SettingsCategory {
  id: string;
  title: string;
  items: SettingsNavItem[];
}

export const SETTINGS_NAVIGATION: SettingsCategory[] = [
  {
    id: "account",
    title: "My Account",
    items: [
      {
        id: "profile",
        label: "My Profile",
        icon: User,
        description: "Manage your personal information and account details.",
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: Bell,
        description: "Control which notifications and alerts you receive.",
      },
    ],
  },
  {
    id: "workspace",
    title: "Workspace",
    items: [
      {
        id: "general",
        label: "Business Settings",
        icon: Building2,
        description: "Manage workspace details, company branding, and timezone.",
        aliases: ["workspace"],
        isAuthorized: ({ role, permissions, isSuperAdmin }) => {
          if (isSuperAdmin) return true;
          const r = normalizeRole(role);
          if (r === CRM_ROLES.SUPER_ADMIN || r === CRM_ROLES.ADMIN) return true;
          return permissions.includes(PERMISSIONS.SETTINGS_MANAGE) || permissions.includes("settings.general");
        },
      },
      {
        id: "crm",
        label: "CRM Settings",
        icon: SlidersHorizontal,
        description: "Manage CRM fields, stages, workflows, documents, and business rules.",
        aliases: ["crm-settings"],
        isAuthorized: ({ role, permissions, isSuperAdmin }) => {
          if (isSuperAdmin) return true;
          const r = normalizeRole(role);
          if (r === CRM_ROLES.SUPER_ADMIN || r === CRM_ROLES.ADMIN) return true;
          return permissions.includes(PERMISSIONS.SETTINGS_MANAGE);
        },
      },
      {
        id: "backup",
        label: "Backup & Data",
        icon: DatabaseBackup,
        description: "Download manual backups or configure automatic backups to a local PC folder.",
        aliases: ["backups", "export", "data-backup"],
        isAuthorized: ({ role, isSuperAdmin }) => {
          if (isSuperAdmin) return true;
          const r = normalizeRole(role);
          return r === CRM_ROLES.SUPER_ADMIN || r === CRM_ROLES.ADMIN;
        },
      },
    ],
  },
  {
    id: "security",
    title: "Security & Privacy",
    items: [
      {
        id: "security-privacy",
        label: "Security & Privacy",
        icon: ShieldAlert,
        description: "Manage two-factor authentication (2FA), workspace security policies, and privacy controls.",
        aliases: ["security"],
      },
      {
        id: "demo-management",
        label: "Demo Management",
        icon: UserCog,
        description: "Manage the isolated demo account credentials, access status, sessions, and sample data.",
        aliases: ["demo"],
        isAuthorized: ({ canManageDemoAccount }) => canManageDemoAccount === true,
      },
    ],
  },
];

/**
 * Normalizes any section ID or alias to canonical ID.
 */
export function resolveCanonicalSectionId(rawSectionId: string | null | undefined): string {
  if (!rawSectionId) return "profile";
  const needle = rawSectionId.trim().toLowerCase();

  for (const category of SETTINGS_NAVIGATION) {
    for (const item of category.items) {
      if (item.id.toLowerCase() === needle) return item.id;
      if (item.aliases?.some((a) => a.toLowerCase() === needle)) return item.id;
    }
  }

  // Handle migrated contextual settings redirects
  if (needle === "preferences" || needle === "personalization") return "preferences_redirect";
  if (needle === "invoicing" || needle === "invoice-settings" || needle === "invoices-config" || needle === "gst-settings") return "invoicing_redirect";
  if (needle === "pipelines" || needle === "pipeline" || needle === "stages") return "pipelines_redirect";
  if (needle === "lead-sources" || needle === "leadsources" || needle === "sources") return "lead_sources_redirect";
  if (needle === "sales-preferences" || needle === "sales") return "sales_preferences_redirect";
  if (needle === "revenue-targets" || needle === "targets") return "revenue_targets_redirect";

  return "profile";
}

/**
 * Resolves item metadata for header and breadcrumbs.
 */
export function getSettingsItemMetadata(sectionId: string): {
  item: SettingsNavItem;
  category: SettingsCategory;
} {
  const canonicalId = resolveCanonicalSectionId(sectionId);

  for (const category of SETTINGS_NAVIGATION) {
    for (const item of category.items) {
      if (item.id === canonicalId) {
        return { item, category };
      }
    }
  }

  const defaultCategory = SETTINGS_NAVIGATION[0];
  const defaultItem = defaultCategory.items[0];
  return { item: defaultItem, category: defaultCategory };
}

/**
 * Filters the settings navigation by authenticated user's role and permissions.
 */
export function getAuthorizedSettingsNav(
  role?: string,
  permissions: string[] = [],
  isSuperAdmin = false,
  canManageDemoAccount = false
): SettingsCategory[] {
  const authContext = {
    role: role || CRM_ROLES.EMPLOYEE,
    permissions,
    isSuperAdmin,
    canManageDemoAccount,
  };

  const filteredCategories: SettingsCategory[] = [];

  for (const category of SETTINGS_NAVIGATION) {
    const authorizedItems = category.items.filter((item) => {
      if (!item.isAuthorized) return true;
      return item.isAuthorized(authContext);
    });

    if (authorizedItems.length > 0) {
      filteredCategories.push({
        ...category,
        items: authorizedItems,
      });
    }
  }

  return filteredCategories;
}

/**
 * Checks if a specific section is authorized for the given role/permissions.
 */
export function isSectionAuthorized(
  sectionId: string,
  role?: string,
  permissions: string[] = [],
  isSuperAdmin = false,
  canManageDemoAccount = false
): boolean {
  const canonicalId = resolveCanonicalSectionId(sectionId);
  const authorizedCategories = getAuthorizedSettingsNav(
    role,
    permissions,
    isSuperAdmin,
    canManageDemoAccount
  );

  for (const cat of authorizedCategories) {
    if (cat.items.some((item) => item.id === canonicalId)) {
      return true;
    }
  }
  return false;
}
