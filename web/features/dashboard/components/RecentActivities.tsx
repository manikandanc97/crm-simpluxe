"use client";

import React, { useState } from "react";
import { Users, ListTodo, FileText, Filter, Activity, ArrowRight } from "lucide-react";

import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { m, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/shared/ui/button";

import { useDashboardData } from "@/shared/hooks/use-dashboard";
import { ActivityItem } from "./ActivityItem";
import { useRouter } from "next/navigation";


type CategoryType = "all" | "leads" | "tasks" | "quotations";

const activityPrefixes = { leads: "lead-", tasks: "task-", quotations: "quote-" };

const RecentActivities = () => {
  const router = useRouter();
  const { data: dashboardData } = useDashboardData();
  const [filter, setFilter] = useState<CategoryType>("all");

  const recentActivities = dashboardData?.recentActivities ?? [];
  const activities = filter === "quotations"
    ? dashboardData?.recentQuotationActivities ?? recentActivities
    : recentActivities;
  const filteredActivities = activities
    .filter(({ id }) => filter === "all" || id.startsWith(activityPrefixes[filter]))
    .slice(0, 4);


  const handleActivityClick = (title: string) => {
    toast.info(`Activity Detail: ${title}`, {
      description: "Opening detailed activity log and associated entity record.",
    });
  };

  const handleViewAll = () => {
    router.push("/reports");
  };

  return (
    <CRMCard
      animate={false}
      noPadding
      className="flex flex-col h-full min-h-[420px]"
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-primary/10 text-primary rounded-xl border border-primary/20 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <CardTitle>Recent Activities</CardTitle>
            <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
              Latest updates across your CRM
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={handleViewAll}
          className="text-primary font-bold text-xs uppercase tracking-widest hover:bg-primary/10 rounded-xl px-3 h-8 shrink-0 cursor-pointer"
        >
          View All
          <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </CardHeader>

      <div className="px-6 pb-3 flex items-center gap-1 shrink-0 overflow-x-auto">
        {([
          ["all", Activity],
          ["leads", Users],
          ["tasks", ListTodo],
          ["quotations", FileText],
        ] as const).map(([cat, Icon]) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            aria-pressed={filter === cat}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-colors border cursor-pointer shrink-0 ${
              filter === cat
                ? "bg-primary/10 text-primary border-primary/20 shadow-xs"
                : "bg-transparent text-muted-foreground border-transparent hover:bg-muted"
            }`}
          >
            <Icon className="size-3 shrink-0" aria-hidden="true" />
            {cat}
          </button>
        ))}
      </div>

      <CardContent className="px-6 pb-6 pt-0 flex-1 min-h-0 flex flex-col overflow-y-auto max-h-[500px] custom-scrollbar">
        {filteredActivities.length > 0 ? (
          <div className="space-y-3 relative py-1">
            <AnimatePresence mode="popLayout">
              {filteredActivities.map((activity, index) => (
                <ActivityItem
                  key={activity.id}
                  activity={activity}
                  index={index}
                  onClick={handleActivityClick}
                />
              ))}
            </AnimatePresence>
          </div>
        ) : (
          <m.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex-1 min-h-[260px] flex flex-col"
          >
            <EmptyState
              size="sm"
              className="flex-1"
              variant={filter === "all" ? "records" : "filter"}
              icon={filter === "all" ? Activity : Filter}
              title={filter === "all" ? "No activities recorded" : `No ${filter} activity`}
              description={
                filter === "all"
                  ? "Updates from leads, tasks, and quotations will appear here."
                  : `No recent ${filter} updates match this filter.`
              }
              secondaryAction={
                filter !== "all"
                  ? { label: "Show all", icon: Activity, onClick: () => setFilter("all") }
                  : { label: "View reports", icon: ArrowRight, href: "/reports" }
              }
            />
          </m.div>
        )}
      </CardContent>
    </CRMCard>
  );
};

export default RecentActivities;
