"use client";

import Link from "next/link";
import { ArrowRight, CalendarClock, FolderKanban } from "lucide-react";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { EmptyState } from "@/shared/components/EmptyState";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { useDashboardData } from "@/shared/hooks/use-dashboard";
import { useCurrency } from "@/shared/hooks/use-currency";

export default function UpcomingCollectionsWidget() {
  const { data } = useDashboardData();
  const { formatCurrency } = useCurrency();
  const summary = data?.financialSummary;
  const rows = [
    ...(summary?.overdueCollections ?? []),
    ...(summary?.upcomingCollections ?? []),
  ]
    .sort(
      (a, b) =>
        new Date(a.due_date ?? "9999-12-31").getTime() -
        new Date(b.due_date ?? "9999-12-31").getTime()
    )
    .slice(0, 6);

  return (
    <CRMCard
      animate={false}
      noPadding
      className="h-full flex flex-col"
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-amber-500/10 text-amber-600 rounded-xl border border-amber-500/20 shrink-0">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <CardTitle>Upcoming Collections</CardTitle>
            <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
              {rows.length} scheduled {rows.length === 1 ? "milestone" : "milestones"}
            </p>
          </div>
        </div>
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="text-primary font-bold text-xs uppercase tracking-widest hover:bg-primary/10 rounded-xl px-3 h-8 shrink-0"
        >
          <Link href="/projects">
            <span>View Projects</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="px-6 pb-6 pt-0 flex-1 flex flex-col justify-center">
        {rows.length === 0 ? (
          <EmptyState
            size="sm"
            className="flex-1"
            icon={CalendarClock}
            title="No scheduled collections"
            description="Payment milestones from active projects will appear here."
            secondaryAction={{ label: "View projects", icon: FolderKanban, href: "/projects" }}
          />
        ) : (
          <div className="space-y-2">
            {rows.map((row) => {
              const due = row.due_date ? new Date(row.due_date) : null;
              return (
                <Link
                  key={row.id}
                  href={`/projects/${encodeURIComponent(row.project_id)}?tab=payments`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3.5 py-2.5 transition-colors hover:bg-muted/50"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {row.project_name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {row.name}
                      {due
                        ? ` · ${due.toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                          })}`
                        : " · No due date"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-foreground">
                      {formatCurrency(row.remaining)}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        row.overdue ? "text-rose-600" : "text-muted-foreground"
                      }`}
                    >
                      {row.overdue ? "Overdue" : "Due"}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </CardContent>
    </CRMCard>
  );
}
