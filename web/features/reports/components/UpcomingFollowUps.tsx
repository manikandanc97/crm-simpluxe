"use client";

import { EmptyState } from "@/shared/components/EmptyState";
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
      iconClassName="text-emerald-600"
    >
      {safeData.length === 0 ? (
        <EmptyState size="sm" icon={Calendar} title="No upcoming follow-ups" />
      ) : (
        <div className="space-y-3 w-full">
          {safeData.slice(0, 5).map((item) => (
            <div key={item.id} className="flex items-start gap-3 p-2.5 rounded-xl bg-muted/20 border border-border/40 hover:bg-muted/40 transition-colors">
              <div className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                item.type ==='TASK' ?'bg-blue-50 text-blue-600' :'bg-emerald-50 text-emerald-600'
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
