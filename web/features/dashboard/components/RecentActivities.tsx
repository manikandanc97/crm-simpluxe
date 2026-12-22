"use client";

import React, { useState, useMemo } from "react";
import { Filter, Activity, ArrowRight } from "lucide-react";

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

const RecentActivities = () => {
  const router = useRouter();
  const { data: dashboardData } = useDashboardData();
  const [filter, setFilter] = useState<CategoryType>("all");

  const filteredActivities = useMemo(() => {
    const activities = dashboardData?.recentActivities ?? [];
    return activities.filter(activity => {
      if (filter === "all") return true;
      if (filter === "leads") return activity.title.toLowerCase().includes("lead");
      if (filter === "tasks") return activity.title.toLowerCase().includes("task");
      if (filter === "quotations") return activity.title.toLowerCase().includes("quotation");
      return true;
    }).slice(0, 4);
  }, [dashboardData?.recentActivities, filter]);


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
      className="flex flex-col h-full min-h-[420px] bg-gradient-to-br from-card to-background/50"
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
        {(["all", "leads", "tasks", "quotations"] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all border cursor-pointer shrink-0 ${
              filter === cat
                ? "bg-primary/10 text-primary border-primary/20 shadow-xs"
                : "bg-transparent text-muted-foreground border-transparent hover:bg-muted"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <CardContent className="px-6 pb-6 pt-0 flex-1 min-h-0 overflow-y-auto max-h-[500px] custom-scrollbar">
        <div className="space-y-3 relative py-1">
          <AnimatePresence mode="popLayout">
            {filteredActivities.length > 0 ? (
              filteredActivities.map((activity, index) => (
                <ActivityItem
                  key={activity.id}
                  activity={activity}
                  index={index}
                  onClick={handleActivityClick}
                />
              ))
            ) : (
              <m.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="h-full min-h-[260px] flex flex-col"
              >
                <EmptyState
                  icon={Filter}
                  title="No activities recorded"
                  description="No recent activity or events logged."
                  className="border-none bg-transparent shadow-none"
                />
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </CardContent>
    </CRMCard>
  );
};

export default RecentActivities;
