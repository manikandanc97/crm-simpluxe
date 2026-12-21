"use client";

import React from "react";
import { History } from "lucide-react";
import { RecentActivityType } from "@/shared/types/report";
import { formatRelativeDate } from "@/shared/utils/formatters";
import { ReportWidgetCard } from "./ReportWidgetCard";

interface RecentActivitiesProps {
  data: RecentActivityType[];
  loading?: boolean;
}

const RecentActivities = ({ data }: RecentActivitiesProps) => {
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
                  {activity.action || "Stage changed"}
                </p>
                <p className="text-xs font-medium text-muted-foreground truncate uppercase">
                  {activity.description || (activity.leadName ? `${activity.leadName}` : "Updated record")}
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
