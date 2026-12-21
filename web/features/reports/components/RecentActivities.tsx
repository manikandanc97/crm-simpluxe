"use client";

import React from "react";
import { History } from "lucide-react";
import { RecentActivityType } from "@/shared/types/report";
import { formatRelativeDate } from "@/shared/utils/formatters";
import { useCurrency } from "@/shared/hooks/use-currency";
import { ReportWidgetCard } from "./ReportWidgetCard";

interface RecentActivitiesProps {
  data: RecentActivityType[];
  loading?: boolean;
}

const ACTION_LABELS: Record<string, string> = {
  DEAL_WON: "Deal Won",
  DEAL_LOST: "Deal Lost",
  STAGE_CHANGED: "Stage Changed",
  LEAD_CREATED: "Lead Created",
  LEAD_DELETED: "Lead Deleted",
  DEAL_CREATED: "Deal Created",
  DEAL_UPDATED: "Deal Updated",
  NOTE_ADDED: "Note Added",
};

function formatActivityAction(action?: string | null): string {
  if (!action) return "Activity updated";
  const key = action.trim().toUpperCase();
  if (ACTION_LABELS[key]) return ACTION_LABELS[key];
  return action
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatStageToken(token: string): string {
  return token
    .replace(/[_-]+/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function formatActivityDescription(
  description: string | null | undefined,
  leadName: string | undefined,
  formatCurrency: (val: number) => string
): string {
  if (!description || !description.trim()) {
    return leadName ? leadName : "Updated record";
  }

  let text = description.trim();

  // Replace raw uppercase deal status phrasing
  text = text.replace(/Deal marked as WON!?/gi, "Deal marked as won.");
  text = text.replace(/Deal marked as LOST\.?/gi, "Deal marked as lost.");

  // Format stage transitions: "from PROPOSAL_SENT to WON"
  text = text.replace(
    /\bfrom\s+([A-Z_]+)\s+to\s+([A-Z_]+)\b/g,
    (_m, fromStage: string, toStage: string) =>
      `from ${formatStageToken(fromStage)} to ${formatStageToken(toStage)}`
  );

  // Format revenue numbers with currency helper
  text = text.replace(/Revenue:\s*([0-9]+(?:\.[0-9]+)?)/gi, (_m, num: string) => {
    const parsed = Number(num);
    if (!Number.isFinite(parsed)) return _m;
    return `Revenue: ${formatCurrency(parsed)}`;
  });

  // Strip empty boilerplate reason/competitor fragments
  text = text.replace(/\s*Reason:\s*Not specified\.?/gi, "");
  text = text.replace(/\s*Competitor:\s*None\.?/gi, "");

  // Normalize extra whitespace / trailing spaces
  text = text.replace(/\s{2,}/g, " ").replace(/\.\s*\./g, ".").trim();

  return text || (leadName ? leadName : "Updated record");
}

const RecentActivities = ({ data }: RecentActivitiesProps) => {
  const { formatCurrency } = useCurrency();
  const safeData = Array.isArray(data) ? data : [];

  return (
    <ReportWidgetCard
      title="Recent Activity"
      description="Latest actions across the CRM"
      icon={History}
      iconName="history"
      iconContainerClassName="bg-purple-500/10 text-purple-600 border-purple-500/20"
      iconClassName="text-purple-600 dark:text-purple-400"
    >
      {safeData.length === 0 ? (
        <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center p-4">
          <div className="w-10 h-10 rounded-full bg-muted/60 flex items-center justify-center text-muted-foreground mb-2">
            <History className="w-5 h-5 opacity-60" />
          </div>
          <p className="text-xs font-semibold text-foreground">No recent activity</p>
          <p className="text-[11px] text-muted-foreground mt-0.5">CRM actions and timeline events will appear here</p>
        </div>
      ) : (
        <div className="space-y-4">
          {safeData.slice(0, 5).map((activity, index) => (
            <div key={activity.id || index} className="flex items-start gap-3">
              <div className="w-2 h-2 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
              <div className="flex-1 min-w-0 space-y-0.5">
                <p className="text-xs font-bold text-foreground truncate">
                  {formatActivityAction(activity.action)}
                </p>
                <p className="text-xs font-medium text-muted-foreground truncate">
                  {formatActivityDescription(
                    activity.description,
                    activity.leadName,
                    formatCurrency
                  )}
                </p>
                <p className="text-[10px] text-muted-foreground/80">
                  {formatRelativeDate(activity.createdAt)}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </ReportWidgetCard>
  );
};

export default React.memo(RecentActivities);
