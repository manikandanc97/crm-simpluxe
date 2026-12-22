"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { UserPlus, Upload, Plus } from "lucide-react";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { Button } from "@/shared/ui/button";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useQueryClient } from "@tanstack/react-query";
import { FormModal } from "@/shared/components/crm/FormModal";
import { EmptyState } from "@/shared/components/EmptyState";
import { FormSkeleton } from "@/shared/components/skeletons";

const BulkImportModal = dynamic(
  () =>
    import("@/features/leads/components/BulkImportModal").then((mod) => ({
      default: mod.BulkImportModal,
    })),
  { ssr: false }
);

const ContactForm = dynamic(
  () =>
    import("@/features/contacts/components/ContactForm").then((mod) => ({
      default: mod.ContactForm,
    })),
  { loading: () => <FormSkeleton /> }
);

export default function DashboardOnboardingHub() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["dashboardData"] });
    queryClient.invalidateQueries({ queryKey: ["leads"] });
    queryClient.invalidateQueries({ queryKey: ["pipeline"] });
    queryClient.invalidateQueries({ queryKey: ["customers"] });
    queryClient.invalidateQueries({ queryKey: ["activities"] });
  };

  return (
    <div className="flex flex-col gap-4 w-full flex-1 min-h-0">
      {/* Compact Workspace Setup Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60 shrink-0">
        <div className="max-w-2xl space-y-0.5">
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
            Welcome to Simpluxe CRM,{" "}
            <span className="capitalize">{user?.displayName || user?.name || "there"}</span>
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Start by adding your first lead or importing contacts to populate your pipeline and reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            onClick={() => setIsContactModalOpen(true)}
            size="sm"
            className="bg-primary hover:bg-primary/90 text-primary-foreground font-medium h-9 px-3.5"
          >
            <AppIcon name="userPlus" icon={UserPlus} size={15} className="w-4 h-4 mr-1.5" />
            Create First Lead
          </Button>
          <Button
            onClick={() => setIsImportModalOpen(true)}
            variant="outline"
            size="sm"
            className="font-medium h-9 px-3.5"
          >
            <AppIcon name="upload" icon={Upload} size={15} className="w-4 h-4 mr-1.5" />
            Import Data
          </Button>
        </div>
      </div>

      {/* Empty State Card */}
      <EmptyState
        module="leads"
        className="flex-1 w-full min-h-[220px] flex flex-col items-center justify-center"
        title="No leads added yet"
        description="Add your first prospective customer or import your contact list to activate your sales pipeline and live analytics."
        primaryAction={{
          label: "Create Lead",
          icon: Plus,
          onClick: () => setIsContactModalOpen(true),
        }}
        secondaryAction={{
          label: "Import Data",
          icon: Upload,
          onClick: () => setIsImportModalOpen(true),
        }}
      />

      <FormModal
        title="Add First Contact"
        description="Capture prospect or customer details to activate your dashboard."
        isOpen={isContactModalOpen}
        onOpenChange={setIsContactModalOpen}
        size="lg"
      >
        <ContactForm
          defaultType="lead"
          onSuccess={() => {
            setIsContactModalOpen(false);
            invalidateAll();
          }}
          onCancel={() => setIsContactModalOpen(false)}
        />
      </FormModal>

      <BulkImportModal
        isOpen={isImportModalOpen}
        onOpenChange={setIsImportModalOpen}
        onSuccess={() => {
          setIsImportModalOpen(false);
          invalidateAll();
        }}
      />
    </div>
  );
}
