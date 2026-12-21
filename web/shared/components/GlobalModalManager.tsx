"use client";

import dynamic from "next/dynamic";
import { useGlobalModalStore } from "@/shared/store/useGlobalModalStore";
import { FormModal } from "@/shared/components/crm/FormModal";
import { FormSkeleton } from "@/shared/components/skeletons";

const ContactForm = dynamic(
  () =>
    import("@/features/contacts/components/ContactForm").then((mod) => ({
      default: mod.ContactForm,
    })),
  {
    loading: () => (
      <div className="p-4">
        <FormSkeleton />
      </div>
    ),
    ssr: false,
  }
);

export const GlobalModalManager = () => {
  const { activeModal, closeModal } = useGlobalModalStore();
  const isContactModalOpen = activeModal === "lead" || activeModal === "customer";
  const defaultType = activeModal === "customer" ? "customer" : "lead";

  return (
    <FormModal
      title={activeModal === "customer" ? "New Customer" : "Quick Lead Capture"}
      description={
        activeModal === "customer"
          ? "Register a new customer."
          : "Add a new lead to your pipeline."
      }
      isOpen={isContactModalOpen}
      onOpenChange={(open) => !open && closeModal()}
      size="lg"
    >
      {isContactModalOpen && (
        <ContactForm
          key={defaultType}
          defaultType={defaultType}
          onSuccess={closeModal}
          onCancel={closeModal}
        />
      )}
    </FormModal>
  );
};
