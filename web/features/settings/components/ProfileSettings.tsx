"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { 
  Loader2, 
  Camera,
  Upload,
  AlertTriangle as AlertTriangleIcon,
  Trash2 as Trash2Icon,
  Pencil,
} from "lucide-react";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/shared/ui/dialog";
import { useAuth } from "@/features/auth/components/auth-provider";
import { CRMCard } from "@/shared/components/crm/CRMCard";
import { useMutation } from "@tanstack/react-query";
import { updateProfile, uploadUserAvatar } from "@/shared/lib/api/auth";
import { DeleteAccountModal } from "./DeleteAccountModal";

const ImageCropperModal = dynamic(
  () => import("@/shared/components/ImageCropperModal").then((m) => ({ default: m.ImageCropperModal })),
  { ssr: false }
);
import { AppIcon } from "@/shared/components/icons/app-icon";
import { toast } from "sonner";
import { getApiErrorMessage } from "@/shared/lib/api/error";
import { useImageCropper } from "@/shared/hooks/use-image-cropper";
import { getInitials } from "@/shared/utils/formatters";

function formatRole(role?: string) {
  if (!role) return "Member";
  return role
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

const ProfileSettings = () => {
  const { user, refreshUser } = useAuth();
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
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
  const [hasOpenedCropper, setHasOpenedCropper] = useState(false);

  if (cropModalOpen && !hasOpenedCropper) {
    setHasOpenedCropper(true);
  }
  
  const [formData, setFormData] = useState({
    name: user?.name || "",
    email: user?.email || "",
    phone: user?.phone || "",
  });

  // Sync initial user data or when user identity changes
  const [prevUserId, setPrevUserId] = useState(user?.id);
  if (user?.id && user.id !== prevUserId) {
    setPrevUserId(user.id);
    setFormData({
      name: user.name || "",
      email: user.email || "",
      phone: user.phone || "",
    });
  }

  const initials = getInitials(user?.name);
  
  const mutation = useMutation({
    mutationFn: updateProfile,
    onSuccess: () => {
      void refreshUser();
      setEditModalOpen(false);
      toast.success("Profile details updated successfully!");
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, "Failed to update profile"));
    }
  });

  const handleCropComplete = async (croppedFile: File) => {
    setUploadingAvatar(true);
    try {
      const result = await uploadUserAvatar(croppedFile);
      if (result?.avatar) {
        await refreshUser();
        toast.success("Profile photo updated successfully!");
      }
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to upload profile photo"));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      await updateProfile({ avatar: null });
      await refreshUser();
      toast.success("Profile photo removed successfully");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Failed to remove profile photo"));
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleOpenEditModal = () => {
    setFormData({
      name: user?.name || "",
      email: user?.email || "",
      phone: user?.phone || "",
    });
    setEditModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    mutation.mutate(formData);
  };

  return (
    <div className="space-y-3.5 min-h-full flex flex-col">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/jpg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Image Cropper Modal */}
      {hasOpenedCropper && (
        <ImageCropperModal
          open={cropModalOpen}
          onOpenChange={setCropModalOpen}
          imageFile={selectedRawFile}
          onCropComplete={(croppedFile) => {
            void handleCropComplete(croppedFile);
          }}
          title="Crop & Align Profile Photo"
          description="Position and crop your photo with proper 1:1 aspect ratio for optimal display across the CRM."
        />
      )}

      {/* Profile Identity Card */}
      <CRMCard hoverable={false} className="p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          {/* Left section: Avatar + Name & Email */}
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => !uploadingAvatar && fileInputRef.current?.click()}
              className={`relative group cursor-pointer size-14 rounded-xl border transition-colors flex items-center justify-center overflow-hidden bg-muted shrink-0 ${
                isDragging
                  ? "border-primary bg-primary/10 ring-2 ring-primary/20"
                  : "border-border hover:border-primary/50"
              }`}
            >
              {uploadingAvatar ? (
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
              ) : user?.avatar ? (
                <div className="relative w-full h-full flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={user.avatar}
                    alt={user.name || "Profile Photo"}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <AppIcon name="upload" icon={Upload} size={14} className="text-white" />
                  </div>
                </div>
              ) : (
                <div className="relative w-full h-full flex items-center justify-center">
                  <div className="bg-primary text-primary-foreground text-base font-semibold w-full h-full flex items-center justify-center select-none">
                    {initials}
                  </div>
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                    <AppIcon icon={Camera} size={14} className="text-white" />
                  </div>
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <h2 className="text-base font-semibold tracking-tight text-foreground truncate">
                {user?.name || "User Name"}
              </h2>
              <p className="text-xs text-muted-foreground truncate mt-0.5">{user?.email}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{formatRole(user?.role)}</p>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs font-medium px-3"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingAvatar}
              >
                <Upload className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
                {user?.avatar ? "Change Photo" : "Upload Photo"}
              </Button>

              {user?.avatar && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 text-xs font-medium px-2.5 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={handleRemoveAvatar}
                  disabled={uploadingAvatar}
                >
                  <Trash2Icon className="w-3.5 h-3.5 mr-1" />
                  Remove
                </Button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              PNG, JPG, or WebP (max 5MB)
            </p>
          </div>
        </div>
      </CRMCard>

      {/* Personal Details */}
      <CRMCard hoverable={false} className="p-4 sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Personal Information</h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Your name, email address, and contact phone number.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleOpenEditModal}
            className="h-8 px-3 text-xs font-medium shrink-0"
          >
            <Pencil className="w-3.5 h-3.5 mr-1.5 text-muted-foreground" />
            Edit
          </Button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1">
            <dt className="text-xs font-medium text-muted-foreground">Display Name</dt>
            <dd className="text-sm font-medium text-foreground truncate">
              {user?.name || "Not provided"}
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-xs font-medium text-muted-foreground">Email Address</dt>
            <dd className="text-sm font-medium text-foreground truncate">
              {user?.email || "Not configured"}
            </dd>
          </div>

          <div className="space-y-1">
            <dt className="text-xs font-medium text-muted-foreground">Phone Number</dt>
            <dd className="text-sm font-medium text-foreground truncate">
              {user?.phone || <span className="text-muted-foreground font-normal">Not provided</span>}
            </dd>
          </div>
        </dl>
      </CRMCard>

      {/* Danger Zone */}
      <CRMCard hoverable={false} className="p-4 sm:p-5 border-destructive/25 bg-destructive/[0.02]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-destructive flex items-center gap-1.5">
              <AlertTriangleIcon className="w-4 h-4 shrink-0" />
              Delete Account
            </h3>
            <p className="text-xs text-muted-foreground">
              Permanently delete your account, workspace, and all associated CRM records. This cannot be undone.
            </p>
          </div>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setShowDeleteModal(true)}
            className="text-xs font-medium gap-1.5 shrink-0 h-8 px-3"
          >
            <Trash2Icon className="w-3.5 h-3.5" />
            Delete Account
          </Button>
        </div>
      </CRMCard>

      {/* Edit Profile Details Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-md border-border bg-card p-0 overflow-hidden rounded-xl">
          <div className="px-5 py-4 border-b border-border/60">
            <DialogTitle className="text-base font-semibold text-foreground">
              Edit Personal Details
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              Update your name, email address, and phone number.
            </DialogDescription>
          </div>

          <form onSubmit={handleSaveModal} className="px-5 py-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name" className="text-xs font-medium text-foreground">
                Display Name
              </Label>
              <Input
                id="profile-name"
                value={formData.name}
                onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                placeholder="Full Name"
                required
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email" className="text-xs font-medium text-foreground">
                Email Address
              </Label>
              <Input
                id="profile-email"
                value={formData.email}
                onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                placeholder="Enter your email address"
                required
                type="email"
                className="h-9 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-phone" className="text-xs font-medium text-foreground">
                Phone Number
              </Label>
              <Input
                id="profile-phone"
                value={formData.phone}
                onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="+1 (555) 000-0000"
                className="h-9 text-sm"
              />
            </div>

            <div className="px-5 py-3 bg-muted/30 border-t border-border/60 flex items-center justify-end gap-2 -mx-5 -mb-4 mt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setEditModalOpen(false)}
                disabled={mutation.isPending}
                className="h-8 px-3 text-xs font-medium"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={mutation.isPending}
                className="h-8 px-3.5 text-xs font-medium gap-1.5"
              >
                {mutation.isPending ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <DeleteAccountModal
        open={showDeleteModal}
        onOpenChange={setShowDeleteModal}
      />
    </div>
  );
};

export default ProfileSettings;
