"use client";

import { ArrowLeft, Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { Skeleton } from "@/shared/ui/skeleton";
import { useInvoiceDetails } from "@/shared/hooks/use-invoices";
import { InvoiceDocument } from "@/features/invoices/components/InvoiceDocument";
import { InvoiceDocumentSkeleton } from "@/features/invoices/components/InvoiceDocumentSkeleton";
import styles from "@/features/quotations/components/quotation-document.module.css";

export default function InvoicePdfPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const from = searchParams.get("from");
  const { data, isPending, refetch } = useInvoiceDetails(id);
  const invoice = data?.data;
  const backHref =
    from === "invoices"
      ? "/invoices"
      : invoice?.projectId
        ? `/projects/${invoice.projectId}`
        : "/invoices";
  const backLabel =
    from === "invoices"
      ? "Back to invoices"
      : invoice?.projectId
        ? "Back to project"
        : "Back to invoices";
  const filename = invoice
    ? `Invoice-${invoice.invoiceNumber ?? invoice.id}.pdf`
    : "";

  useEffect(() => {
    if (!filename) return;
    const previous = document.title;
    document.title = filename;
    return () => {
      document.title = previous;
    };
  }, [filename]);

  return (
    <main className={styles.preview}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-background px-4 py-3 print:hidden">
        <Button asChild variant="ghost">
          <Link href={backHref}>
            <ArrowLeft aria-hidden="true" />
            {backLabel}
          </Link>
        </Button>
        {isPending ? (
          <Skeleton className="h-9 w-32" />
        ) : (
          invoice && (
            <Button onClick={() => window.print()}>
              <Download aria-hidden="true" />
              Print / PDF
            </Button>
          )
        )}
      </div>
      {isPending ? (
        <InvoiceDocumentSkeleton />
      ) : invoice ? (
        <InvoiceDocument invoice={invoice} />
      ) : (
        <div className="space-y-3 p-6" role="alert">
          <p>Unable to load invoice.</p>
          <Button variant="outline" onClick={() => refetch()}>
            <RefreshCw aria-hidden="true" />
            Try again
          </Button>
        </div>
      )}
    </main>
  );
}
