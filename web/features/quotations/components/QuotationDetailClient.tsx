"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  Copy,
  Eye,
  Factory,
  FileText,
  FolderKanban,
  Hash,
  Layers,
  Loader2,
  Lock,
  Mail,
  MoreHorizontal,
  Pencil,
  Phone,
  Receipt,
  StickyNote,
  Trash2,
  User,
} from "lucide-react";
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
import { cn } from "@/shared/lib/utils";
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
import { Skeleton } from "@/shared/ui/skeleton";
import {
  filterActiveScopeSections,
  formatQuotationMoney,
  normalizeQuotationStructure,
  quotationProjectTotals,
  scaled,
} from "@/shared/validations/quotation";

const LOCKED_STAGES = new Set(["WON", "LOST"]);

function formatDisplayDate(value?: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function parseDeliverables(description?: string | null): string[] {
  if (!description) return [];
  return description
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/^[-•*]\s+/, ""))
    .filter(Boolean);
}

export function QuotationDetailSkeleton() {
  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2.5">
          <Skeleton className="h-3.5 w-32" />
          <div className="flex items-center gap-2">
            <Skeleton className="h-7 w-72 sm:w-96" />
            <Skeleton className="h-5 w-20 rounded-md" />
          </div>
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-20 rounded-lg" />
          <Skeleton className="h-9 w-9 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <Skeleton className="h-5 w-48" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <div className="p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
                <Skeleton className="h-7 w-28" />
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 pt-2">
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
                <Skeleton className="h-36 w-full rounded-xl" />
              </div>
            </div>
          </div>
        </div>
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <Skeleton className="h-5 w-32" />
            </div>
            <div className="p-5 space-y-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-16 w-full rounded-lg" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <div className="border-b border-border px-5 py-4">
              <Skeleton className="h-5 w-40" />
            </div>
            <div className="p-5 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-5/6" />
              <Skeleton className="h-10 w-2/3" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
  mono,
}: {
  icon: typeof Building2;
  label: string;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
        <dd
          className={cn(
            "mt-0.5 text-sm font-medium text-foreground break-words",
            mono && "tabular-nums"
          )}
        >
          {value}
        </dd>
      </div>
    </div>
  );
}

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
  const legacyItems = isLegacy && Array.isArray(quote.items) ? (quote.items as QuotationItemType[]) : [];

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
        {/* Main content column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Quotation Overview (for multi-project description or separate overall description) */}
          {overviewDescription && (
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">Overview</h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                {overviewDescription}
              </p>
            </section>
          )}

          {/* Projects & Services */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">
                  {isMultiProject ? "Projects & Services" : "Project Scope & Deliverables"}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="text-xs font-medium tabular-nums">
                  {projects.length} {projects.length === 1 ? "project" : "projects"}
                </Badge>
                {totalServicesCount > 0 && (
                  <Badge
                    variant="outline"
                    className="border-border/70 bg-background text-xs font-medium text-muted-foreground tabular-nums"
                  >
                    {totalServicesCount} {totalServicesCount === 1 ? "service" : "services"}
                  </Badge>
                )}
              </div>
            </div>

            <div className="divide-y divide-border">
              {projects.map((project, pIdx) => {
                const allocation = allocationById.get(project.id);
                const isLocked = Boolean(
                  project.dealStage && LOCKED_STAGES.has(project.dealStage)
                );
                const hasAllocationDelta =
                  isMultiProject && (discount > 0 || tax > 0) && allocation;

                return (
                  <div key={project.id || pIdx} className="p-5 sm:p-6 space-y-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1.5 min-w-0 max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-primary/10 px-2 text-xs font-bold text-primary tabular-nums">
                            {String(pIdx + 1).padStart(2, "0")}
                          </span>
                          <h3 className="text-base font-semibold tracking-tight text-foreground">
                            {project.name || `Project ${pIdx + 1}`}
                          </h3>
                          {project.dealStage && (
                            <Badge
                              variant="outline"
                              className="gap-1 border-border/80 bg-muted/40 text-xs font-medium text-muted-foreground"
                            >
                              {isLocked && <Lock className="h-3 w-3" aria-hidden="true" />}
                              {project.dealStage}
                            </Badge>
                          )}
                        </div>
                        {project.description?.trim() && (
                          <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                            {project.description.trim()}
                          </p>
                        )}
                      </div>

                      <div className="shrink-0 sm:text-right">
                        <p className="font-display text-lg font-bold tracking-tight text-foreground tabular-nums">
                          {money(scaled(project.amount))}
                        </p>
                        {hasAllocationDelta && (
                          <p className="text-xs text-muted-foreground tabular-nums">
                            Final: {money(allocation.finalPaise)}
                          </p>
                        )}
                      </div>
                    </div>

                    {project.services.length > 0 && (
                      <div className="space-y-3.5 border-t border-border/60 pt-5">
                        <div className="flex items-center justify-between">
                          <p className="crm-type-overline text-muted-foreground">
                            Services &amp; Deliverables ({project.services.length})
                          </p>
                        </div>
                        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                          {project.services.map((service, sIdx) => {
                            const deliverables = parseDeliverables(service.description);
                            const legacyItem = legacyItems[sIdx];
                            const hasLegacyPricing =
                              legacyItem &&
                              (legacyItem.quantity !== undefined ||
                                legacyItem.price !== undefined ||
                                legacyItem.rate !== undefined ||
                                legacyItem.unitPrice !== undefined);
                            const isOddLastCard =
                              project.services.length % 2 === 1 &&
                              sIdx === project.services.length - 1;

                            return (
                              <div
                                key={service.id || sIdx}
                                className={cn(
                                  "group rounded-xl border border-border/80 bg-muted/20 p-4 transition-colors hover:border-primary/30 hover:bg-muted/35 space-y-3",
                                  isOddLastCard && "md:col-span-2"
                                )}
                              >
                                <div className="flex items-start justify-between gap-2.5">
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="mt-0.5 inline-flex h-5 min-w-6 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background px-1.5 font-mono text-xs font-semibold text-muted-foreground tabular-nums transition-colors group-hover:border-primary/30 group-hover:text-primary">
                                      {String(sIdx + 1).padStart(2, "0")}
                                    </span>
                                    <h4 className="text-sm font-semibold leading-snug text-foreground">
                                      {service.name || `Service ${sIdx + 1}`}
                                    </h4>
                                  </div>
                                  {hasLegacyPricing ? (
                                    <span className="shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                                      {legacyItem.quantity ?? 1}
                                      {legacyItem.unit ? ` ${legacyItem.unit}` : ""} ×{" "}
                                      {money(
                                        scaled(
                                          Number(
                                            legacyItem.price ??
                                              legacyItem.rate ??
                                              legacyItem.unitPrice
                                          ) || 0
                                        )
                                      )}
                                    </span>
                                  ) : deliverables.length > 0 ? (
                                    <span className="shrink-0 rounded-full bg-background/80 px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums border border-border/60">
                                      {deliverables.length}
                                    </span>
                                  ) : null}
                                </div>

                                {deliverables.length === 1 && (
                                  <p className="text-sm text-muted-foreground leading-relaxed pl-8">
                                    {deliverables[0]}
                                  </p>
                                )}
                                {deliverables.length > 1 && (
                                  <ul
                                    className={cn(
                                      "space-y-1.5 pl-1",
                                      isOddLastCard && "md:grid md:grid-cols-2 md:gap-x-6 md:gap-y-1.5 md:space-y-0"
                                    )}
                                  >
                                    {deliverables.map((line, dIdx) => (
                                      <li
                                        key={dIdx}
                                        className="flex items-start gap-2 text-sm text-muted-foreground leading-snug"
                                      >
                                        <span
                                          className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
                                          aria-hidden="true"
                                        >
                                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                                        </span>
                                        <span>{line}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Additional / Common Scope */}
          {activeScopeSections.length > 0 && (
            <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
              <div className="flex items-center justify-between border-b border-border bg-muted/20 px-5 py-3.5 sm:px-6">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <h2 className="text-sm font-semibold text-foreground">
                    {isMultiProject ? "Common Scope" : "Additional Scope"}
                  </h2>
                </div>
                <Badge variant="secondary" className="text-xs font-medium tabular-nums">
                  {activeScopeSections.length}{" "}
                  {activeScopeSections.length === 1 ? "section" : "sections"}
                </Badge>
              </div>
              <div className="divide-y divide-border">
                {activeScopeSections.map((section, sIdx) => (
                  <div key={section.id || sIdx} className="p-5 sm:p-6 space-y-3">
                    <h3 className="text-sm font-semibold text-foreground">{section.title}</h3>
                    <dl className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      {section.items.map((item, iIdx) => (
                        <div
                          key={item.id || iIdx}
                          className="rounded-xl border border-border/70 bg-muted/20 px-4 py-3.5"
                        >
                          <dt className="text-xs font-semibold text-foreground">{item.title}</dt>
                          {item.description && (
                            <dd className="mt-1 text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                              {item.description}
                            </dd>
                          )}
                        </div>
                      ))}
                    </dl>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Notes */}
          {quote.notes?.trim() && (
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <StickyNote className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">Notes</h2>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/25 px-4 py-3">
                <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                  {quote.notes.trim()}
                </p>
              </div>
            </section>
          )}
        </div>

        {/* Sidebar column */}
        <div className="space-y-6 lg:sticky lg:top-6">
          {/* Pricing Summary */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/20 px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">Pricing Summary</h2>
              </div>
              <span className="font-mono text-xs font-medium text-muted-foreground">
                {currency}
              </span>
            </div>
            <div className="p-5 space-y-4">
              <dl className="space-y-2.5 text-sm">
                {isMultiProject &&
                  projects.map((project, pIdx) => (
                    <div
                      key={project.id || pIdx}
                      className="flex items-center justify-between gap-3 text-xs"
                    >
                      <dt className="truncate text-muted-foreground">
                        {project.name || `Project ${pIdx + 1}`}
                      </dt>
                      <dd className="shrink-0 font-medium text-foreground/85 tabular-nums">
                        {money(scaled(project.amount))}
                      </dd>
                    </div>
                  ))}
                {isMultiProject && <div className="border-t border-border/60 pt-2.5" />}
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {money(subtotal > BigInt(0) ? subtotal : displayTotalPaise)}
                  </dd>
                </div>
                {discount > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">Discount</dt>
                    <dd className="font-medium text-success tabular-nums">
                      −{money(scaled(discount))}
                    </dd>
                  </div>
                )}
                {tax > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">GST / Tax</dt>
                    <dd className="font-medium text-foreground tabular-nums">
                      {money(scaled(tax))}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Total Amount
                  </span>
                  <span className="font-display text-2xl font-bold tracking-tight text-foreground tabular-nums">
                    {money(displayTotalPaise)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Customer & Quotation Details */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex items-center gap-2.5 border-b border-border bg-muted/20 px-5 py-3.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-foreground">Customer &amp; Details</h2>
            </div>
            <dl className="p-5 space-y-4">
              <DetailRow
                icon={Building2}
                label="Customer / Company"
                value={quote.client || "—"}
              />
              {contactName && (
                <DetailRow icon={User} label="Contact Name" value={contactName} />
              )}
              {contactEmail && (
                <DetailRow
                  icon={Mail}
                  label="Email"
                  value={
                    <a
                      href={`mailto:${contactEmail}`}
                      className="text-foreground transition-colors hover:text-primary hover:underline"
                    >
                      {contactEmail}
                    </a>
                  }
                />
              )}
              {contactPhone && (
                <DetailRow
                  icon={Phone}
                  label="Phone Number (internal)"
                  value={
                    <a
                      href={`tel:${contactPhone}`}
                      className="text-foreground transition-colors hover:text-primary hover:underline"
                    >
                      {contactPhone}
                    </a>
                  }
                  mono
                />
              )}
              {quote.industry && (
                <DetailRow
                  icon={Factory}
                  label="Industry (internal)"
                  value={quote.industry}
                />
              )}
              <div className="border-t border-border/70 pt-4 space-y-4">
                <DetailRow
                  icon={Calendar}
                  label="Quotation Date"
                  value={formattedQuotationDate}
                  mono
                />
                <DetailRow
                  icon={CalendarClock}
                  label="Valid Until"
                  value={
                    quote.validTillValue
                      ? formatDisplayDate(quote.validTillValue)
                      : quote.validTill || "No expiry"
                  }
                  mono={Boolean(quote.validTillValue)}
                />
                {quote.dealName && (
                  <DetailRow
                    icon={BriefcaseBusiness}
                    label="Linked Deal"
                    value={
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>{quote.dealName}</span>
                        {quote.dealStage && (
                          <Badge
                            variant="outline"
                            className="border-border/80 bg-muted/40 text-xs font-medium text-muted-foreground"
                          >
                            {quote.dealStage}
                          </Badge>
                        )}
                      </span>
                    }
                  />
                )}
                {(quote.revisionNumber ?? 1) > 1 && (
                  <DetailRow
                    icon={Hash}
                    label="Revision"
                    value={`Revision ${quote.revisionNumber}`}
                    mono
                  />
                )}
              </div>
            </dl>
          </section>
        </div>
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
