import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { QuoteForm } from "@/features/quotations/components/QuoteForm";

export default async function NewQuotationPage({ searchParams }: {
  searchParams: Promise<{ dealId?: string }>;
}) {
  const { dealId } = await searchParams;
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Create quotation"
        description="Build a structured proposal with deliverables, pricing, and instant PDF preview."
        breadcrumbs={[
          { label: "Quotations", href: "/quotations" },
          { label: "Create quotation" },
        ]}
      />
      <QuoteForm dealId={typeof dealId === "string" ? dealId : undefined} />
    </CRMPageContainer>
  );
}

