import { CRM_ROLES, type RoleKey } from "./roles";

export const roleRouteConfig: Record<RoleKey, string[]> = {
  [CRM_ROLES.SUPER_ADMIN]: [
    "*",
    "/dashboard",
    "/contacts",
    "/leads",
    "/companies",
    "/deals",
    "/tasks",
    "/calendar",
    "/quotations",
    "/invoices",
    "/reports",
    "/analytics",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.ADMIN]: [
    "/dashboard",
    "/contacts",
    "/leads",
    "/companies",
    "/deals",
    "/tasks",
    "/calendar",
    "/quotations",
    "/invoices",
    "/reports",
    "/analytics",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.MANAGER]: [
    "/dashboard",
    "/contacts",
    "/leads",
    "/companies",
    "/deals",
    "/tasks",
    "/calendar",
    "/quotations",
    "/invoices",
    "/reports",
    "/team-performance",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.SALES]: [
    "/dashboard",
    "/contacts",
    "/leads",
    "/my-leads",
    "/companies",
    "/deals",
    "/tasks",
    "/calendar",
    "/quotations",
    "/invoices",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.SUPPORT]: [
    "/dashboard",
    "/contacts",
    "/companies",
    "/tasks",
    "/calendar",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.EMPLOYEE]: [
    "/dashboard",
    "/tasks",
    "/calendar",
    "/notifications",
    "/settings",
  ],
};

export function isRouteAllowed(pathname: string, allowedRoutes: string[]): boolean {
  if (pathname === "/" || pathname === "/unauthorized") {
    return true;
  }

  if (allowedRoutes.includes("*")) {
    return true;
  }

  return allowedRoutes.some((route) => 
    pathname === route || pathname.startsWith(`${route}/`)
  );
}
