"use client";

import * as React from "react";
import Link from "next/link";
import {
  LucideIcon,
  Inbox,
  Users,
  UserCheck,
  Building2,
  Handshake,
  CheckSquare,
  CalendarDays,
  FileText,
  Receipt,
  Package,
  FolderOpen,
  Plus,
  Upload,
  Sparkles,
  BarChart3,
  BrainCircuit,
} from "lucide-react";
import { Button } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";
import { AppIcon } from "@/shared/components/icons/app-icon";

export type CRMModuleType =
  | "leads"
  | "customers"
  | "companies"
  | "deals"
  | "tasks"
  | "meetings"
  | "quotations"
  | "invoices"
  | "products"
  | "documents"
  | "reports"
  | "analytics";

export interface EmptyStateAction {
  label: string;
  onClick?: () => void;
  href?: string;
  icon?: LucideIcon;
  variant?: "default" | "outline" | "secondary" | "ghost" | "link";
  className?: string;
  disabled?: boolean;
}

export interface EmptyStateProps {
  module?: CRMModuleType;
  icon?: LucideIcon;
  title?: string;
  description?: string;
  badge?: string;
  guidanceItems?: unknown[];
  action?: EmptyStateAction;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  size?: "default" | "sm" | "lg";
  className?: string;
  children?: React.ReactNode;
}

export const MODULE_PRESETS: Record<
  CRMModuleType,
  {
    icon: LucideIcon;
    title: string;
    description: string;
    defaultPrimaryLabel: string;
    defaultPrimaryIcon?: LucideIcon;
    defaultSecondaryLabel?: string;
    defaultSecondaryIcon?: LucideIcon;
  }
> = {
  leads: {
    icon: Users,
    title: "No leads found",
    description:
      "Capture and manage prospective customers in one central pipeline.",
    defaultPrimaryLabel: "Create Lead",
    defaultPrimaryIcon: Plus,
    defaultSecondaryLabel: "Import Data",
    defaultSecondaryIcon: Upload,
  },
  customers: {
    icon: UserCheck,
    title: "No customers found",
    description:
      "Manage customer accounts and communication history in one unified view.",
    defaultPrimaryLabel: "Add Customer",
    defaultPrimaryIcon: Plus,
    defaultSecondaryLabel: "Import Customers",
    defaultSecondaryIcon: Upload,
  },
  companies: {
    icon: Building2,
    title: "No companies found",
    description:
      "Organize enterprise accounts, hierarchy, and business accounts.",
    defaultPrimaryLabel: "Add Company",
    defaultPrimaryIcon: Plus,
    defaultSecondaryLabel: "Import Companies",
    defaultSecondaryIcon: Upload,
  },
  deals: {
    icon: Handshake,
    title: "No deals found",
    description:
      "Track your sales pipeline from initial proposal to closed won.",
    defaultPrimaryLabel: "Create Deal",
    defaultPrimaryIcon: Plus,
    defaultSecondaryLabel: "Import Deals",
    defaultSecondaryIcon: Upload,
  },
  tasks: {
    icon: CheckSquare,
    title: "No tasks found",
    description:
      "Stay on top of follow-ups, calls, and team deliverables.",
    defaultPrimaryLabel: "Create Task",
    defaultPrimaryIcon: Plus,
  },
  meetings: {
    icon: CalendarDays,
    title: "No meetings scheduled",
    description:
      "Schedule discovery calls, product demos, and client meetings.",
    defaultPrimaryLabel: "Schedule Meeting",
    defaultPrimaryIcon: Plus,
  },
  quotations: {
    icon: FileText,
    title: "No quotations created",
    description:
      "Generate and send professional proposals to your clients.",
    defaultPrimaryLabel: "Create Quote",
    defaultPrimaryIcon: Plus,
  },
  invoices: {
    icon: Receipt,
    title: "No invoices generated",
    description:
      "Manage client billing and track payments in real time.",
    defaultPrimaryLabel: "Create Invoice",
    defaultPrimaryIcon: Plus,
  },
  products: {
    icon: Package,
    title: "No products added",
    description:
      "Build your product catalog to speed up pricing and proposals.",
    defaultPrimaryLabel: "Add Product",
    defaultPrimaryIcon: Plus,
  },
  documents: {
    icon: FolderOpen,
    title: "No documents uploaded",
    description:
      "Store client contracts, proposals, and legal agreements securely.",
    defaultPrimaryLabel: "Upload Document",
    defaultPrimaryIcon: Plus,
  },
  reports: {
    icon: BarChart3,
    title: "No reports generated",
    description: "Build custom reports to analyze sales velocity and team metrics.",
    defaultPrimaryLabel: "Create Report",
    defaultPrimaryIcon: Plus,
  },
  analytics: {
    icon: BrainCircuit,
    title: "No analytics available",
    description:
      "Enable analytics integration to see real-time pipeline performance.",
    defaultPrimaryLabel: "Configure Analytics",
    defaultPrimaryIcon: Sparkles,
  },
};

function EmptyStateButton({
  action: act,
  isPrimary,
  size,
}: {
  action: EmptyStateAction;
  isPrimary: boolean;
  size: "default" | "sm" | "lg";
}) {
  const IconComp = act.icon;
  const isSmall = size === "sm";
  const isLarge = size === "lg";

  const variant = act.variant || (isPrimary ? "default" : "outline");

  const sizeClass = isSmall
    ? "h-7.5 px-3 text-xs rounded-lg min-w-[90px]"
    : isLarge
    ? "h-10 px-6 text-sm rounded-xl min-w-[130px]"
    : "h-8.5 px-4 text-xs font-semibold rounded-xl min-w-[110px]";

  const btnContent = (
    <>
      {IconComp && (
        <AppIcon
          name={act.label}
          icon={IconComp}
          size={isSmall ? 13 : 15}
          className={isSmall ? "w-3 h-3 mr-1.5 shrink-0" : "w-3.5 h-3.5 mr-1.5 shrink-0"}
          aria-hidden="true"
        />
      )}
      <span>{act.label}</span>
    </>
  );

  if (act.href) {
    return (
      <Button
        key={act.label}
        asChild
        variant={variant}
        disabled={act.disabled}
        className={cn(
          "font-semibold transition-colors duration-150",
          isPrimary
            ? "shadow-xs hover:shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground"
            : "hover:bg-muted/80 border-border/80 text-foreground",
          sizeClass,
          act.className
        )}
      >
        <Link href={act.href}>{btnContent}</Link>
      </Button>
    );
  }

  return (
    <Button
      key={act.label}
      onClick={act.onClick}
      variant={variant}
      disabled={act.disabled}
      className={cn(
        "font-semibold transition-colors duration-150",
        isPrimary
          ? "shadow-xs hover:shadow-sm bg-primary hover:bg-primary/90 text-primary-foreground"
          : "hover:bg-muted/80 border-border/80 text-foreground",
        sizeClass,
        act.className
      )}
    >
      {btnContent}
    </Button>
  );
}

export function EmptyState({
  module,
  icon: customIcon,
  title: customTitle,
  description: customDescription,
  badge,
  action,
  primaryAction,
  secondaryAction,
  size = "default",
  className,
  children,
}: EmptyStateProps) {
  const preset = module ? MODULE_PRESETS[module] : undefined;

  const Icon: LucideIcon = customIcon || preset?.icon || Inbox;
  const title = customTitle || preset?.title || "No records found";
  const description =
    customDescription ||
    preset?.description ||
    "There are currently no items to display in this view.";

  // Normalize primary action (do not render dead fallback button when no handler/href is provided)
  const resolvedPrimary: EmptyStateAction | undefined =
    action || primaryAction
      ? {
          label: (action || primaryAction)!.label,
          onClick: (action || primaryAction)!.onClick,
          href: (action || primaryAction)!.href,
          icon:
            (action || primaryAction)!.icon ||
            (!action && !primaryAction?.icon ? preset?.defaultPrimaryIcon : undefined),
          variant: (action || primaryAction)!.variant || "default",
          className: (action || primaryAction)!.className,
          disabled: (action || primaryAction)!.disabled,
        }
      : undefined;

  const resolvedSecondary: EmptyStateAction | undefined = secondaryAction
    ? {
        label: secondaryAction.label,
        onClick: secondaryAction.onClick,
        href: secondaryAction.href,
        icon: secondaryAction.icon || preset?.defaultSecondaryIcon,
        variant: secondaryAction.variant || "outline",
        className: secondaryAction.className,
        disabled: secondaryAction.disabled,
      }
    : undefined;

  const isSmall = size === "sm";
  const isLarge = size === "lg";
  const hasActions = Boolean(resolvedPrimary || resolvedSecondary || children);

  return (
    <div
      className={cn(
        "relative w-full rounded-xl border border-dashed border-border bg-muted/20 select-none flex flex-col items-center justify-center text-center",
        isSmall
          ? "p-4 min-h-[140px]"
          : isLarge
          ? "flex-1 h-full p-8 min-h-[280px]"
          : "flex-1 h-full p-5 sm:p-6 min-h-[180px]",
        className
      )}
      role="region"
      aria-label={title}
    >
      <div className="max-w-md mx-auto flex flex-col items-center my-auto">
        {/* Icon */}
        <div
          className={cn(
            "mb-3 flex items-center justify-center rounded-lg bg-muted border border-border/70 text-muted-foreground shrink-0",
            isSmall ? "w-8 h-8" : isLarge ? "w-12 h-12" : "w-10 h-10"
          )}
        >
          <AppIcon
            name={module || title}
            icon={Icon}
            size={isSmall ? 16 : isLarge ? 22 : 18}
            className="text-muted-foreground"
          />
        </div>

        {/* Badge */}
        {badge && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 mb-2 text-[10px] font-semibold tracking-wider uppercase rounded-full bg-primary/10 text-primary">
            {badge}
          </span>
        )}

        {/* Title */}
        <h3
          className={cn(
            "font-semibold tracking-tight text-foreground",
            isSmall ? "text-xs sm:text-sm" : isLarge ? "text-base sm:text-lg" : "text-sm sm:text-base"
          )}
        >
          {title}
        </h3>

        {/* Description */}
        {description && (
          <p
            className={cn(
              "text-muted-foreground mt-1 leading-relaxed max-w-sm mx-auto",
              isSmall ? "text-[11px] max-w-xs" : "text-xs sm:text-[13px]"
            )}
          >
            {description}
          </p>
        )}

        {/* Action Buttons */}
        {hasActions && (
          <div className="flex flex-wrap items-center justify-center gap-2 mt-3.5 shrink-0">
            {resolvedPrimary && <EmptyStateButton action={resolvedPrimary} isPrimary size={size} />}
            {resolvedSecondary && <EmptyStateButton action={resolvedSecondary} isPrimary={false} size={size} />}
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
