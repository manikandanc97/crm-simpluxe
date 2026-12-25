"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Eye, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "@/features/auth/components/auth-provider";
import { buildQuotationDuplicatePayload } from "@/features/quotations/utils/quotation-duplicate";
import {
  getQuotationStatusLabel,
  getQuotationStatusVariant,
} from "@/features/quotations/utils/quotation-status";
import { CRMPageHeader } from "@/shared/components/crm";
import { CRMDeleteDialog } from "@/shared/components/crm/CRMDeleteDialog";
import { PageErrorState } from "@/shared/components/crm/PageFeedbackStates";
import { StatusBadge } from "@/shared/components/StatusBadge";
import {
  useCreateQuotation,
  useDeleteQuotation,
  useQuotation,
  useUpdateQuotationStatus,
} from "@/shared/hooks/use-crm";
import { PERMISSIONS } from "@/shared/lib/auth/rbac/permissions";
import type { QuotationItemType, QuotationType } from "@/shared/types/quotation";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/ui/select";
import {
  filterActiveScopeSections,
  formatQuotationMoney,
  normalizeQuotationStructure,
  quotationProjectTotals,
  scaled,
} from "@/shared/validations/quotation";
import { formatDisplayDate } from "./quotation-detail/quotation-detail-helpers";
import { QuotationDetailProjects } from "./quotation-detail/QuotationDetailProjects";
import { QuotationDetailSidebar } from "./quotation-detail/QuotationDetailSidebar";
import { QuotationDetailSkeleton } from "./quotation-detail/QuotationDetailSkeleton";

export { QuotationDetailSkeleton };

export function QuotationDetailClient({ quotationId }: { quotationId: string }) {
  const router = useRouter();
  const { hasPermission } = useAuth();
  const { data: quote, isPending, isError, refetch } = useQuotation(quotationId);
  const create = useCreateQuotation();
  const remove = useDeleteQuotation();
  const changeStatus = useUpdateQuotationStatus();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const canEdit =
    hasPermission(PERMISSIONS.QUOTATIONS_UPDATE) ||
    hasPermission(PERMISSIONS.QUOTATIONS_UPDATE_ASSIGNED);
  const canCreate = hasPermission(PERMISSIONS.QUOTATIONS_CREATE);
  const canDelete = hasPermission(PERMISSIONS.QUOTATIONS_DELETE);
  const canApprove = hasPermission(PERMISSIONS.QUOTATIONS_APPROVE);

  if (isPending) {
    return <QuotationDetailSkeleton />;
  }

  if (isError || !quote) {
    return (
      <PageErrorState
        title="Unable to load quotation"
        description="This quotation could not be found or you do not have access to view it."
        onRetry={() => {
          refetch();
        }}
      />
    );
  }

  return (
    <QuotationDetailContent
      quote={quote}
      canEdit={canEdit}
      canCreate={canCreate}
      canDelete={canDelete}
      canApprove={canApprove}
      confirmDelete={confirmDelete}
      setConfirmDelete={setConfirmDelete}
      isDuplicating={create.isPending}
      isDeleting={remove.isPending}
      isUpdatingStatus={changeStatus.isPending}
      onStatusChange={(next) => changeStatus.mutate({ id: quote.id, status: next })}
      onDuplicate={() => {
        create.mutate(buildQuotationDuplicatePayload(quote), {
          onSuccess: (created) => {
            router.push(`/quotations/${created.id}/edit`);
          },
        });
      }}
      onDelete={() => {
        remove.mutate(quote.id, {
          onSuccess: () => {
            setConfirmDelete(false);
            router.push("/quotations");
          },
        });
      }}
    />
  );
}

function QuotationDetailContent({
  quote,
  canEdit,
  canCreate,
  canDelete,
  canApprove,
  confirmDelete,
  setConfirmDelete,
  isDuplicating,
  isDeleting,
  isUpdatingStatus,
  onStatusChange,
  onDuplicate,
  onDelete,
}: {
  quote: QuotationType;
  canEdit: boolean;
  canCreate: boolean;
  canDelete: boolean;
  canApprove: boolean;
  confirmDelete: boolean;
  setConfirmDelete: (open: boolean) => void;
  isDuplicating: boolean;
  isDeleting: boolean;
  isUpdatingStatus: boolean;
  onStatusChange: (status: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const normalized = normalizeQuotationStructure(quote);
  const { projects, commonScope, isLegacy } = normalized;
  const isMultiProject = projects.length > 1;
  const activeScopeSections = filterActiveScopeSections(commonScope);
  const legacyItems =
    isLegacy && Array.isArray(quote.items) ? (quote.items as QuotationItemType[]) : [];

  const discount = Number(quote.discount ?? 0) || 0;
  const tax = Number(quote.tax ?? 0) || 0;
  const currency = quote.currency || "INR";

  const { subtotal, total, allocations } = quotationProjectTotals(
    projects.map((p) => ({ id: p.id, amount: Number(p.amount) || 0 })),
    discount,
    tax
  );
  const allocationById = new Map(allocations.map((a) => [a.id, a]));

  const displayTotalPaise =
    total > BigInt(0) || projects.some((p) => Number(p.amount) > 0)
      ? total
      : scaled(quote.amountValue ?? 0);

  const money = (paise: bigint) => formatQuotationMoney(paise, currency);

  const singleProject = projects[0];
  const primaryHeading = isMultiProject
    ? quote.projectTitle || quote.dealName || quote.quoteId || "Quotation"
    : singleProject?.name || quote.projectTitle || quote.dealName || quote.quoteId || "Quotation";

  const overviewDescription = isMultiProject
    ? quote.projectDescription?.trim()
    : quote.projectDescription?.trim() &&
        quote.projectDescription.trim() !== singleProject?.description?.trim()
      ? quote.projectDescription.trim()
      : "";

  const statusOptions = [
    ["DRAFT", "Draft"],
    ["SENT", "Sent"],
    ["REJECTED", "Rejected"],
    ["EXPIRED", "Expired"],
    ...(canApprove ? [["APPROVED", "Accepted"]] : []),
  ] as const;

  const statusValue = quote.status === "ACCEPTED" ? "APPROVED" : quote.status;
  const contactEmail = quote.customerEmail || quote.leadDetails?.email || "";
  const contactPhone = quote.customerPhone || quote.leadDetails?.phone || "";
  const contactName =
    quote.leadDetails?.name && quote.leadDetails.name !== quote.client
      ? quote.leadDetails.name
      : "";
  const showMoreMenu = canCreate || canDelete;
  const totalServicesCount = projects.reduce((sum, p) => sum + p.services.length, 0);
  const formattedQuotationDate = formatDisplayDate(quote.quotationDate);

  return (
    <div className="space-y-6 pb-10">
      <CRMPageHeader
        title={primaryHeading}
        breadcrumbs={[
          { label: "Quotations", href: "/quotations" },
          { label: quote.quoteId || "Quotation" },
        ]}
        badge={
          <Badge
            variant="outline"
            className="shrink-0 border-border/80 bg-muted/50 px-2 py-0.5 font-mono text-xs font-semibold text-foreground tabular-nums"
          >
            {quote.quoteId}
            {(quote.revisionNumber ?? 1) > 1 && (
              <span className="ml-1 text-muted-foreground">· Rev {quote.revisionNumber}</span>
            )}
          </Badge>
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-0.5">
            <span className="font-medium text-foreground/85">
              {quote.client || "Untitled customer"}
            </span>
            <span className="text-muted-foreground/40" aria-hidden="true">
              •
            </span>
            <StatusBadge
              status={getQuotationStatusLabel(quote.status)}
              variant={getQuotationStatusVariant(quote.status)}
              showDot
            />
            {formattedQuotationDate !== "—" && (
              <>
                <span className="text-muted-foreground/40" aria-hidden="true">
                  •
                </span>
                <span className="tabular-nums">Issued {formattedQuotationDate}</span>
              </>
            )}
          </span>
        }
        rightContent={
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Select
                value={statusValue}
                disabled={isUpdatingStatus}
                onValueChange={onStatusChange}
              >
                <SelectTrigger
                  aria-label="Change quotation status"
                  className="h-9 w-[136px] rounded-lg border-border/80 bg-card text-xs font-semibold shadow-xs transition-colors hover:bg-muted/40"
                >
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map(([value, label]) => (
                    <SelectItem
                      key={value}
                      value={value}
                      className="text-xs font-medium cursor-pointer"
                    >
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Button asChild variant="outline" size="default" className="gap-1.5 bg-card shadow-xs">
              <Link href={`/quotations/${quote.id}/pdf`}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Preview quotation</span>
              </Link>
            </Button>

            {canEdit && (
              <Button asChild size="default" className="gap-1.5 shadow-xs">
                <Link href={`/quotations/${quote.id}/edit`}>
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>Edit</span>
                </Link>
              </Button>
            )}

            {showMoreMenu && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 bg-card shadow-xs"
                    aria-label="More quotation actions"
                  >
                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {canCreate && (
                    <DropdownMenuItem
                      disabled={isDuplicating}
                      onClick={onDuplicate}
                      className="gap-2 cursor-pointer"
                    >
                      {isDuplicating ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{isDuplicating ? "Duplicating…" : "Duplicate"}</span>
                    </DropdownMenuItem>
                  )}
                  {canCreate && canDelete && <DropdownMenuSeparator />}
                  {canDelete && (
                    <DropdownMenuItem
                      onClick={() => setConfirmDelete(true)}
                      className="gap-2 text-destructive focus:text-destructive cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      <span>Delete</span>
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
        <QuotationDetailProjects
          overviewDescription={overviewDescription}
          projects={projects}
          isMultiProject={isMultiProject}
          totalServicesCount={totalServicesCount}
          discount={discount}
          tax={tax}
          allocationById={allocationById}
          legacyItems={legacyItems}
          activeScopeSections={activeScopeSections}
          notes={quote.notes}
          money={money}
        />

        <QuotationDetailSidebar
          quote={quote}
          projects={projects}
          isMultiProject={isMultiProject}
          currency={currency}
          subtotal={subtotal}
          discount={discount}
          tax={tax}
          displayTotalPaise={displayTotalPaise}
          contactName={contactName}
          contactEmail={contactEmail}
          contactPhone={contactPhone}
          formattedQuotationDate={formattedQuotationDate}
          money={money}
        />
      </div>

      <CRMDeleteDialog
        mode="single"
        isOpen={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete Quotation?"
        itemName="Quotation"
        description={
          <>
            Are you sure you want to delete quotation{" "}
            <strong className="text-foreground">{quote.quoteId}</strong>? This action cannot be
            undone.
          </>
        }
        confirmLabel="Delete Quotation"
        onConfirm={onDelete}
        isDeleting={isDeleting}
      />
    </div>
  );
}
