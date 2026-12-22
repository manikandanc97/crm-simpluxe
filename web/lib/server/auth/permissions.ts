import type { AuthContext } from "@/lib/server/auth-context";
import { ApiError } from "@/lib/server/http";

export const PROJECT_MODULE = "projects";
export const INVOICE_MODULE = "invoices";
export const PAYMENT_MODULE = "payments";

export const PROJECT_ACTIONS = {
  READ: "read",
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  TRANSITION: "transition",
  CLOSE: "close",
  REOPEN: "reopen",
  MANAGE_MILESTONES: "manage_milestones",
  VIEW_FINANCIALS: "view_financials",
} as const;

export const INVOICE_ACTIONS = {
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
} as const;

export const PAYMENT_ACTIONS = {
  CREATE: "create",
  DELETE: "delete",
} as const;

export type ProjectAction = (typeof PROJECT_ACTIONS)[keyof typeof PROJECT_ACTIONS];
export type InvoiceAction = (typeof INVOICE_ACTIONS)[keyof typeof INVOICE_ACTIONS];
export type PaymentAction = (typeof PAYMENT_ACTIONS)[keyof typeof PAYMENT_ACTIONS];

const ROLE_DEFAULT_ACTIONS: Record<string, Record<string, ReadonlySet<string>>> = {
  ADMIN: {
    [PROJECT_MODULE]: new Set(Object.values(PROJECT_ACTIONS)),
    [INVOICE_MODULE]: new Set(Object.values(INVOICE_ACTIONS)),
    [PAYMENT_MODULE]: new Set(Object.values(PAYMENT_ACTIONS)),
  },
  OWNER: {
    [PROJECT_MODULE]: new Set(Object.values(PROJECT_ACTIONS)),
    [INVOICE_MODULE]: new Set(Object.values(INVOICE_ACTIONS)),
    [PAYMENT_MODULE]: new Set(Object.values(PAYMENT_ACTIONS)),
  },
  MANAGER: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.CREATE,
      PROJECT_ACTIONS.UPDATE,
      PROJECT_ACTIONS.TRANSITION,
      PROJECT_ACTIONS.MANAGE_MILESTONES,
      PROJECT_ACTIONS.VIEW_FINANCIALS,
    ]),
    [INVOICE_MODULE]: new Set([INVOICE_ACTIONS.CREATE, INVOICE_ACTIONS.UPDATE]),
    [PAYMENT_MODULE]: new Set([PAYMENT_ACTIONS.CREATE]),
  },
  FINANCE: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.VIEW_FINANCIALS,
    ]),
    [INVOICE_MODULE]: new Set([INVOICE_ACTIONS.CREATE, INVOICE_ACTIONS.UPDATE]),
    [PAYMENT_MODULE]: new Set([PAYMENT_ACTIONS.CREATE]),
  },
  ACCOUNTANT: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.VIEW_FINANCIALS,
    ]),
    [INVOICE_MODULE]: new Set([INVOICE_ACTIONS.CREATE, INVOICE_ACTIONS.UPDATE]),
    [PAYMENT_MODULE]: new Set([PAYMENT_ACTIONS.CREATE]),
  },
  SALES: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.UPDATE,
      PROJECT_ACTIONS.TRANSITION,
      PROJECT_ACTIONS.MANAGE_MILESTONES,
    ]),
  },
  EMPLOYEE: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.UPDATE,
      PROJECT_ACTIONS.TRANSITION,
      PROJECT_ACTIONS.MANAGE_MILESTONES,
    ]),
  },
  MEMBER: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.UPDATE,
      PROJECT_ACTIONS.TRANSITION,
      PROJECT_ACTIONS.MANAGE_MILESTONES,
    ]),
  },
  USER: {
    [PROJECT_MODULE]: new Set([
      PROJECT_ACTIONS.READ,
      PROJECT_ACTIONS.UPDATE,
      PROJECT_ACTIONS.TRANSITION,
      PROJECT_ACTIONS.MANAGE_MILESTONES,
    ]),
  },
};

function matchesAction(grantedAction: string | null, requiredAction: string): boolean {
  if (grantedAction === null || grantedAction === undefined) {
    return true;
  }
  const normalized = grantedAction.trim().toLowerCase();
  if (!normalized || normalized === "*" || normalized === "manage" || normalized === "all") {
    return true;
  }
  const required = requiredAction.trim().toLowerCase();
  const tokens = normalized
    .split(/[\s,|]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  return tokens.includes(required);
}

/**
 * Checks whether the authenticated context has permission for `(module, action)`.
 *
 * Evaluation order:
 * 1. Non-demo Super Admin or Tenant Org Owner -> allowed.
 * 2. Explicit `RolePermission` row for `module` -> authoritative (deny if `hasAccess` is false or action not matched).
 * 3. Role-name defaults only when no explicit `RolePermission` row exists for the module.
 * 4. Default deny for unknown roles.
 */
export function hasPermission(
  ctx: Pick<AuthContext, "user" | "tenantUser" | "role">,
  moduleName: string,
  action: string
): boolean {
  if (ctx.user.isSuperAdmin || ctx.tenantUser.isOrgOwner) {
    return true;
  }

  const targetModule = moduleName.trim().toLowerCase();
  const explicitRow = (ctx.role.permissions || []).find(
    (p) => p.module.trim().toLowerCase() === targetModule
  );

  if (explicitRow) {
    if (!explicitRow.hasAccess) {
      return false;
    }
    return matchesAction(explicitRow.action, action);
  }

  const roleKey = (ctx.role.name || "").trim().toUpperCase();
  const defaults = ROLE_DEFAULT_ACTIONS[roleKey]?.[targetModule];
  if (!defaults) {
    return false;
  }
  return defaults.has(action.trim().toLowerCase());
}

export function assertPermission(
  ctx: Pick<AuthContext, "user" | "tenantUser" | "role">,
  moduleName: string,
  action: string,
  customMessage?: string
): void {
  if (!hasPermission(ctx, moduleName, action)) {
    throw new ApiError(
      403,
      customMessage || `You do not have permission to perform '${moduleName}:${action}'.`,
      "FORBIDDEN"
    );
  }
}

export function getEffectiveModuleScope(
  ctx: Pick<AuthContext, "user" | "tenantUser" | "role">,
  moduleName: string
): string {
  if (ctx.user.isSuperAdmin || ctx.tenantUser.isOrgOwner) {
    return "ORGANIZATION";
  }

  const targetModule = moduleName.trim().toLowerCase();
  const explicitRow = (ctx.role.permissions || []).find(
    (p) => p.module.trim().toLowerCase() === targetModule
  );

  if (explicitRow?.scope) {
    return explicitRow.scope.toUpperCase();
  }

  if (ctx.tenantUser.dataScope) {
    return ctx.tenantUser.dataScope.toUpperCase();
  }

  const roleKey = (ctx.role.name || "").trim().toUpperCase();
  if (
    roleKey === "ADMIN" ||
    roleKey === "OWNER" ||
    roleKey === "MANAGER" ||
    roleKey === "FINANCE" ||
    roleKey === "ACCOUNTANT"
  ) {
    return "ORGANIZATION";
  }
  return "OWN";
}

export function assertCanAccessProjectRecord(
  ctx: Pick<AuthContext, "user" | "tenantUser" | "role">,
  project: { ownerId: string | null }
): void {
  const scope = getEffectiveModuleScope(ctx, PROJECT_MODULE);
  if (scope === "OWN" && project.ownerId !== ctx.user.id) {
    throw new ApiError(
      403,
      "You do not have access to this project outside your assigned scope.",
      "FORBIDDEN"
    );
  }
}
