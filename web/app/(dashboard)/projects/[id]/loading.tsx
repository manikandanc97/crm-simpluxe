import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { ProjectDetailSkeleton } from "@/features/projects/components/ProjectSkeletons";

export default function Loading() {
  return <CRMPageContainer><ProjectDetailSkeleton /></CRMPageContainer>;
}
