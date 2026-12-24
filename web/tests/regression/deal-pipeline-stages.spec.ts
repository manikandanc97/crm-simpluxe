import fs from "node:fs";
import { searchPage } from "@/lib/server/crm/search-page";
import { Prisma } from "@prisma/client";
import { assertDealRelationsBelongToTenant, parseDealAmount } from "@/lib/server/crm/deals";
import { expect, test } from "@playwright/test";
import { DealStage } from "../../shared/types/pipeline";
import { PIPELINE_STAGE_LABELS } from "../../shared/utils/formatters";
import { DEFAULT_STAGES } from "../../features/deals/constants/deal-settings.constants";
import { calculateWeightedPipeline } from "../../lib/server/insights/metrics";

test.describe("Deals Pipeline Simplification (4-stage contract)", () => {
  test("defines exactly four deal stages: Proposal, Negotiation, Won, Lost", () => {
    expect(Object.values(DealStage)).toEqual([
      "PROPOSAL",
      "NEGOTIATION",
      "WON",
      "LOST",
    ]);

    expect(PIPELINE_STAGE_LABELS).toEqual({
      PROPOSAL: "Proposal",
      NEGOTIATION: "Negotiation",
      WON: "Won",
      LOST: "Lost",
    });

    expect(DEFAULT_STAGES.map((s) => s.id)).toEqual([
      "proposal",
      "negotiation",
      "won",
      "lost",
    ]);
  });

  test("retains probability weighting for forecasting across open stages", () => {
    const result = calculateWeightedPipeline([
      { stage: DealStage.PROPOSAL, value: 100000, probability: 50 },
      { stage: DealStage.NEGOTIATION, value: 200000, probability: 75 },
      { stage: DealStage.WON, value: 300000, probability: 100 },
      { stage: DealStage.LOST, value: 50000, probability: 0 },
    ]);

    expect(result).toEqual({
      pipelineValue: 300000,
      weightedForecast: 200000,
      openCount: 2,
    });
  });
});

test("deal amounts reject negatives and values above the stored monetary range", () => {
  expect(parseDealAmount("9999999999.99", "Deal value").toFixed(2)).toBe("9999999999.99");
  for (const value of ["-0.01", "10000000000", "NaN", Infinity]) {
    expect(() => parseDealAmount(value, "Deal value")).toThrow("non-negative amount");
  }
});

test("deal relationships require active records from the current workspace", async () => {
  const queries: unknown[] = [];
  const findFirst = async (query: unknown) => { queries.push(query); return null; };
  const tx = { company: { findFirst }, customer: { findFirst }, lead: { findFirst } } as unknown as Prisma.TransactionClient;
  await expect(assertDealRelationsBelongToTenant(tx, "tenant", { customerId: "customer" }))
    .rejects.toThrow("active customer in this workspace");
  expect(queries).toEqual([{ where: { id: "customer", tenantId: "tenant", deletedAt: null }, select: { id: true } }]);
  await expect(assertDealRelationsBelongToTenant(tx, "tenant", { customerId: null })).resolves.toBeUndefined();
});

test("encrypted-field search counts matches across batches before applying the page window", async () => {
  const records = Array.from({ length: 502 }, (_, index) => ({
    id: String(index), match: index === 250 || index === 501,
  }));
  const fetchBatch = async (take: number, after?: string) => {
    const start = after === undefined ? 0 : Number(after) + 1;
    return records.slice(start, start + take);
  };
  await expect(searchPage(fetchBatch, (row) => row.match, 1, 1)).resolves.toEqual({
    rows: [{ id: "501", match: true }], total: 2,
  });
  await expect(searchPage(async () => [], () => true, 0, 20)).resolves.toEqual({
    rows: [], total: 0,
  });
});

test("lead conversion locks the active lead before checking or creating its customer", () => {
  const route = fs.readFileSync("app/api/crm/leads/[id]/route.ts", "utf8");
  const update = route.slice(route.indexOf("const updatedLead = await prisma.$transaction"));
  expect(update.indexOf("FOR UPDATE")).toBeGreaterThan(-1);
  expect(update.indexOf("FOR UPDATE")).toBeLessThan(update.indexOf("let customerId = existingLead.customerId"));
  expect(update.indexOf("let customerId = existingLead.customerId")).toBeLessThan(update.indexOf("await tx.customer.create"));
});

test("contact conversion carries the customer and company into the won deal and project", () => {
  const create = fs.readFileSync("app/api/crm/leads/route.ts", "utf8");
  const update = fs.readFileSync("app/api/crm/leads/[id]/route.ts", "utf8");
  expect(create).toContain('const customer = isWon');
  expect(create).toContain('customerId: deal.customerId');
  expect(create).toContain('sourcePath: "LEAD_CREATE_WON"');
  expect(update).toContain("companyId: finalCompanyId === undefined ? existingLead.companyId : finalCompanyId");
  expect(update).toContain("const dealCustomerId = syncedDeal.customerId ?? customerId");
  expect(update).toContain("customerId: dealCustomerId");
});
