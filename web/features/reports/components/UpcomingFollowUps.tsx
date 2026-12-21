"use client";

import React from "react";
import { Calendar, CheckCircle2, Clock } from "lucide-react";
import { UpcomingFollowUpType } from "@/shared/types/report";
import { formatDate } from "@/shared/utils/formatters";
import { ReportWidgetCard } from "./ReportWidgetCard";

interface UpcomingFollowUpsProps {
  data: UpcomingFollowUpType[];
  loading?: boolean;
}

const UpcomingFollowUps = ({ data }: UpcomingFollowUpsProps) => {
  const safeData = Array.isArray(data) ? data : [];

  return (
    <ReportWidgetCard
      title="Upcoming Actions"
      description="Scheduled tasks and meetings"
      icon={Calendar}
      iconName="calendar"
      iconContainerClassName="bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
      iconClassName="text-emerald-600 dark:text-emerald-400"
    >
      {safeData.length === 0 ? (
        <div className="h-full min-h-[160px] flex flex-col items-center justify-center text-center p-4">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mb-3 shadow-xs">
            <Calendar className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-foreground">All caught up</p>
          <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">
            You have no upcoming tasks or meetings scheduled.
          </p>
        </div>
      ) : (
        <div className="space-y-3 w-full">
          {safeData.slice(0, 5).map((item) => (
            <div key={item.id} className="flex items-start gap-3 p-2.5 rounded-xl bg-muted/20 border border-border/40 hover:bg-muted/40 transition-colors">
              <div className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                item.type === 'TASK' ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}>
                {item.type === 'TASK' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-foreground truncate">{item.title}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{formatDate(item.date)}</p>
              </div>
              <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                {item.type}
              </span>
            </div>
          ))}
        </div>
      )}
    </ReportWidgetCard>
  );
};

export default React.memo(UpcomingFollowUps);
