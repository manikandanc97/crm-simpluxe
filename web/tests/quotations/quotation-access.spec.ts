import { expect, test } from "@playwright/test";
import type { AuthContext } from "../../lib/server/auth-context";
import { quotationDealScope, quotationScope } from "../../lib/server/crm/quotations";

function context(role: string, permissions: AuthContext["role"]["permissions"] = []) {
  return {
    tenantId: "workspace-a",
    user: { id: "user-a", isSuperAdmin: false },
    tenantUser: { isOrgOwner: false },
    role: { name: role, permissions },
  } as AuthContext;
}

test("limits assigned quotation and deal access to the authenticated workspace and assignee", () => {
  const sales = context("SALES");
  expect(quotationScope(sales, "read")).toEqual({
    tenantId: "workspace-a", deletedAt: null, assignedToId: "user-a",
  });
  expect(quotationScope(sales, "update")).toEqual(quotationScope(sales, "read"));
  expect(quotationDealScope(sales)).toEqual({ tenantId: "workspace-a", deletedAt: null, ownerId: "user-a" });
  expect(() => quotationScope(sales, "delete")).toThrow();
  expect(() => quotationScope(sales, "approve")).toThrow();
});

test("honors custom grants and explicit denials", () => {
  const custom = context("CUSTOM", [
    { module: "quotations.read", action: null, scope: "ORGANIZATION", hasAccess: true },
    { module: "quotations.update", action: null, scope: "ORGANIZATION", hasAccess: false },
  ]);
  expect(quotationScope(custom, "read")).toEqual({ tenantId: "workspace-a", deletedAt: null });
  expect(() => quotationScope(custom, "update")).toThrow();
});
