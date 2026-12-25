import Link from "next/link";
import { Filter, Inbox, Search, Sparkles, type LucideIcon } from "lucide-react";
import { Button, type ButtonProps } from "@/shared/ui/button";
import { cn } from "@/shared/lib/utils";

export type EmptyStateVariant = "records" | "search" | "filter" | "onboarding";

type ActionTarget = { href: string; onClick?: never } | { onClick: () => void; href?: never };

export type EmptyStateAction = ActionTarget & {
  label: string;
  icon?: LucideIcon;
  variant?: ButtonProps["variant"];
  disabled?: boolean;
};

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  variant?: EmptyStateVariant;
  size?: "inline" | "sm" | "default" | "lg";
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
  pageLevel?: boolean;
}

const variants = {
  records: { icon: Inbox, title: "No records yet", description: undefined },
  search: { icon: Search, title: "No search results", description: "Try a different search term." },
  filter: { icon: Filter, title: "No matching results", description: "Adjust your filters to see more results." },
  onboarding: { icon: Sparkles, title: "Get started", description: undefined },
};

const sizes = {
  inline: "gap-2 px-2 py-3.5",
  sm: "gap-3 px-4 py-6",
  default: "gap-3.5 px-4 py-8 sm:px-6",
  lg: "gap-4 px-4 py-10 sm:px-8 sm:py-12",
};

const iconBoxSizes = {
  inline: "size-8 rounded-lg",
  sm: "size-11 rounded-2xl ring-4 ring-muted/40",
  default: "size-12 rounded-2xl ring-4 ring-muted/40",
  lg: "size-14 rounded-2xl ring-4 ring-muted/40",
};

const iconSizes = {
  inline: "size-3.5",
  sm: "size-[18px]",
  default: "size-5",
  lg: "size-6",
};

function EmptyStateButton({
  action,
  variant,
}: {
  action: EmptyStateAction;
  variant: ButtonProps["variant"];
}) {
  const Icon = action.icon;
  const content = <>{Icon && <Icon aria-hidden="true" />}{action.label}</>;
  const buttonVariant = action.variant ?? variant;

  if (action.href && !action.disabled) {
    return (
      <Button asChild size="sm" variant={buttonVariant} className="shadow-xs">
        <Link href={action.href}>{content}</Link>
      </Button>
    );
  }

  return (
    <Button type="button" size="sm" variant={buttonVariant} className="shadow-xs" onClick={action.onClick} disabled={action.disabled}>
      {content}
    </Button>
  );
}

export function EmptyState({
  variant = "records",
  title = variants[variant].title,
  description = variants[variant].description,
  icon: Icon = variants[variant].icon,
  size = "default",
  primaryAction,
  secondaryAction,
  className,
  pageLevel = false,
}: EmptyStateProps) {
  const isHighlighted = pageLevel || variant === "onboarding";

  return (
    <div className={cn("flex w-full min-w-0 flex-col items-center justify-center text-center", sizes[size], className)}>
      <div role="status" className="flex min-w-0 max-w-sm flex-col items-center">
        <div
          className={cn(
            "mb-3 flex shrink-0 items-center justify-center border shadow-xs",
            size === "inline" && "mb-2",
            iconBoxSizes[size],
            isHighlighted
              ? "border-primary/20 bg-gradient-to-b from-primary/10 to-primary/5 ring-primary/5"
              : "border-border/70 bg-gradient-to-b from-background to-muted/60"
          )}
        >
          <Icon
            aria-hidden="true"
            className={cn(
              "shrink-0",
              iconSizes[size],
              isHighlighted ? "text-primary" : "text-muted-foreground"
            )}
          />
        </div>
        <p
          className={cn(
            "font-semibold tracking-tight text-foreground",
            size === "inline" ? "text-xs font-medium" : "text-sm",
            size === "lg" && "sm:text-base"
          )}
        >
          {title}
        </p>
        {description && (
          <p
            className={cn(
              "mt-1 leading-relaxed text-muted-foreground",
              size === "sm" ? "max-w-[260px] text-xs" : "max-w-xs text-xs",
              size === "lg" && "sm:text-sm"
            )}
          >
            {description}
          </p>
        )}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
          {primaryAction && <EmptyStateButton action={primaryAction} variant="default" />}
          {secondaryAction && <EmptyStateButton action={secondaryAction} variant="outline" />}
        </div>
      )}
    </div>
  );
}

type PageEmptyStateProps = Pick<EmptyStateProps, "primaryAction" | "secondaryAction"> &
  Required<Pick<EmptyStateProps, "title" | "description" | "icon">>;

export function PageEmptyState(props: PageEmptyStateProps) {
  return <EmptyState {...props} pageLevel size="lg" className="flex-1" />;
}
