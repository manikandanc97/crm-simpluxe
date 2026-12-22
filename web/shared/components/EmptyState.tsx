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
  inline: "gap-1 px-2 py-3",
  sm: "gap-2 px-4 py-5",
  default: "gap-3 px-4 py-8 sm:px-6",
  lg: "gap-3 px-4 py-10 sm:px-8 sm:py-12",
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
      <Button asChild size="sm" variant={buttonVariant}>
        <Link href={action.href}>{content}</Link>
      </Button>
    );
  }

  return (
    <Button type="button" size="sm" variant={buttonVariant} onClick={action.onClick} disabled={action.disabled}>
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
  return (
    <div className={cn("flex w-full min-w-0 flex-col items-center justify-center text-center", sizes[size], className)}>
      <div role="status" className="flex min-w-0 max-w-sm flex-col items-center gap-1">
        <Icon
          aria-hidden="true"
          className={cn(
            "mb-1 shrink-0 text-muted-foreground",
            size === "inline" ? "size-4" : "size-5",
            size === "lg" && "size-6",
            (pageLevel || variant === "onboarding") && "text-primary"
          )}
        />
        <p className={cn(pageLevel ? "font-medium text-foreground" : "font-semibold text-foreground", size === "inline" ? "text-xs" : "text-sm", size === "lg" && "sm:text-base")}>
          {title}
        </p>
        {description && <p className="text-xs leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2">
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
