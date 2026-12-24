import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { QuoteFormSkeleton } from "@/shared/components/skeletons";

export default function Loading() {
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Create quotation"
        description="Build a structured proposal with deliverables, pricing, and instant PDF preview."
        breadcrumbs={[{ label: "Quotations", href: "/quotations" }, { label: "Create quotation" }]}
      />
      <QuoteFormSkeleton />
    </CRMPageContainer>
  );
}
