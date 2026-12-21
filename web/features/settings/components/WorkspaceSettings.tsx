"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import { useImageCropper } from "@/shared/hooks/use-image-cropper";
import { getInitials } from "@/shared/utils/formatters";
import {
  useWorkspace,
  useUpdateWorkspace,
  useUploadWorkspaceLogo,
} from "@/shared/hooks/use-settings";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { WorkspaceSettingsSkeleton } from "./SettingsSkeletons";
import { useAuth } from "@/features/auth/components/auth-provider";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/shared/lib/api/error";
import { WorkspaceIdentityCard } from "./workspace/WorkspaceIdentityCard";
import { WorkspaceOverviewCard } from "./workspace/WorkspaceOverviewCard";

const ImageCropperModal = dynamic(
  () => import("@/shared/components/ImageCropperModal").then((m) => ({ default: m.ImageCropperModal })),
  { ssr: false }
);
const WorkspaceEditModal = dynamic(
  () => import("./workspace/WorkspaceEditModal").then((m) => ({ default: m.WorkspaceEditModal })),
  { ssr: false }
);

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

const WorkspaceSettings = () => {
  const { data: workspace, isLoading: loading, error, refetch } = useWorkspace();
  const mutation = useUpdateWorkspace();
  const uploadLogoMutation = useUploadWorkspaceLogo();
  const { refreshUser } = useAuth();
  const queryClient = useQueryClient();

  const [uploadingLogo, setUploadingLogo] = useState(false);
  const {
    fileInputRef,
    isDragging,
    cropModalOpen,
    setCropModalOpen,
    selectedRawFile,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  } = useImageCropper();
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [hasOpenedCropper, setHasOpenedCropper] = useState(false);
  const [hasOpenedEditModal, setHasOpenedEditModal] = useState(false);

  if (cropModalOpen && !hasOpenedCropper) {
    setHasOpenedCropper(true);
  }
  if (editModalOpen && !hasOpenedEditModal) {
    setHasOpenedEditModal(true);
  }

  const [formData, setFormData] = useState({
    name: "",
    taxId: "",
    timezone: "ist",
    address: "",
    logo: null as string | null,
  });

  // Sync form data when workspace data loads or updates
  const [prevWorkspace, setPrevWorkspace] = useState(workspace);
  if (workspace && workspace !== prevWorkspace) {
    setPrevWorkspace(workspace);
    setFormData({
      name: workspace.name || "",
      taxId: workspace.taxId || "",
      timezone: "ist",
      address: workspace.address || "",
      logo: workspace.logo || null,
    });
  }

  const handleCropComplete = async (croppedFile: File) => {
    if (croppedFile.size > MAX_FILE_SIZE) {
      toast.error("Cropped image exceeds 5MB limit. Please choose a smaller image.");
      return;
    }

    try {
      setUploadingLogo(true);
      const res = await uploadLogoMutation.mutateAsync(croppedFile);
      setFormData((prev) => ({ ...prev, logo: res.logo }));
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      await refreshUser();
      toast.success("Logo uploaded and updated successfully!");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to upload logo"));
    } finally {
      setUploadingLogo(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveLogo = async () => {
    try {
      setUploadingLogo(true);
      await mutation.mutateAsync({ logo: null });
      setFormData((prev) => ({ ...prev, logo: null }));
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      await refreshUser();
      toast.success("Logo removed");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to remove logo"));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleOpenEditModal = () => {
    setFormData({
      name: workspace?.name || "",
      taxId: workspace?.taxId || "",
      timezone: "ist",
      address: workspace?.address || "",
      logo: workspace?.logo || null,
    });
    setEditModalOpen(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name.trim()) {
      toast.error("Company name is required");
      return;
    }

    try {
      const payload = {
        name: formData.name.trim(),
        taxId: formData.taxId ? formData.taxId.trim() : null,
        currency: "INR",
        timezone: formData.timezone || "ist",
        address: formData.address ? formData.address.trim() : null,
      };

      await mutation.mutateAsync(payload);
      await queryClient.invalidateQueries({ queryKey: ["workspace"] });
      await refreshUser();
      setEditModalOpen(false);
      toast.success("Workspace details updated successfully!");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to update workspace settings"));
    }
  };

  if (loading) {
    return <WorkspaceSettingsSkeleton />;
  }

  if (error) {
    return (
      <PageErrorState
        title="Failed to load workspace settings"
        message={getApiErrorMessage(error, "An unexpected error occurred while loading your workspace settings.")}
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  const initials = getInitials(workspace?.name || "Workspace");

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      {hasOpenedCropper && (
        <ImageCropperModal
          open={cropModalOpen}
          onOpenChange={setCropModalOpen}
          imageFile={selectedRawFile}
          onCropComplete={(croppedFile) => {
            void handleCropComplete(croppedFile);
          }}
          title="Crop Workspace Logo"
          description="Position and crop your company logo for crisp display across CRM, invoices, and quotations."
        />
      )}

      <WorkspaceIdentityCard
        workspace={workspace}
        initials={initials}
        uploadingLogo={uploadingLogo}
        isDragging={isDragging}
        fileInputRef={fileInputRef}
        handleDragOver={handleDragOver}
        handleDragLeave={handleDragLeave}
        handleDrop={handleDrop}
        handleRemoveLogo={handleRemoveLogo}
      />

      <WorkspaceOverviewCard
        workspace={workspace}
        onOpenEditModal={handleOpenEditModal}
      />

      {hasOpenedEditModal && (
        <WorkspaceEditModal
          editModalOpen={editModalOpen}
          setEditModalOpen={setEditModalOpen}
          formData={formData}
          setFormData={setFormData}
          handleSaveModal={handleSaveModal}
          isSaving={mutation.isPending}
        />
      )}
    </div>
  );
};

export default WorkspaceSettings;
