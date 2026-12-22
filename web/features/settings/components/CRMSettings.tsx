"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  CheckSquare,
  FileText,
  Handshake,
  Receipt,
  Settings,
  Target,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { CRMCard } from "@/shared/components/crm/CRMCard";

const LeadSettings = dynamic(
  () => import("@/features/leads/components/LeadContextualSettings").then((mod) => mod.LeadContextualSettings),
  { ssr: false }
);
const ContactSettings = dynamic(
  () => import("@/features/contacts/components/ContactContextualSettings").then((mod) => mod.ContactContextualSettings),
  { ssr: false }
);
const CompanySettings = dynamic(
  () => import("@/features/companies/components/CompanyContextualSettings").then((mod) => mod.CompanyContextualSettings),
  { ssr: false }
);
const DealSettings = dynamic(
  () => import("@/features/deals/components/DealContextualSettings").then((mod) => mod.DealContextualSettings),
  { ssr: false }
);
const TaskSettings = dynamic(
  () => import("@/features/tasks/components/TaskContextualSettings").then((mod) => mod.TaskContextualSettings),
  { ssr: false }
);
const QuotationSettings = dynamic(
  () => import("@/features/quotations/components/QuotationContextualSettings").then((mod) => mod.QuotationContextualSettings),
  { ssr: false }
);
const InvoiceSettings = dynamic(
  () => import("@/features/invoices/components/InvoiceContextualSettings").then((mod) => mod.InvoiceContextualSettings),
  { ssr: false }
);
const RevenueTargetSettings = dynamic(() => import("./RevenueTargetSettings"), { ssr: false });

const MODULES = [
  { id: "leads", label: "Lead Settings", description: "Sources, statuses, scoring, assignment, defaults, and custom fields.", icon: UserPlus, defaultPanel: "sources" },
  { id: "contacts", label: "Contact Settings", description: "Contact fields, validation, duplicate rules, and defaults.", icon: Users, defaultPanel: "fields" },
  { id: "companies", label: "Company Settings", description: "Industries, account types, fields, and duplicate rules.", icon: Building2, defaultPanel: "industries" },
  { id: "deals", label: "Deal Settings", description: "Pipeline stages, probabilities, forecasting, and governance.", icon: Handshake, defaultPanel: "pipelines" },
  { id: "tasks", label: "Task Settings", description: "Types, statuses, priorities, reminders, and assignment rules.", icon: CheckSquare, defaultPanel: "types" },
  { id: "quotations", label: "Quotation Settings", description: "Templates, numbering, taxes, approvals, and terms.", icon: FileText, defaultPanel: "templates" },
  { id: "invoices", label: "Invoice Settings", description: "Identity, numbering, taxes, payment, banking, and document defaults.", icon: Receipt, defaultPanel: "numbering" },
  { id: "revenue-targets", label: "Revenue Targets", description: "Monthly, quarterly, and annual sales targets.", icon: Target, defaultPanel: "targets" },
] as const satisfies ReadonlyArray<{
  id: string;
  label: string;
  description: string;
  icon: LucideIcon;
  defaultPanel: string;
}>;

type CRMSettingsModule = (typeof MODULES)[number]["id"];

function isCRMSettingsModule(value: string | null): value is CRMSettingsModule {
  return MODULES.some((item) => item.id === value);
}

export default function CRMSettings() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedModule = searchParams.get("module");
  const activeModule = isCRMSettingsModule(requestedModule) ? requestedModule : null;
  const activeConfig = MODULES.find((item) => item.id === activeModule);
  const defaultPanel = searchParams.get("panel") || activeConfig?.defaultPanel;

  const openModule = (moduleId: CRMSettingsModule) => {
    router.push(`/settings?section=crm&module=${moduleId}`, { scroll: false });
  };

  const closeModule = (open: boolean) => {
    if (!open) router.push("/settings?section=crm", { scroll: false });
  };

  return (
    <div className="space-y-4 py-1">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {MODULES.map(({ id, label, description, icon: Icon }) => (
          <CRMCard key={id} hoverable={false} className="flex flex-col gap-3 p-4">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-semibold text-foreground">{label}</h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" className="mt-auto w-full text-xs" onClick={() => openModule(id)}>
              <Settings className="w-3.5 h-3.5" />
              Manage
            </Button>
          </CRMCard>
        ))}
      </div>

      {activeModule === "revenue-targets" && (
        <CRMCard hoverable={false} className="p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3 border-b border-border/60 pb-3">
            <div>
              <h3 className="text-sm font-semibold text-foreground">Revenue Targets</h3>
              <p className="mt-0.5 text-xs text-muted-foreground">Manage sales quotas and milestones.</p>
            </div>
            <Button type="button" variant="outline" size="sm" className="text-xs" onClick={() => closeModule(false)}>
              <X className="w-3.5 h-3.5" />
              Close
            </Button>
          </div>
          <RevenueTargetSettings />
        </CRMCard>
      )}

      {activeModule === "leads" && <LeadSettings open onOpenChange={closeModule} defaultSection={defaultPanel || "sources"} />}
      {activeModule === "contacts" && <ContactSettings open onOpenChange={closeModule} defaultSection={defaultPanel || "fields"} />}
      {activeModule === "companies" && <CompanySettings open onOpenChange={closeModule} defaultSection={defaultPanel || "industries"} />}
      {activeModule === "deals" && <DealSettings open onOpenChange={closeModule} defaultSection={defaultPanel || "pipelines"} />}
      {activeModule === "tasks" && <TaskSettings open onOpenChange={closeModule} defaultSection={defaultPanel || "types"} />}
      {activeModule === "quotations" && <QuotationSettings open onOpenChange={closeModule} defaultSection={defaultPanel || "templates"} />}
      {activeModule === "invoices" && <InvoiceSettings open onOpenChange={closeModule} defaultSection={defaultPanel || "numbering"} />}
    </div>
  );
}
