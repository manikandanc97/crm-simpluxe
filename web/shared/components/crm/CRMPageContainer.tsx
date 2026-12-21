import { cn } from "@/shared/lib/utils";
import { crmLayout } from "@/shared/lib/design-system";

interface CRMPageContainerProps {
  children: React.ReactNode;
  className?: string;
  maxWidth?: string;
  fullHeight?: boolean;
  /**
   * When true, uses lightweight CSS fade-in without transforms so sticky elements work cleanly.
   */
  twoStageScroll?: boolean;
}

export const CRMPageContainer = ({
  children,
  className,
  maxWidth = "max-w-none",
  fullHeight = false,
  twoStageScroll = false,
}: CRMPageContainerProps) => {
  const isFullHeight = fullHeight || twoStageScroll;
  const baseClass = cn(
    crmLayout.pageShell,
    isFullHeight
      ? "flex-1 min-h-0 md:h-[calc(100dvh-var(--sa-header-h,56px))] md:min-h-[540px] md:max-h-[calc(100dvh-var(--sa-header-h,56px))]"
      : "min-h-full shrink-0",
    maxWidth,
    className
  );

  if (twoStageScroll) {
    return (
      <div className={cn(baseClass, "animate-in fade-in duration-300")}>
        {children}
      </div>
    );
  }

  return (
    <div className={cn(baseClass, "animate-in fade-in slide-in-from-bottom-2 duration-300")}>
      {children}
    </div>
  );
};








