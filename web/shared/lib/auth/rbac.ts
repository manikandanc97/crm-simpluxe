// Re-export everything from modular files
export * from "./rbac/roles";
export * from "./rbac/permissions";
export * from "./rbac/types";
export * from "./rbac/menu-config";
export * from "./rbac/route-guards";

import { CRM_ROLES, type RoleKey } from "./rbac/roles";
import type { RoleAccess } from "./rbac/types";

/**
 * Resolves whether a navigation item is active given the current pathname and URL,
 * with segment awareness, query parameter matching, mutual exclusivity, and longest-prefix priority.
 */
export function isNavRouteActive(
  targetHref: string | undefined,
  currentPathname: string,
  allHrefs: string[] = [],
  exactOnly?: boolean,
  currentUrl?: string
): boolean {
  if (!targetHref || targetHref === "#" || !currentPathname) return false;

  const normalize = (p: string) => {
    const withoutTrailing = p.length > 1 && p.endsWith("/") ? p.slice(0, -1) : p;
    return withoutTrailing;
  };

  const activeUrl = normalize(currentUrl || currentPathname);
  const target = normalize(targetHref);
  const current = normalize(currentPathname);

  // If target has query params (e.g. /settings?section=general or /contacts?type=lead)
  if (target.includes("?")) {
    const [targetPath, targetQuery = ""] = target.split("?");
    const [activePath, activeQuery = ""] = activeUrl.split("?");
    if (normalize(activePath) !== normalize(targetPath)) return false;
    const targetParams = new URLSearchParams(targetQuery);
    const activeParams = new URLSearchParams(activeQuery);
    return Array.from(targetParams.entries()).every(
      ([k, v]) => activeParams.get(k) === v
    );
  }

  // If activeUrl has query params but target does not (e.g. /contacts vs /contacts?type=lead)
  if (activeUrl.includes("?")) {
    const [activePath, activeQuery = ""] = activeUrl.split("?");
    if (normalize(activePath) === target) {
      const activeParams = new URLSearchParams(activeQuery);
      // Check if any other item in allHrefs matches this path + query params
      const hasSpecificQueryMatch = allHrefs.some((h) => {
        if (!h || !h.includes("?")) return false;
        const [otherPath, otherQuery = ""] = normalize(h).split("?");
        if (normalize(otherPath) !== normalize(activePath)) return false;
        const otherParams = new URLSearchParams(otherQuery);
        return Array.from(otherParams.entries()).every(
          ([k, v]) => activeParams.get(k) === v
        );
      });
      if (!hasSpecificQueryMatch) {
        return true;
      }
      return false;
    }
  }

  // 1. Direct exact match
  if (current === target) return true;

  // 2. Overview / root dashboard routes should not match loosely as prefixes
  if (
    exactOnly ||
    target === "/super-admin" ||
    target === "/dashboard" ||
    target === "/"
  ) {
    return false;
  }

  // 3. Segment-aware prefix check (e.g. /super-admin/security/findings matches /super-admin/security)
  const isPrefixMatch = current.startsWith(`${target}/`);
  if (!isPrefixMatch) return false;

  // 4. Mutual exclusivity / longest prefix check:
  // If there is another sibling or menu item href that provides a longer/more specific match
  // for currentPathname, this parent item must yield to the more specific item.
  const hasMoreSpecificMatch = allHrefs.some((otherHref) => {
    if (!otherHref || otherHref === target || otherHref === "#") return false;
    const other = normalize(otherHref);
    const otherMatches = current === other || current.startsWith(`${other}/`);
    return otherMatches && other.length > target.length;
  });

  return !hasMoreSpecificMatch;
}

export const defaultRoleAccess: RoleAccess = {
  roleName: "Employee",
  description: "Limited assigned features only.",
  permissions: [],
  routes: ["/"],
  dashboardWidgets: [],
  analyticsVisibility: "self",
};

/**
 * Role mapping for backward compatibility
 */
const legacyRoleMap: Record<string, RoleKey> = {
  "super_admin": CRM_ROLES.SUPER_ADMIN,
  "superadmin": CRM_ROLES.SUPER_ADMIN,
  "super admin": CRM_ROLES.SUPER_ADMIN,
  "company_owner": CRM_ROLES.ADMIN,
  "company owner": CRM_ROLES.ADMIN,
  "admin": CRM_ROLES.ADMIN,
  "owner": CRM_ROLES.ADMIN,
  "is_org_owner": CRM_ROLES.ADMIN,
  "sales_manager": CRM_ROLES.MANAGER,
  "sales_executive": CRM_ROLES.SALES,
  "sales executive": CRM_ROLES.SALES,
  "digital_marketer": CRM_ROLES.MANAGER,
  "digital marketer": CRM_ROLES.MANAGER,
  "support_executive": CRM_ROLES.SUPPORT,
  "hr_manager": CRM_ROLES.MANAGER,
  "developer": CRM_ROLES.EMPLOYEE,
  "ui_ux_designer": CRM_ROLES.EMPLOYEE,
  "ui/ux designer": CRM_ROLES.EMPLOYEE,
  "accountant": CRM_ROLES.EMPLOYEE,
  "viewer": CRM_ROLES.EMPLOYEE,
  "staff": CRM_ROLES.EMPLOYEE,
};

export function normalizeRole(role?: string): RoleKey {
  if (!role) return CRM_ROLES.EMPLOYEE;
  
  const upper = role.trim().toUpperCase();
  // Try direct match
  if (Object.values(CRM_ROLES).includes(upper as RoleKey)) {
    return upper as RoleKey;
  }

  const lower = role.trim().toLowerCase();
  // Try legacy map
  if (lower in legacyRoleMap) {
    return legacyRoleMap[lower];
  }

  return CRM_ROLES.EMPLOYEE;
}

export const MODULE_SYNONYMS: Record<string, string[]> = {
  "Dashboard": ["dashboard", "dashboard.view"],
  "Contacts": ["contacts", "contacts.read", "contacts.create", "contacts.update", "contacts.delete"],
  "Leads": ["leads", "leads.view", "leads.read", "leads.create", "leads.update", "leads.delete"],
  "Companies": ["companies", "companies.read", "companies.create", "companies.update", "companies.delete"],
  "Deals": ["deals", "deals.read", "deals.create", "deals.update", "deals.delete"],
  "Projects": ["projects", "projects.read", "projects.create", "projects.update", "projects.delete", "projects.transition", "projects.close", "projects.reopen", "projects.manage_milestones", "projects.view_financials"],
  "Tasks": ["tasks", "tasks.read", "tasks.create", "tasks.update", "tasks.delete"],
  "Calendar": ["calendar"],
  "Quotations": ["quotations", "quotations.read", "quotations.create", "quotations.update", "quotations.delete", "quotations.approve"],
  "Invoices": ["invoices", "invoices.read", "invoices.create", "invoices.update", "invoices.delete", "invoices.send", "invoices.payment", "billing", "invoice"],
  "ClixPro AI": ["clixpro ai", "clixpro_ai", "ai", "ai.view", "ai.access", "ai.chat", "ai_assistant", "ai assistant", "clixproai"],
  "Reports & Analytics": ["reports & analytics", "reports", "report", "analytics", "reports.read", "reports:read", "reports:view", "reports.view"],
  "Employees": ["employees", "employee", "employees.read", "employees.manage", "employees:view", "employees:manage"],
  "Role Management": ["role management", "roles", "role", "role_management", "roles:manage", "roles:view", "rolemanagement", "role_management.read", "role_management.manage", "roles.read", "roles.manage"],
  "Settings": ["settings", "settings.read", "settings.manage", "settings:view", "settings:manage"],
  "Support Tickets": ["support tickets", "support", "ticket", "tickets", "support_tickets", "support_tickets.read", "support_tickets.manage"],
  "Team Performance": ["team performance", "teamperformance", "performance", "reports", "employees"],
  "Attendance": ["attendance", "attendance.read"],
  "Performance": ["performance", "performance.read"],
  "Help Center": ["help center", "help"],
};

export function normalizeToModuleTitle(perm: string): string | null {
  if (!perm) return null;
  const p = perm.trim().toLowerCase();
  for (const [title, synonyms] of Object.entries(MODULE_SYNONYMS)) {
    if (title.toLowerCase() === p || synonyms.some(s => s.toLowerCase() === p)) {
      return title;
    }
  }
  return null;
}

export function hasModuleAccess(itemTitle: string, permissions?: string[], role?: string): boolean {
  const roleKey = normalizeRole(role);
  if (roleKey === CRM_ROLES.SUPER_ADMIN || roleKey === CRM_ROLES.ADMIN) return true;
  if (itemTitle === "Dashboard" || itemTitle === "ClixPro AI" || itemTitle === "Help Center") return true;
  if (!permissions || permissions.length === 0) return false;
  
  const titleLower = itemTitle.toLowerCase();
  const synonyms = MODULE_SYNONYMS[itemTitle]?.map(s => s.toLowerCase()) || [titleLower];
  
  return permissions.some(p => {
    const pLower = p.trim().toLowerCase();
    if (pLower === titleLower || synonyms.includes(pLower)) return true;
    const normalized = normalizeToModuleTitle(p);
    return normalized === itemTitle;
  });
}

