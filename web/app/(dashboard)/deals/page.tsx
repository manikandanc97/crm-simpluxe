"use client";

import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import { useState, useMemo, useEffect, useRef } from "react";
import { Handshake, Plus, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";

import { KanbanSkeleton } from "@/shared/components/skeletons";

const PipelineBoard = dynamic(() => import("@/features/pipeline/components/PipelineBoard"), {
  loading: () => <KanbanSkeleton />
});

import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { DealsSkeleton } from "@/features/deals/components/DealsSkeleton";
import { usePipeline } from "@/shared/hooks/use-crm";
import { PageEmptyState } from "@/shared/components/EmptyState";
import { CRMPageContainer, CRMPageHeader } from "@/shared/components/crm";
import { FormModal } from "@/shared/components/crm/FormModal";
import { useCRMStore } from "@/shared/store/useCRMStore";
import { useAuth } from "@/features/auth/components/auth-provider";
import { PipelineLeadType, DealStage } from "@/shared/types/pipeline";
import { usePipelineSettings } from "@/features/deals/hooks/use-pipeline-settings";
import { isSystemDealStage } from "@/features/deals/constants/deal-settings.constants";

const DealForm = dynamic(
  () => import("@/features/deals/components/DealForm").then((mod) => mod.DealForm)
);

const CustomizePipelineModal = dynamic(
  () =>
    import("@/features/deals/components/CustomizePipelineModal").then(
      (mod) => mod.CustomizePipelineModal
    ),
  { ssr: false }
);

const DealsPage = () => {
  const { isHydrated, isAuthenticated, isInitializing, hasPermission } = useAuth();
  const canCreateDeal = hasPermission(PERMISSIONS.DEALS_CREATE);
  const searchParams = useSearchParams();

  const { data: pipelineData, isLoading: pipelineLoading, isPending: pipelinePending, error: pipelineError, refetch: refetchPipeline } = usePipeline();

  const { pipelineItems, setPipelineItems } = useCRMStore();
  const { stages: pipelineStages } = usePipelineSettings();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isCustomizeOpen, setIsCustomizeOpen] = useState(false);
  const [selectedDeal, setSelectedDeal] = useState<PipelineLeadType | null>(null);
  const [preselectedStage, setPreselectedStage] = useState<string | undefined>();

  const newParamHandledRef = useRef(false);
  useEffect(() => {
    if (canCreateDeal && searchParams.get("new") === "true" && !newParamHandledRef.current) {
      newParamHandledRef.current = true;
      setIsAddModalOpen(true);
      if (typeof window !== "undefined") {
        const newUrl = window.location.pathname;
        window.history.replaceState({}, "", newUrl);
      }
    }
  }, [searchParams, canCreateDeal]);

  useEffect(() => {
    if (pipelineData?.items) {
      setPipelineItems(pipelineData.items);
    }
  }, [pipelineData?.items, setPipelineItems]);

  const handleNewDeal = (stage?: string) => {
    if (stage && !isSystemDealStage(stage)) {
      toast.info("Creating deals in custom stages requires backend stage support.", {
        description: "Select a default stage (Proposal, Negotiation, Won, Lost) to save the deal.",
      });
      setPreselectedStage(DealStage.PROPOSAL);
    } else {
      setPreselectedStage(stage);
    }
    setIsAddModalOpen(true);
  };

  const isInitialLoading = !pipelineData && (pipelineLoading || pipelinePending || !isHydrated || !isAuthenticated || isInitializing);

  const sortedPipelineItems = useMemo(() => {
    const items = pipelineData?.items.length
      ? (pipelineItems.length ? pipelineItems : pipelineData.items)
      : [];
    return [...items].sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  }, [pipelineItems, pipelineData]);

  if (isInitialLoading) {
    return <DealsSkeleton />;
  }

  if (pipelineError && !pipelineData) {
    return (
      <PageErrorState
        title="Error Loading Deals"
        message="An error occurred while fetching deals"
        onRetry={() => { refetchPipeline(); }}
      />
    );
  }

  const isEmpty = pipelineData?.items.length === 0;
  const createAction = canCreateDeal
    ? { label: "Create Deal", icon: Plus, onClick: () => handleNewDeal() }
    : undefined;
  const customizeAction = {
    label: "Customize",
    icon: SlidersHorizontal,
    variant: "outline" as const,
    onClick: () => setIsCustomizeOpen(true),
  };

  return (
    <CRMPageContainer twoStageScroll={!isEmpty} fillContent={isEmpty}>
      <CRMPageHeader
        title="Deals & Pipeline"
        description="Track sales opportunities, manage stages, and forecast revenue."
        icon={Handshake}
        secondaryActions={[customizeAction]}
        primaryAction={isEmpty ? undefined : createAction}
      />

      {isEmpty ? (
        <PageEmptyState
          icon={Handshake}
          title="No deals yet"
          description="Add a deal to start tracking your sales opportunities."
          primaryAction={createAction}
        />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 flex flex-col min-h-0 h-full animate-in fade-in duration-200">
            <PipelineBoard 
              items={sortedPipelineItems} 
              pipelineStages={pipelineStages}
              onAddDeal={canCreateDeal ? handleNewDeal : undefined}
            />
          </div>
        </div>
      )}

      <FormModal
        title={selectedDeal ? "Edit Deal" : "Create New Deal"}
        description={selectedDeal ? "Update opportunity details." : "Add a new sales opportunity to your pipeline."}
        isOpen={isAddModalOpen}
        onOpenChange={(open) => {
          setIsAddModalOpen(open);
          if (!open) setSelectedDeal(null);
        }}
        size="lg"
      >
        <DealForm 
          initialData={selectedDeal || undefined}
          initialStage={preselectedStage as DealStage | undefined}
          onSuccess={() => { setIsAddModalOpen(false); setSelectedDeal(null); refetchPipeline(); }} 
          onCancel={() => { setIsAddModalOpen(false); setSelectedDeal(null); }} 
        />
      </FormModal>

      <CustomizePipelineModal
        open={isCustomizeOpen}
        onOpenChange={setIsCustomizeOpen}
      />

    </CRMPageContainer>
  );
};

export default DealsPage;
