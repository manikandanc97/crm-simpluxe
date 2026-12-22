import { CRM_ROLES, type RoleKey } from "./roles";

export const roleRouteConfig: Record<RoleKey, string[]> = {
  [CRM_ROLES.SUPER_ADMIN]: [
    "*",
    "/",
    "/contacts",
    "/leads",
    "/companies",
    "/deals",
    "/projects",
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
    "/",
    "/contacts",
    "/leads",
    "/companies",
    "/deals",
    "/projects",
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
    "/",
    "/contacts",
    "/leads",
    "/companies",
    "/deals",
    "/projects",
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
    "/",
    "/contacts",
    "/leads",
    "/my-leads",
    "/companies",
    "/deals",
    "/projects",
    "/tasks",
    "/calendar",
    "/quotations",
    "/invoices",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.SUPPORT]: [
    "/",
    "/contacts",
    "/companies",
    "/tasks",
    "/calendar",
    "/notifications",
    "/settings",
  ],
  [CRM_ROLES.EMPLOYEE]: [
    "/",
    "/projects",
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
