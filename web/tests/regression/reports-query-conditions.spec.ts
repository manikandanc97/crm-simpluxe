import { Prisma } from "@prisma/client";
import { expect, test } from "@playwright/test";
import { joinConditions } from "@/lib/server/insights/reports";

test("reports accept empty optional filters and preserve populated SQL conditions", () => {
  expect(joinConditions([]).sql).toBe(Prisma.empty.sql);
  const condition = Prisma.sql`AND "createdAt" >= ${new Date("2026-01-01")}`;
  const joined = joinConditions([condition]);
  expect(joined.sql).toBe(condition.sql);
  expect(joined.values).toEqual(condition.values);
});
