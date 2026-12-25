"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BriefcaseBusiness,
  Building2,
  Calendar,
  CalendarClock,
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
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32" />
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-48" />
        </div>
        <div className="flex flex-wrap gap-2">
          <Skeleton className="h-9 w-28 rounded-lg" />
          <Skeleton className="h-9 w-36 rounded-lg" />
          <Skeleton className="h-9 w-24 rounded-lg" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <div className="space-y-3 pt-2">
              <Skeleton className="h-24 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 space-y-3">
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-16 w-full rounded-lg" />
          </div>
        </div>
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-card p-6 space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-10 w-full rounded-lg" />
          </div>
          <div className="rounded-xl border border-border bg-card p-6 space-y-4">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-4 w-2/3" />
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
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted/60 text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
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

  return (
    <div className="space-y-6 pb-8">
      <CRMPageHeader
        title={primaryHeading}
        breadcrumbs={[
          { label: "Quotations", href: "/quotations" },
          { label: quote.quoteId || "Quotation" },
        ]}
        badge={
          <span className="inline-flex items-center gap-1.5">
            {quote.quoteId}
            {(quote.revisionNumber ?? 1) > 1 && (
              <span className="text-muted-foreground">· Rev {quote.revisionNumber}</span>
            )}
          </span>
        }
        description={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>{quote.client || "Untitled customer"}</span>
            <span className="text-muted-foreground/50">•</span>
            <StatusBadge
              status={getQuotationStatusLabel(quote.status)}
              variant={getQuotationStatusVariant(quote.status)}
            />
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
                  className="h-9 w-[132px] rounded-lg border-border/70 bg-background text-xs font-semibold shadow-xs"
                >
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  {statusOptions.map(([value, label]) => (
                    <SelectItem key={value} value={value} className="text-xs font-medium cursor-pointer">
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}

            <Button asChild variant="outline" size="default" className="gap-1.5">
              <Link href={`/quotations/${quote.id}/pdf`}>
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Preview quotation</span>
              </Link>
            </Button>

            {canEdit && (
              <Button asChild size="default" className="gap-1.5">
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
                    className="h-9 w-9"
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Main content column */}
        <div className="space-y-6 lg:col-span-2">
          {/* Quotation Overview (for multi-project description or separate overall description) */}
          {overviewDescription && (
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-foreground">Overview</h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                {overviewDescription}
              </p>
            </section>
          )}

          {/* Projects & Services */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                <FolderKanban className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-foreground">
                  {isMultiProject ? "Projects & Services" : "Project Scope & Deliverables"}
                </h2>
              </div>
              <Badge variant="secondary" className="text-xs font-medium tabular-nums">
                {projects.length} {projects.length === 1 ? "project" : "projects"}
              </Badge>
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
                  <div key={project.id || pIdx} className="p-5 sm:p-6 space-y-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex h-6 items-center rounded-md bg-primary/10 px-2 text-xs font-bold text-primary tabular-nums">
                            {String(pIdx + 1).padStart(2, "0")}
                          </span>
                          <h3 className="text-base font-semibold text-foreground">
                            {project.name || `Project ${pIdx + 1}`}
                          </h3>
                          {project.dealStage && (
                            <Badge variant="outline" className="gap-1 text-[11px] font-medium">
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

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-base font-bold text-foreground tabular-nums">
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
                      <div className="space-y-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          Services &amp; Deliverables ({project.services.length})
                        </p>
                        <div className="space-y-2.5">
                          {project.services.map((service, sIdx) => {
                            const deliverables = parseDeliverables(service.description);
                            const legacyItem = legacyItems[sIdx];
                            const hasLegacyPricing =
                              legacyItem &&
                              (legacyItem.quantity !== undefined ||
                                legacyItem.price !== undefined ||
                                legacyItem.rate !== undefined ||
                                legacyItem.unitPrice !== undefined);

                            return (
                              <div
                                key={service.id || sIdx}
                                className="rounded-lg border border-border/70 bg-muted/25 p-4 space-y-2"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-xs font-mono font-semibold text-muted-foreground tabular-nums">
                                      {String(sIdx + 1).padStart(2, "0")}
                                    </span>
                                    <span className="text-sm font-semibold text-foreground">
                                      {service.name || `Service ${sIdx + 1}`}
                                    </span>
                                  </div>
                                  {hasLegacyPricing && (
                                    <span className="text-xs font-medium text-muted-foreground tabular-nums">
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
                                  )}
                                </div>

                                {deliverables.length === 1 && (
                                  <p className="text-sm text-muted-foreground leading-relaxed pl-6">
                                    {deliverables[0]}
                                  </p>
                                )}
                                {deliverables.length > 1 && (
                                  <ul className="space-y-1.5 pl-6">
                                    {deliverables.map((line, dIdx) => (
                                      <li
                                        key={dIdx}
                                        className="flex items-start gap-2 text-sm text-muted-foreground leading-relaxed"
                                      >
                                        <span
                                          className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary/70"
                                          aria-hidden="true"
                                        />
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
              <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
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
                    <dl className="space-y-3">
                      {section.items.map((item, iIdx) => (
                        <div
                          key={item.id || iIdx}
                          className="rounded-lg border border-border/60 bg-muted/20 px-4 py-3"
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
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs space-y-2">
              <div className="flex items-center gap-2">
                <StickyNote className="h-4 w-4 text-primary" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-foreground">Notes</h2>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-line">
                {quote.notes.trim()}
              </p>
            </section>
          )}
        </div>

        {/* Sidebar column */}
        <div className="space-y-6">
          {/* Pricing Summary */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Receipt className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-foreground">Pricing Summary</h2>
            </div>
            <div className="p-5 space-y-3">
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-medium text-foreground tabular-nums">
                    {money(subtotal > BigInt(0) ? subtotal : displayTotalPaise)}
                  </dd>
                </div>
                {discount > 0 && (
                  <div className="flex items-center justify-between gap-4">
                    <dt className="text-muted-foreground">Discount</dt>
                    <dd className="font-medium text-foreground tabular-nums">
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

              <div className="border-t border-border pt-3 flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-foreground">Total Amount</span>
                <span className="text-lg font-bold text-foreground tabular-nums">
                  {money(displayTotalPaise)}
                </span>
              </div>
            </div>
          </section>

          {/* Customer & Quotation Details */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="flex items-center gap-2 border-b border-border px-5 py-4">
              <Building2 className="h-4 w-4 text-primary" aria-hidden="true" />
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
                <DetailRow icon={Mail} label="Email" value={contactEmail} />
              )}
              {contactPhone && (
                <DetailRow
                  icon={Phone}
                  label="Phone Number (internal)"
                  value={contactPhone}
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
                  value={formatDisplayDate(quote.quotationDate)}
                />
                <DetailRow
                  icon={CalendarClock}
                  label="Valid Until"
                  value={
                    quote.validTillValue
                      ? formatDisplayDate(quote.validTillValue)
                      : quote.validTill || "No expiry"
                  }
                />
                {quote.dealName && (
                  <DetailRow
                    icon={BriefcaseBusiness}
                    label="Linked Deal"
                    value={
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <span>{quote.dealName}</span>
                        {quote.dealStage && (
                          <Badge variant="outline" className="text-[11px] font-medium">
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
