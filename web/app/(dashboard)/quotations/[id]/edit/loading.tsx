import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { QuoteFormSkeleton } from "@/shared/components/skeletons";

export default function Loading() {
  return (
    <CRMPageContainer>
      <CRMPageHeader
        title="Edit quotation"
        subtitle="Update project details, line items, and pricing."
        breadcrumbs={[{ label: "Quotations", href: "/quotations" }, { label: "Edit quotation" }]}
      />
      <QuoteFormSkeleton editing />
    </CRMPageContainer>
  );
}
