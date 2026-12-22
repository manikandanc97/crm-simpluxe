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
