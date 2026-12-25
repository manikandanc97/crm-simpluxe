import { CRMPageContainer } from "@/shared/components/crm";
import { QuotationDetailSkeleton } from "@/features/quotations/components/QuotationDetailClient";

export default function Loading() {
  return (
    <CRMPageContainer>
      <QuotationDetailSkeleton />
    </CRMPageContainer>
  );
}
