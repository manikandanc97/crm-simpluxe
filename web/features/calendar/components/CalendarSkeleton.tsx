import React from "react";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";

export function CalendarSkeleton() {
  return (
    <CRMPageContainer fullHeight>
      {/* ── HEADER SKELETON ── */}
      <div className="flex flex-col justify-between gap-3 xl:flex-row xl:items-center">
        <div className="flex min-w-0 items-center justify-between gap-2 sm:justify-start sm:gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Skeleton className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <Skeleton className="h-5 w-32 max-w-full" />
              <Skeleton className="mt-0.5 hidden h-3 w-24 max-w-full sm:block" />
            </div>
          </div>
          <div className="flex shrink-0 items-center rounded-lg border border-border bg-card p-0.5 sm:ml-1">
            <Skeleton className="size-7" />
            <Skeleton className="h-7 w-12" />
            <Skeleton className="size-7" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="hidden h-8 w-48 md:block" />
          <div className="flex h-8 min-w-0 flex-1 items-center gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5 sm:flex-none">
            {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} className="h-full flex-1 sm:w-16 sm:flex-none" />)}
          </div>
          <Skeleton className="size-8 shrink-0 sm:w-24" />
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
          <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-2.5 py-2 sm:flex-wrap sm:px-3">
            <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden sm:flex-wrap">
              {["w-24", "w-36", "w-24", "w-32"].map((width, index) => (
                <Skeleton key={index} className={cn("h-7 shrink-0", width)} />
              ))}
            </div>
            <div className="h-4 w-px shrink-0 bg-border/80 sm:hidden" aria-hidden="true" />
            <Skeleton className="h-7 w-20 shrink-0" />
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
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <span role="status" className="sr-only">Loading calendar events</span>
      {showGrid ? (
        <div className="min-h-0 flex-1 overflow-auto" aria-hidden="true">
          <div className={cn("flex min-h-full flex-col", view === "week" ? "min-w-[760px]" : "min-w-[680px]")}>
            <div className="sticky top-0 grid grid-cols-7 bg-muted/95">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <div key={day} className="border-b border-r border-border/50 py-2.5 text-center crm-type-overline text-muted-foreground">{day}</div>
              ))}
            </div>
            <div className={cn("grid flex-1 grid-cols-7", view === "week" ? "min-h-[420px]" : "auto-rows-[minmax(100px,1fr)]")}>
              {Array.from({ length: view === "month" ? weeks * 7 : 7 }, (_, index) => (
                <div key={index} className="space-y-2 border-b border-r border-border/50 p-2">
                  {view === "month" && <Skeleton className="size-5" />}
                  {index % 4 === 0 && <Skeleton className="h-5 w-full" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : view === "day" ? (
        <>
          <div className="flex shrink-0 items-center gap-3 border-b border-border bg-muted/30 px-5 py-3.5">
            <Skeleton className="size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 space-y-1.5">
              <Skeleton className="h-4 w-36 max-w-full" />
              <Skeleton className="h-3 w-24 max-w-full" />
            </div>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
            {Array.from({ length: 4 }, (_, index) => (
              <div key={index} className="flex items-start gap-4 rounded-xl border border-border p-3.5">
                <div className="w-28 shrink-0"><Skeleton className="h-3 w-20" /></div>
                <Skeleton className="mt-1 size-2.5 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-16 max-w-full" />
                  <Skeleton className="h-4 w-32 max-w-full" />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="mx-auto w-full max-w-3xl space-y-6 px-5 py-6">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex gap-5">
              <div className="w-14 shrink-0 space-y-1">
                <Skeleton className="ml-auto size-5" />
                <Skeleton className="ml-auto h-3 w-8" />
              </div>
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
