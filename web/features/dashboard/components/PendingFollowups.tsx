"use client";

import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { CheckSquare, ArrowRight, Clock, AlertCircle } from "lucide-react";
import { Button } from "@/shared/ui/button";
import { useTasks } from "@/shared/hooks/use-dashboard";
import { format, isToday, isTomorrow, parseISO } from "date-fns";
import { useRouter } from "next/navigation";
import React, { useMemo } from "react";
import { TasksDataType } from "@/shared/types/task";

export default function PendingFollowups({ data: initialData }: { data?: TasksDataType }) {
  const router = useRouter();
  const { data: fetchedData } = useTasks();
  const data = initialData ?? fetchedData;
  const pendingTasks = useMemo(() => {
    const allTasks = data?.tasks ?? [];
    return allTasks.filter(t => t.status !== "COMPLETED").slice(0, 4);
  }, [data?.tasks]);


  const formatDueDate = (dateStr: string) => {
    try {
      const date = parseISO(dateStr);
      if (isToday(date)) return `Today, ${format(date, "h:mm a")}`;
      if (isTomorrow(date)) return `Tomorrow, ${format(date, "h:mm a")}`;
      return format(date, "MMM dd");
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="w-full h-full">
      <CRMCard
        animate={false}
        noPadding
        className="bg-gradient-to-br from-card to-background/50 h-[420px] flex flex-col"
      >
        <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 bg-info/10 text-info rounded-xl border border-info/20 shrink-0">
              <div className="relative">
                <CheckSquare className="w-5 h-5" />
                {pendingTasks.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-destructive rounded-full" />
                )}
              </div>
            </div>
            <div className="min-w-0">
              <CardTitle>Pending Tasks</CardTitle>
              <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
                {pendingTasks.length} pending follow-ups
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/tasks")}
            className="text-primary font-bold text-xs uppercase tracking-widest hover:bg-primary/10 rounded-xl px-3 h-8 shrink-0 cursor-pointer"
          >
            View All
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="px-6 pb-6 pt-0 flex-1 min-h-0 flex flex-col overflow-hidden">
          {pendingTasks.length === 0 ? (
            <EmptyState
              icon={CheckSquare}
              title="No tasks found"
              description="No pending tasks at the moment."
              action={{ label: "Create New Task", onClick: () => router.push("/tasks?new=true") }}
              className="border-none bg-transparent shadow-none"
            />
          ) : (
            <div className="space-y-3 flex-1 overflow-y-auto overflow-x-hidden custom-scrollbar pr-1">
              {pendingTasks.slice(0, 3).map((task, index) => (
                <div
                  key={task.id}
                  style={{ animationDelay: `${100 + index * 50}ms` }}
                  className="group flex items-start gap-4 p-3 -mx-3 rounded-xl hover:bg-muted/50 transition-colors cursor-pointer animate-in fade-in slide-in-from-left-2 duration-300 fill-mode-both"
                >
                  <div className="mt-0.5">
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-colors ${
                      task.priority === 'HIGH' ? 'border-destructive/50 group-hover:border-destructive' :
                      task.priority === 'MEDIUM' ? 'border-warning/50 group-hover:border-warning' :
                      'border-border group-hover:border-info'
                    }`}>
                      {task.priority === "HIGH" && <AlertCircle className="w-3 h-3 text-destructive" />}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="font-semibold text-foreground text-sm group-hover:text-primary transition-colors leading-snug truncate">{task.title}</h4>
                    <div className="flex items-center gap-1.5 mt-1.5 text-xs font-medium text-muted-foreground">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span className={`${task.priority === "HIGH" ? "text-destructive" : task.priority === "MEDIUM" ? "text-warning" : ""}`}>{formatDueDate(task.dueDate || "")}</span>
                    </div>
                  </div>
                  <div className="opacity-0 group-hover:opacity-100 -translate-x-2 group-hover:translate-x-0 transition-all duration-300 shrink-0">
                    <ArrowRight className="w-4 h-4 text-primary" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </CRMCard>
    </div>
  );
}
