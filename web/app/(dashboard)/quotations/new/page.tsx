import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { QuoteForm } from "@/features/quotations/components/QuoteForm";

export default async function NewQuotationPage({ searchParams }: {
  searchParams: Promise<{ dealId?: string; leadId?: string }>;
}) {
  const { dealId, leadId } = await searchParams;
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Create quotation"
        description="Build a structured proposal from a lead or customer with deliverables, pricing, and instant PDF preview."
        breadcrumbs={[
          { label: "Quotations", href: "/quotations" },
          { label: "Create quotation" },
        ]}
      />
      <QuoteForm
        dealId={typeof dealId === "string" ? dealId : undefined}
        leadId={typeof leadId === "string" ? leadId : undefined}
      />
    </CRMPageContainer>
  );
}

