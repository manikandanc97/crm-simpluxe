import React from "react";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { Skeleton } from "@/shared/ui/skeleton";

export function CalendarSkeleton() {
  return (
    <CRMPageContainer fullHeight>
      {/* ── HEADER SKELETON ── */}
      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div className="flex items-center gap-3">
          <Skeleton className="w-8 h-8 rounded-lg" />
          <div>
            <Skeleton className="h-5 w-32 mb-1" />
            <Skeleton className="h-3 w-24 hidden sm:block" />
          </div>
          <div className="flex items-center gap-1 ml-2">
            <Skeleton className="w-7 h-7 rounded-md" />
            <Skeleton className="w-12 h-7 rounded-md" />
            <Skeleton className="w-7 h-7 rounded-md" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="w-44 h-8 rounded-md hidden md:block" />
          <Skeleton className="w-40 h-8 rounded-md" />
          <Skeleton className="w-24 h-8 rounded-md" />
        </div>
      </div>

      {/* ── MAIN: Sidebar + Grid SKELETON ── */}
      <div className="flex flex-col lg:flex-row flex-1 min-h-0 gap-5 items-stretch">
        {/* Sidebar */}
        <div className="hidden lg:flex w-[260px] xl:w-[272px] flex-shrink-0 flex-col bg-card rounded-xl border border-border p-3.5 gap-3.5">
          <Skeleton className="w-full h-56 rounded-xl" />
          <div className="space-y-4">
            <Skeleton className="h-3 w-24" />
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full rounded-xl" />
            ))}
          </div>
        </div>

        {/* Main: Filter Bar + Grid */}
        <div className="flex flex-1 flex-col min-w-0 min-h-0 w-full gap-3.5">
          {/* Filter Bar Skeleton */}
          <div className="p-2 rounded-xl bg-card border border-border/60 flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Skeleton className="h-7 w-20 rounded-lg" />
              <Skeleton className="h-7 w-28 rounded-lg" />
              <Skeleton className="h-7 w-32 rounded-lg" />
              <Skeleton className="h-7 w-24 rounded-lg" />
              <Skeleton className="h-7 w-32 rounded-lg" />
            </div>
            <Skeleton className="h-6 w-16 rounded-md hidden sm:block" />
          </div>

          {/* Calendar Grid Skeleton */}
          <CalendarGridSkeleton />
        </div>
      </div>
    </CRMPageContainer>
  );
}

export function CalendarGridSkeleton({ view = "month", weeks = 5 }: {
  view?: "month" | "week" | "day" | "agenda";
  weeks?: number;
}) {
  const showGrid = view === "week" || view === "month";
  return (
    <div className="flex-1 min-h-0 overflow-hidden rounded-xl border border-border bg-card" aria-busy="true">
      <span role="status" className="sr-only">Loading calendar events</span>
      {showGrid ? (
        <div className="flex h-full min-w-[680px] flex-col">
          <div className="grid grid-cols-7 bg-muted/95">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day} className="border-b border-r border-border/50 py-2.5 text-center crm-type-overline text-muted-foreground">{day}</div>
            ))}
          </div>
          <div className="grid flex-1 grid-cols-7 auto-rows-[minmax(100px,1fr)]">
            {Array.from({ length: view === "month" ? weeks * 7 : 21 }, (_, index) => (
              <div key={index} className="space-y-2 border-b border-r border-border/50 p-2">
                {view === "month" && <Skeleton className="size-5" />}
                {index % 4 === 0 && <Skeleton className="h-5 w-full" />}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3 p-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex gap-4">
              <Skeleton className="h-8 w-14 shrink-0" />
              <div className="flex-1 space-y-2 rounded-xl border border-border p-3.5">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
