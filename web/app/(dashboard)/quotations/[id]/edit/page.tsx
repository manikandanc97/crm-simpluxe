"use client";

import { useParams } from "next/navigation";
import { useQuotation } from "@/shared/hooks/use-crm";
import { QuoteForm } from "@/features/quotations/components/QuoteForm";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { QuoteFormSkeleton } from "@/shared/components/skeletons";

export default function EditQuotationPage() {
  const { id } = useParams<{ id: string }>();
  const { data, isPending, refetch } = useQuotation(id);
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Edit quotation"
        subtitle={data ? `Drafting changes for ${data.quoteId}` : "Update project details, line items, and pricing."}
        badge={data?.quoteId}
        breadcrumbs={[
          { label: "Quotations", href: "/quotations" },
          ...(data?.quoteId
            ? [{ label: data.quoteId, href: `/quotations/${id}` }, { label: "Edit" }]
            : [{ label: "Edit quotation" }]),
        ]}
      />
      {isPending ? <QuoteFormSkeleton editing /> : data ? <QuoteForm key={data.id} initialData={data} /> : (
        <PageErrorState title="Unable to load quotation" description="Check your access or try again." onRetry={() => { refetch(); }} />
      )}
    </CRMPageContainer>
  );
}
