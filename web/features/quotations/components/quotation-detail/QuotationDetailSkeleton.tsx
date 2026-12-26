import { Skeleton } from "@/shared/ui/skeleton";

export function QuotationDetailSkeleton() {
  return (
    <div className="space-y-4 pb-8 sm:space-y-6">
      <span className="sr-only" role="status">Loading quotation details</span>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-2.5">
          <Skeleton className="h-3.5 w-32" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-72 min-w-0 sm:w-96" />
            <Skeleton className="h-5 w-20 shrink-0" />
          </div>
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-20 rounded-lg" />
          <Skeleton className="h-9 w-9 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-6">
              <Skeleton className="h-5 w-48 min-w-0" />
              <Skeleton className="h-5 w-20 shrink-0 rounded-full" />
            </div>
            <div className="space-y-5 p-4 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
                <Skeleton className="h-7 w-28" />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 pt-2">
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            </div>
          </div>
        </div>
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <Skeleton className="h-5 w-32" />
            </div>
            <div className="p-5 space-y-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="p-5 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-5/6" />
              <Skeleton className="h-10 w-2/3" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
