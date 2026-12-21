import { DealStage } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import {
  calculateTrend,
  formatCurrency,
  formatDate,
  formatPercentage,
  formatRelativeDate,
  getTenantCurrency,
  toNumber,
} from "@/lib/server/crm/formatters";
import { decryptField } from "@/lib/server/encryption";
import { handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const currency = await getTenantCurrency(ctx.tenantId);

    const deals = await prisma.deal.findMany({
      where: { tenantId: ctx.tenantId, deletedAt: null },
      orderBy: [{ stage: "asc" }, { updatedAt: "desc" }],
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

    const stageBulkUpdates = new Map<string, string[]>();
    const individualUpdates: Array<{
      id: string;
      name?: string;
      stage?: DealStage;
    }> = [];

    for (const d of deals) {
      let nameNeedsUpdate = false;
      let newName = d.name;

      if (d.name && d.name.length > 20) {
        const nameToDecrypt = d.name.endsWith(" Deal")
          ? d.name.slice(0, -5)
          : d.name;
        if (!nameToDecrypt.includes(" ")) {
          const decrypted = decryptField(nameToDecrypt);
          if (decrypted && decrypted !== nameToDecrypt) {
            newName = d.name.endsWith(" Deal")
              ? `${decrypted} Deal`
              : decrypted;
            nameNeedsUpdate = true;
          }
        }
      }

      let stageNeedsUpdate = false;
      let newStage: DealStage = d.stage;
      if (d.stage === DealStage.QUALIFIED) {
        newStage = DealStage.NEGOTIATION;
        stageNeedsUpdate = true;
      } else if (d.lead && d.stage === DealStage.NEW) {
        if (d.lead.stage === "CONTACTED") newStage = DealStage.NEGOTIATION;
        else if (d.lead.stage === "PROPOSAL_SENT") {
          newStage = DealStage.PROPOSAL;
        } else if (d.lead.stage === "WON") newStage = DealStage.WON;
        else if (d.lead.stage === "LOST") newStage = DealStage.LOST;

        if (newStage !== d.stage) stageNeedsUpdate = true;
      }

      if (nameNeedsUpdate) d.name = newName;
      if (stageNeedsUpdate) d.stage = newStage;

      if (nameNeedsUpdate) {
        individualUpdates.push({
          id: d.id,
          name: newName,
          ...(stageNeedsUpdate ? { stage: newStage } : {}),
        });
      } else if (stageNeedsUpdate) {
        const ids = stageBulkUpdates.get(newStage) || [];
        ids.push(d.id);
        stageBulkUpdates.set(newStage, ids);
      }
    }

    if (stageBulkUpdates.size > 0 || individualUpdates.length > 0) {
      for (const [stage, ids] of stageBulkUpdates.entries()) {
        await prisma.deal.updateMany({
          where: { id: { in: ids }, tenantId: ctx.tenantId },
          data: { stage: stage as DealStage },
        });
      }

      const CONCURRENCY = 5;
      for (let i = 0; i < individualUpdates.length; i += CONCURRENCY) {
        const chunk = individualUpdates.slice(i, i + CONCURRENCY);
        await Promise.all(
          chunk.map((u) =>
            prisma.deal.update({
              where: { id: u.id },
              data: {
                ...(u.name !== undefined ? { name: u.name } : {}),
                ...(u.stage !== undefined ? { stage: u.stage } : {}),
              },
            })
          )
        );
      }
    }

    const now = new Date();
    const nowTime = now.getTime();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);

    const dEndTimes: number[] = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 6; i >= 0; i--) {
      const dStart = new Date(todayStart);
      dStart.setDate(dStart.getDate() - i);
      const dEnd = new Date(dStart);
      dEnd.setDate(dEnd.getDate() + 1);
      dEndTimes[6 - i] = dEnd.getTime();
    }

    const sevenDaysAgo = new Date(todayStart);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const sevenDaysAgoTime = sevenDaysAgo.getTime();

    let openDealsCount = 0;
    let wonDealsCount = 0;
    let totalValue = 0;
    let weightedPipeline = 0;

    let prevOpenDeals = 0;
    let prevTotalDeals = 0;
    let prevWonDeals = 0;

    const activeDealsOnDay = [0, 0, 0, 0, 0, 0, 0];
    const totalDealsUpToDay = [0, 0, 0, 0, 0, 0, 0];
    const wonDealsOnDay = [0, 0, 0, 0, 0, 0, 0];

    const dealCount = deals.length;
    const items = deals.map((deal) => {
      const stage = deal.stage;
      const isWon = stage === DealStage.WON;
      const isLost = stage === DealStage.LOST;
      const isOpen = !isWon && !isLost;
      const dealValue = toNumber(deal.value);
      const probability = deal.probability || 10;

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
      }

      if (createdTime < sevenDaysAgoTime) {
        prevTotalDeals++;
        if (isWon && updatedTime < sevenDaysAgoTime) {
          prevWonDeals++;
        }
        if (isOpen || updatedTime >= sevenDaysAgoTime) {
          prevOpenDeals++;
        }
      }

      for (let j = 0; j < 7; j++) {
        const dEndTime = dEndTimes[j];
        if (createdTime < dEndTime) {
          totalDealsUpToDay[j]++;
          if (isWon) {
            wonDealsOnDay[j]++;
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

      let displayName = deal.name;
      const nameToDecrypt = deal.name.endsWith(" Deal")
        ? deal.name.slice(0, -5)
        : deal.name;
      const dec = decryptField(nameToDecrypt);
      if (dec && dec !== nameToDecrypt) {
        displayName = deal.name.endsWith(" Deal") ? `${dec} Deal` : dec;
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

    const winRate = dealCount ? (wonDealsCount / dealCount) * 100 : 0;
    const previousWinRate = prevTotalDeals
      ? (prevWonDeals / prevTotalDeals) * 100
      : 0;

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
            ...calculateTrend(openDealsCount, prevOpenDeals),
          },
          {
            title: "Win Rate",
            value: formatPercentage(winRate),
            valueAmount: winRate,
            sparklineData: totalDealsUpToDay.map((tot, j) => ({
              value: tot ? Math.round((wonDealsOnDay[j] / tot) * 100) : 0,
            })),
            ...calculateTrend(winRate, previousWinRate),
          },
        ],
        items,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
