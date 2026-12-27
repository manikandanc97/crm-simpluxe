"use client";

import { EmptyState } from "@/shared/components/EmptyState";
import Link from "next/link";
import { ArrowRight, FolderKanban } from "lucide-react";
import { Cell, Pie, PieChart, Tooltip } from "recharts";
import { ChartContainer } from "@/shared/components/charts/ChartContainer";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import { Button } from "@/shared/ui/button";
import { PROJECT_STATUS_META } from "@/features/projects/utils/project-display";
import { useDashboardData } from "@/shared/hooks/use-dashboard";

const COLORS: Record<string, string> = {
  NOT_STARTED: "var(--chart-neutral)",
  IN_PROGRESS: "var(--chart-comparison)",
  CLIENT_REVIEW: "var(--chart-forecast)",
  ON_HOLD: "var(--chart-warning)",
  COMPLETED: "var(--chart-positive)",
  CLOSED: "var(--success)",
  CANCELLED: "var(--chart-negative)",
};

export default function ProjectStatusWidget() {
  const { data } = useDashboardData();
  const rows = data?.financialSummary?.projectStatusCounts ?? [];
  const total = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <CRMCard
      animate={false}
      noPadding
      className="h-full flex flex-col"
    >
      <CardHeader className="flex flex-row items-center justify-between space-y-0 px-6 py-5 shrink-0 gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-primary/10 text-primary rounded-xl border border-primary/20 shrink-0">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <CardTitle>Project Status</CardTitle>
            <p className="text-muted-foreground text-xs font-medium mt-0.5 truncate">
              {total} {total === 1 ? "project" : "projects"} tracked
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
            <span>View All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      </CardHeader>

      <CardContent className="px-6 pb-6 pt-0 flex-1 flex flex-col justify-center">
        {rows.length === 0 ? (
          <EmptyState
            size="sm"
            className="flex-1"
            icon={FolderKanban}
            title="No projects yet"
            description="Project status breakdowns will appear once projects are created."
            secondaryAction={{ label: "View projects", icon: FolderKanban, href: "/projects" }}
          />
        ) : (
          <div className="flex flex-col sm:flex-row items-center gap-6 w-full">
            <div
              className="relative h-32 w-32 shrink-0"
              aria-label={`${total} projects by status`}
            >
              <ChartContainer height="100%" className="h-full w-full" skeletonType="donut">
                <PieChart>
                  <Pie
                    data={rows}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={39}
                    outerRadius={57}
                    paddingAngle={2}
                    stroke="none"
                  >
                    {rows.map((row) => (
                      <Cell
                        key={row.status}
                        fill={COLORS[row.status] ?? "var(--chart-neutral)"}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => [value, "Projects"]} />
                </PieChart>
              </ChartContainer>
              <span className="absolute inset-0 flex items-center justify-center text-xl font-semibold tabular-nums">
                {total}
              </span>
            </div>

            <div className="min-w-0 flex-1 w-full space-y-2.5">
              {rows.map((row) => (
                <div
                  key={row.status}
                  className="flex items-center justify-between gap-3 text-xs sm:text-sm"
                >
                  <span className="flex min-w-0 items-center gap-2 truncate text-muted-foreground font-medium">
                    <i
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: COLORS[row.status] ?? "var(--chart-neutral)" }}
                    />
                    {PROJECT_STATUS_META[
                      row.status as keyof typeof PROJECT_STATUS_META
                    ]?.label ?? row.status}
                  </span>
                  <span className="font-semibold tabular-nums text-foreground">
                    {row.count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </CRMCard>
  );
}
