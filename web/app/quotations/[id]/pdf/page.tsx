"use client";

import { ArrowLeft, Download, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { Button } from "@/shared/ui/button";
import { useQuotation } from "@/shared/hooks/use-crm";
import { QuotationDocument } from "@/features/quotations/components/QuotationDocument";
import styles from "@/features/quotations/components/quotation-document.module.css";

export default function QuotationPdfPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isPending, refetch } = useQuotation(id);
  const filename = data ? `${data.branding?.filenamePrefix ?? ""}Quotation-${data.quoteId ?? data.id}.pdf` : "";
  useEffect(() => {
    if (!filename) return;
    const previous = document.title;
    document.title = filename;
    return () => { document.title = previous; };
  }, [filename]);

  return (
    <main className={styles.preview}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-background px-4 py-3 print:hidden">
        <Button asChild variant="ghost"><Link href="/quotations"><ArrowLeft aria-hidden="true" />Back to quotations</Link></Button>
        {data && <Button onClick={() => window.print()}><Download aria-hidden="true" />Download PDF</Button>}
      </div>
      {isPending ? <p role="status" className="p-6">Loading quotation…</p> : data ? (
        <QuotationDocument quotation={data} />
      ) : (
        <div className="space-y-3 p-6" role="alert">
          <p>Unable to load quotation.</p>
          <Button variant="outline" onClick={() => refetch()}><RefreshCw aria-hidden="true" />Try again</Button>
        </div>
      )}
    </main>
  );
}
