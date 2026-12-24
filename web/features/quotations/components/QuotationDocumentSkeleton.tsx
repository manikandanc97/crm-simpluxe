import { Skeleton } from "@/shared/ui/skeleton";
import styles from "./quotation-document.module.css";

export function QuotationDocumentSkeleton() {
  return (
    <article className={styles.document} aria-busy="true">
      <span role="status" className="sr-only">Loading quotation document</span>
      <header className={styles.header}>
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-3 w-24" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
      </header>
      <section className={styles.heroSection}>
        <div className="space-y-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </section>
      <section className={styles.servicesSection}>
        <div className="divide-y divide-border rounded-lg border border-border">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="grid grid-cols-3 gap-4 p-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="col-span-2 h-4 w-3/4" />
            </div>
          ))}
        </div>
      </section>
      <div className="mt-5 flex items-center justify-between gap-4 rounded-md border border-border bg-muted/20 px-4 py-4">
        <Skeleton className="h-3.5 w-44 max-w-full" />
        <Skeleton className="h-7 w-24 shrink-0" />
      </div>
    </article>
  );
}
