"use client";

import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import React, { useState } from "react";
import dynamic from "next/dynamic";
import { Users, Upload, Plus } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useQueryClient } from "@tanstack/react-query";
import { FormModal } from "@/shared/components/crm/FormModal";
import { PageEmptyState } from "@/shared/components/EmptyState";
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
  const { user, hasPermission } = useAuth();
  const canCreateLead = hasPermission(PERMISSIONS.LEADS_CREATE);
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
    <>
      {/* Compact Workspace Setup Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border/60 shrink-0">
        <div className="max-w-2xl space-y-0.5">
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">
            Welcome to Simpluxe CRM,{" "}
            <span className="capitalize">{user?.displayName || user?.name || "there"}</span>
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Get your sales workspace ready.
          </p>
        </div>
      </div>

      <PageEmptyState
        icon={Users}
        title="No workspace activity yet"
        description={canCreateLead
          ? "Add a lead or import contacts to start building your pipeline."
          : "Workspace activity will appear here as records are added."}
        primaryAction={canCreateLead ? {
          label: "Create Lead",
          icon: Plus,
          onClick: () => setIsContactModalOpen(true),
        } : undefined}
        secondaryAction={canCreateLead ? {
          label: "Import Data",
          icon: Upload,
          onClick: () => setIsImportModalOpen(true),
        } : undefined}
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
    </>
  );
}
