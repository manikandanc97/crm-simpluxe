import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { DashboardSkeleton } from "@/features/dashboard/components/DashboardSkeleton";

export default function Loading() {
  return <CRMPageContainer><DashboardSkeleton /></CRMPageContainer>;
}
