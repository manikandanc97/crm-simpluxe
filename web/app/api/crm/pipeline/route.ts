import { DealStage } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  formatCurrency,
  formatDate,
  formatPercentage,
  formatRelativeDate,
  toNumber,
} from "@/lib/server/crm/formatters";
import {
  calculatePeriodChange,
  calculateWinRate,
  startOfUtcDay,
} from "@/lib/server/insights/metrics";
import { decryptField } from "@/lib/server/encryption";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const currency = ctx.tenantUser.tenant.currency || "INR";

    const summaryOnly = request.nextUrl.searchParams.get("summary") === "true";

    if (summaryOnly) {
      const grouped = await prisma.deal.groupBy({
        by: ["stage"],
        where: { tenantId: ctx.tenantId, deletedAt: null },
        _count: { id: true },
        _sum: { value: true },
      });

      const stages = grouped.map((row) => ({
        stage:
          row.stage === DealStage.NEW || row.stage === DealStage.QUALIFIED
            ? DealStage.PROPOSAL
            : row.stage,
        count: row._count.id,
        value: toNumber(row._sum.value),
      }));

      const merged = new Map<DealStage, { count: number; value: number }>();
      for (const s of stages) {
        const prev = merged.get(s.stage) || { count: 0, value: 0 };
        merged.set(s.stage, {
          count: prev.count + s.count,
          value: prev.value + s.value,
        });
      }

      const stageSummary = Array.from(merged.entries()).map(([stage, stats]) => ({
        stage,
        count: stats.count,
        value: stats.value,
      }));
      const totalDeals = stageSummary.reduce((sum, s) => sum + s.count, 0);
      const totalValue = stageSummary.reduce((sum, s) => sum + s.value, 0);

      return NextResponse.json(
        {
          success: true,
          data: {
            totalDeals,
            totalValue,
            stages: stageSummary,
          },
        },
        {
          headers: {
            "Cache-Control": "private, max-age=15, stale-while-revalidate=30",
          },
        }
      );
    }

    const deals = await prisma.deal.findMany({
      where: { tenantId: ctx.tenantId, deletedAt: null },
      orderBy: [{ stage: "asc" }, { updatedAt: "desc" }],
      take: 500,
      select: {
        id: true,
        name: true,
        value: true,
        stage: true,
        probability: true,
        expectedCloseDate: true,
        createdAt: true,
        updatedAt: true,
        leadId: true,
        company: { select: { name: true } },
        customer: { select: { name: true } },
        lead: { select: { name: true, company: true, stage: true } },
      },
    });

    // Normalize legacy encrypted names and stale deal stages purely in memory
    // so GET remains read-only and never triggers write-on-read amplification.
    // Cache decrypted names per deal id so decryptField is called at most once per deal.
    const decryptedDealNames = new Map<string, string>();
    for (const d of deals) {
      if (d.name && d.name.length > 20) {
        const nameToDecrypt = d.name.endsWith(" Deal")
          ? d.name.slice(0, -5)
          : d.name;
        if (!nameToDecrypt.includes(" ")) {
          const decrypted = decryptField(nameToDecrypt);
          if (decrypted && decrypted !== nameToDecrypt) {
            d.name = d.name.endsWith(" Deal")
              ? `${decrypted} Deal`
              : decrypted;
          }
          decryptedDealNames.set(d.id, d.name);
        }
      }

      if (d.stage === DealStage.NEW || d.stage === DealStage.QUALIFIED) {
        if (d.lead?.stage === "WON") d.stage = DealStage.WON;
        else if (d.lead?.stage === "LOST") d.stage = DealStage.LOST;
        else d.stage = DealStage.PROPOSAL;
      }
    }

    const now = new Date();
    const nowTime = now.getTime();
    const todayStart = startOfUtcDay(now);

    const dEndTimes: number[] = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 6; i >= 0; i--) {
      const dStart = new Date(todayStart);
      dStart.setUTCDate(dStart.getUTCDate() - i);
      const dEnd = new Date(dStart);
      dEnd.setUTCDate(dEnd.getUTCDate() + 1);
      dEndTimes[6 - i] = dEnd.getTime();
    }

    const sevenDaysAgo = new Date(todayStart);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 6);
    const sevenDaysAgoTime = sevenDaysAgo.getTime();

    let openDealsCount = 0;
    let wonDealsCount = 0;
    let lostDealsCount = 0;
    let totalValue = 0;
    let weightedPipeline = 0;

    let prevOpenDeals = 0;
    let prevWonDeals = 0;
    let prevLostDeals = 0;

    const activeDealsOnDay = [0, 0, 0, 0, 0, 0, 0];
    const closedDealsUpToDay = [0, 0, 0, 0, 0, 0, 0];
    const wonDealsOnDay = [0, 0, 0, 0, 0, 0, 0];

    const items = deals.map((deal) => {
      const stage = deal.stage;
      const isWon = stage === DealStage.WON;
      const isLost = stage === DealStage.LOST;
      const isOpen = !isWon && !isLost;
      const dealValue = toNumber(deal.value);
      const rawProb =
        deal.probability === null || deal.probability === undefined
          ? 0
          : Number(deal.probability);
      const probability = Number.isFinite(rawProb)
        ? Math.min(100, Math.max(0, rawProb))
        : 0;

      const createdTime = deal.createdAt
        ? new Date(deal.createdAt).getTime()
        : 0;
      const updatedTime = deal.updatedAt
        ? new Date(deal.updatedAt).getTime()
        : createdTime;

      if (isOpen) {
        openDealsCount++;
        totalValue += dealValue;
        weightedPipeline += dealValue * (probability / 100);
      } else if (isWon) {
        wonDealsCount++;
      } else if (isLost) {
        lostDealsCount++;
      }

      if (createdTime < sevenDaysAgoTime) {
        if (isWon && updatedTime < sevenDaysAgoTime) {
          prevWonDeals++;
        } else if (isLost && updatedTime < sevenDaysAgoTime) {
          prevLostDeals++;
        }
        if (isOpen || updatedTime >= sevenDaysAgoTime) {
          prevOpenDeals++;
        }
      }

      for (let j = 0; j < 7; j++) {
        const dEndTime = dEndTimes[j];
        if (createdTime < dEndTime) {
          if (isWon && updatedTime < dEndTime) {
            wonDealsOnDay[j]++;
            closedDealsUpToDay[j]++;
          } else if (isLost && updatedTime < dEndTime) {
            closedDealsUpToDay[j]++;
          }
          if (isOpen || updatedTime >= dEndTime) {
            activeDealsOnDay[j]++;
          }
        }
      }

      const daysSinceUpdate = Math.floor(
        (nowTime - updatedTime) / (1000 * 60 * 60 * 24)
      );
      let temperature = "Warm";
      if (daysSinceUpdate < 3) temperature = "Hot";
      else if (daysSinceUpdate > 7) temperature = "Cold";

      const isStuck = daysSinceUpdate > 10 && isOpen;
      const expectedCloseDate =
        deal.expectedCloseDate ||
        new Date(createdTime + 30 * 24 * 60 * 60 * 1000);

      const decryptedCompany = deal.company?.name
        ? decryptField(deal.company.name)
        : null;
      const decryptedCustomer = deal.customer?.name
        ? decryptField(deal.customer.name)
        : null;
      const displayCompany = decryptedCompany || decryptedCustomer || "";

      const expCloseDateObj =
        expectedCloseDate instanceof Date
          ? expectedCloseDate
          : new Date(expectedCloseDate);

      const nameToDecrypt = deal.name.endsWith(" Deal")
        ? deal.name.slice(0, -5)
        : deal.name;
      let displayName = decryptedDealNames.get(deal.id);
      if (displayName === undefined) {
        const dec = decryptField(nameToDecrypt);
        displayName =
          dec && dec !== nameToDecrypt
            ? deal.name.endsWith(" Deal")
              ? `${dec} Deal`
              : dec
            : deal.name;
        decryptedDealNames.set(deal.id, displayName);
      }

      if (
        displayName &&
        displayName.length > 30 &&
        !nameToDecrypt.includes(" ")
      ) {
        const leadName = deal.lead?.name ? decryptField(deal.lead.name) || "" : "";
        const leadCompany = deal.lead?.company
          ? decryptField(deal.lead.company) || ""
          : "";
        displayName = leadCompany || leadName || displayCompany || "Deal";
        if (deal.name.endsWith(" Deal") && !displayName.endsWith(" Deal")) {
          displayName += " Deal";
        }
      }

      return {
        id: deal.id,
        name: displayName,
        company: displayCompany,
        value: formatCurrency(deal.value, currency),
        valueAmount: dealValue,
        followUp: formatRelativeDate(
          deal.expectedCloseDate
            ? new Date(deal.expectedCloseDate).toISOString()
            : null,
          { fallback: "Not scheduled" }
        ),
        followUpAt: deal.expectedCloseDate,
        stage: deal.stage,
        priority: "Medium",
        probability,
        temperature,
        expectedCloseDate: formatDate(expCloseDateObj.toISOString()),
        activityCount: deal.expectedCloseDate ? 3 : 2,
        isStuck,
        aiSummary: `Deal with ${displayCompany || "Customer"} is progressing well. ${temperature === "Hot" ? "High engagement detected." : "Follow-up recommended."}`,
        createdAt:
          deal.createdAt instanceof Date
            ? deal.createdAt.toISOString()
            : new Date(deal.createdAt).toISOString(),
      };
    });

    const winRate = calculateWinRate(wonDealsCount, lostDealsCount);
    const previousWinRate = calculateWinRate(prevWonDeals, prevLostDeals);

    return NextResponse.json({
      success: true,
      data: {
        stats: [
          {
            title: "Total Value",
            value: formatCurrency(totalValue, currency),
            valueAmount: totalValue,
          },
          {
            title: "Weighted Value",
            value: formatCurrency(weightedPipeline, currency),
            valueAmount: weightedPipeline,
          },
          {
            title: "Active Deals",
            value: `${openDealsCount} Deals`,
            valueAmount: openDealsCount,
            sparklineData: activeDealsOnDay.map((value) => ({ value })),
            ...calculatePeriodChange(openDealsCount, prevOpenDeals),
          },
          {
            title: "Win Rate",
            value: formatPercentage(winRate),
            valueAmount: winRate,
            sparklineData: closedDealsUpToDay.map((tot, j) => ({
              value: tot ? Math.round((wonDealsOnDay[j] / tot) * 100) : 0,
            })),
            ...calculatePeriodChange(
              winRate,
              prevWonDeals + prevLostDeals > 0 ? previousWinRate : null
            ),
          },
        ],
        items,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
