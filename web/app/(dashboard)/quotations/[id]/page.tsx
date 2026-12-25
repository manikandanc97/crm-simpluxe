import { CRMPageContainer } from "@/shared/components/crm";
import { QuotationDetailClient } from "@/features/quotations/components/QuotationDetailClient";

export const metadata = {
  title: "Quotation Details | Simpluxe CRM",
  description: "View full quotation details, project scope, services, pricing, and status.",
};

export default async function QuotationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <CRMPageContainer>
      <QuotationDetailClient quotationId={id} />
    </CRMPageContainer>
  );
}
