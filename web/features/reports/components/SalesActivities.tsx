"use client";

import { EmptyState } from "@/shared/components/EmptyState";
import React from "react";
import { Activity } from "lucide-react";
import { SalesActivityType } from "@/shared/types/report";
import { m } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { ReportWidgetCard } from "./ReportWidgetCard";

interface SalesActivitiesProps {
  data: SalesActivityType[];
  loading?: boolean;
}

const SalesActivities = ({ data }: SalesActivitiesProps) => {
  const completedTasks = data?.find((d) => d.name.toLowerCase().includes("completed"))?.value || 0;
  const pendingTasks = data?.find((d) => d.name.toLowerCase().includes("pending"))?.value || 0;
  const meetings = data?.find((d) => d.name.toLowerCase().includes("meeting"))?.value || 0;

  const totalActions = completedTasks + pendingTasks + meetings;
  const maxVal = Math.max(completedTasks, pendingTasks, meetings, 1);

  const activities = [
    {
      name: "Completed Tasks",
      value: completedTasks,
      trackBg:"bg-cyan-500/15",
      barBg: "bg-cyan-400",
      pct: (completedTasks / maxVal) * 100,
      description: `${completedTasks} ${completedTasks === 1 ? 'task' : 'tasks'} successfully executed`,
    },
    {
      name: "Pending Tasks",
      value: pendingTasks,
      trackBg:"bg-indigo-500/15",
      barBg: "bg-indigo-500",
      pct: (pendingTasks / maxVal) * 100,
      description: `${pendingTasks} ${pendingTasks === 1 ? 'task' : 'tasks'} awaiting completion`,
    },
    {
      name: "Meetings",
      value: meetings,
      trackBg: "bg-muted",
      barBg: "bg-muted-foreground/40",
      pct: (meetings / maxVal) * 100,
      description: `${meetings} ${meetings === 1 ? 'meeting' : 'meetings'} booked with clients`,
    },
  ];

  return (
    <ReportWidgetCard
      title="Sales Activities"
      description="Meetings and tasks execution"
      icon={Activity}
      iconName="activity"
      iconContainerClassName="bg-cyan-500/10 text-cyan-600 border-cyan-500/20"
      iconClassName="text-cyan-600"
      headerRight={
        <div className="text-right shrink-0">
          <p className="crm-type-caption text-muted-foreground font-medium">Total Activities</p>
          <p className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">{totalActions}</p>
        </div>
      }
    >
      {totalActions === 0 ? (
        <EmptyState size="sm" icon={Activity} title="No sales activity in this period" />
      ) : (
        <div className="flex flex-col justify-center space-y-4 h-full">
          <TooltipProvider delayDuration={150}>
            {activities.map((act) => (
              <Tooltip key={act.name}>
                <TooltipTrigger asChild>
                  <div className="group/row flex items-center justify-between gap-4 p-1.5 -mx-1.5 rounded-xl hover:bg-muted/40 transition-colors cursor-pointer select-none">
                    <span className="text-xs font-medium text-foreground w-28 sm:w-32 shrink-0 truncate group-hover/row:text-primary transition-colors">
                      {act.name}
                    </span>
                    <div className={`relative flex-1 h-2 rounded-full overflow-hidden ${act.trackBg}`}>
                      <m.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.min(Math.max(act.pct, act.value > 0 ? 8 : 0), 100)}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className={`h-full rounded-full ${act.barBg} shadow-xs`}
                      />
                    </div>
                    <span className="text-xs font-bold text-foreground w-6 text-right shrink-0">
                      {act.value}
                    </span>
                  </div>
                </TooltipTrigger>
                <TooltipContent side="top" className="rounded-xl px-3 py-1.5 text-xs shadow-2xl">
                  <span className="font-bold text-cyan-300">{act.name}:</span> {act.description}
                </TooltipContent>
              </Tooltip>
            ))}
          </TooltipProvider>
        </div>
      )}
    </ReportWidgetCard>
  );
};

export default React.memo(SalesActivities);
