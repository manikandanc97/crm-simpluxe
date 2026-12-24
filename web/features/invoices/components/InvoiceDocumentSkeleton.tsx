import { Skeleton } from "@/shared/ui/skeleton";
import styles from "@/features/quotations/components/quotation-document.module.css";

export function InvoiceDocumentSkeleton({ embedded = false }: { embedded?: boolean }) {
  return (
    <article
      className={styles.document}
      aria-busy="true"
      style={
        embedded
          ? { margin: "0 auto", width: "100%", boxShadow: "none", padding: "0.25rem 0" }
          : undefined
      }
    >
      <span role="status" className="sr-only">
        Loading invoice document
      </span>
      <header className={styles.header}>
        <div className="space-y-2">
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-3 w-40" />
        </div>
        <div className="space-y-2 text-right">
          <Skeleton className="ml-auto h-3 w-16" />
          <Skeleton className="ml-auto h-4 w-28" />
          <Skeleton className="ml-auto h-3 w-20" />
        </div>
      </header>
      <section className={styles.heroSection}>
        <div className="space-y-2.5">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </section>
      <section className={styles.servicesSection}>
        <div className="divide-y divide-border rounded-md border border-border">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="grid grid-cols-4 gap-4 p-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="col-span-2 h-4 w-3/4" />
              <Skeleton className="ml-auto h-4 w-16" />
            </div>
          ))}
        </div>
      </section>
      <div className="mt-5">
        <Skeleton className="h-20 w-full rounded-md" />
      </div>
    </article>
  );
}
