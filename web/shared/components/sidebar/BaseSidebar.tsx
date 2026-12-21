"use client";

import React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronsUpDown } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/shared/ui/tooltip";
import { Button } from "@/shared/ui/button";
import { SimpluxeIcon } from "@/shared/ui/logo";
import { type NavItem, isNavRouteActive } from "@/shared/lib/auth/rbac";
import { useAutoFadeScrollbar } from "@/shared/hooks/use-auto-fade-scrollbar";
import {
  type BaseSidebarProps,
  type SidebarHeaderConfig,
  SIDEBAR_THEMES,
} from "./sidebar.types";
import {
  DesktopCollapsedExpandableItem,
  DesktopCollapsedNavItem,
  DesktopExpandedExpandableItem,
  DesktopExpandedNavItem,
  MobileExpandableNavItem,
  MobileNavItem,
} from "./SidebarNavItems";

export type { BaseSidebarProps, SidebarHeaderConfig };

export function BaseSidebarContent({
  groups,
  header,
  footer,
  collapsedFooter,
  isMobile = false,
  isCollapsed = false,
  onToggleCollapse,
  variant = "primary",
  activeLayoutIdPrefix = "sidebar",
}: BaseSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchString = searchParams?.toString();
  const currentUrl = searchString ? `${pathname}?${searchString}` : pathname;
  const collapsedState = isMobile ? false : isCollapsed;
  const { scrollbarProps } = useAutoFadeScrollbar(1000);

  // Flatten all navigation item hrefs including children for segment-aware longest-prefix resolution
  const allItemHrefs = React.useMemo(() => {
    return groups
      .flatMap((group) =>
        group.items.flatMap((item) => [
          item.href,
          ...(item.children?.map((c) => c.href) || []),
        ])
      )
      .filter(Boolean);
  }, [groups]);

  const themeClasses = SIDEBAR_THEMES[variant];

  const isItemActive = (item: NavItem) => {
    return isNavRouteActive(
      item.href,
      pathname,
      allItemHrefs,
      item.exact || item.match === "exact",
      currentUrl
    );
  };

  // Mobile drawer flush docked layout
  if (isMobile) {
    const BadgeIcon = header.badge?.icon;
    return (
      <div className="flex flex-col h-full relative overflow-hidden select-none bg-sidebar text-sidebar-foreground">
        {/* Header / Workspace info */}
        <div className="min-h-16 shrink-0 px-4 py-3 flex items-center border-b border-sidebar-border/60">
          <div className="flex items-center justify-between w-full gap-3 min-w-0 cursor-pointer group/ws">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`flex shrink-0 justify-center items-center rounded-lg w-9 h-9 border overflow-hidden transition-colors ${themeClasses.logoBox} ${themeClasses.logoBoxHover}`}>
                {header.logo || <SimpluxeIcon pixelSize={20} />}
              </div>
              <div className="overflow-hidden whitespace-nowrap min-w-0">
                <h1 className="text-sidebar-foreground font-bold text-sm tracking-tight leading-tight truncate max-w-[155px] capitalize">
                  {header.title}
                </h1>
                <div className="flex items-center mt-0.5 gap-1.5">
                  {header.badgeElement ? (
                    header.badgeElement
                  ) : header.badge ? (
                    <span className={`crm-type-overline px-1.5 py-0.5 rounded-sm inline-flex items-center gap-1 ${header.badge.className || themeClasses.badge}`}>
                      {BadgeIcon && <BadgeIcon className="w-2.5 h-2.5" />}
                      {header.badge.text}
                    </span>
                  ) : null}
                  {header.subtitle && (
                    <span className="text-muted-foreground crm-type-caption font-medium truncate max-w-[90px]">
                      {header.subtitle}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronsUpDown className="w-3.5 h-3.5 text-muted-foreground group-hover/ws:text-sidebar-foreground transition-colors shrink-0" />
          </div>
        </div>

        <TooltipProvider delayDuration={0}>
          <div className="flex-1 overflow-y-auto sidebar-scroll px-2.5 pt-3.5 pb-3" {...scrollbarProps}>
            {groups.map((group, groupIdx) => (
              <div key={group.label || groupIdx} className={groupIdx > 0 ? "mt-4" : ""}>
                {group.label && (
                  <div className="px-2.5 mb-1.5">
                    <h4 className="crm-type-caption font-semibold text-muted-foreground uppercase tracking-wider">
                      {group.label}
                    </h4>
                  </div>
                )}
                <nav className="space-y-0.5">
                  {group.items.map((item) => {
                    const hasChildren = item.children && item.children.length > 0;
                    if (hasChildren) {
                      return (
                        <MobileExpandableNavItem
                          key={item.href || item.title}
                          item={item}
                          isChildActive={isItemActive}
                          themeClasses={themeClasses}
                        />
                      );
                    }

                    return (
                      <MobileNavItem
                        key={item.href || item.title}
                        item={item}
                        isActive={isItemActive(item)}
                        themeClasses={themeClasses}
                        activeLayoutIdPrefix={activeLayoutIdPrefix}
                      />
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>
        </TooltipProvider>

        {footer && (
          <div className="mt-auto shrink-0 border-t border-border p-3">
            {footer}
          </div>
        )}
      </div>
    );
  }

  const BadgeIcon = header.badge?.icon;

  return (
    <div className="flex flex-col h-full w-full min-h-0 overflow-hidden">
      {/* ── Workspace / Brand Header ── */}
      <div className="relative shrink-0 min-h-16 flex items-center overflow-hidden border-b border-sidebar-border/60">
        {collapsedState ? (
          <TooltipProvider delayDuration={0}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  onClick={onToggleCollapse}
                  className="flex flex-col items-center justify-center w-full py-2.5 px-2 gap-1.5 cursor-pointer group/logo transition-colors"
                >
                  <div className={`flex shrink-0 justify-center items-center rounded-lg w-9 h-9 border overflow-hidden transition-colors ${themeClasses.logoBox} ${themeClasses.collapsedLogoBox}`}>
                    {header.logo || <SimpluxeIcon pixelSize={20} />}
                  </div>
                  <span className={`text-[9px] font-extrabold uppercase tracking-wider leading-none ${themeClasses.collapsedTag}`}>
                    {header.collapsedTag || "CRM"}
                  </span>
                </div>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                sideOffset={14}
                className="rounded-lg px-3 py-1.5 font-semibold text-xs shadow-xl z-50"
              >
                {header.title}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        ) : (
          <div className="flex items-center justify-between px-4 py-3 gap-2.5 w-full">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`flex shrink-0 justify-center items-center rounded-lg w-9 h-9 border overflow-hidden ${themeClasses.logoBox}`}>
                {header.logo || <SimpluxeIcon pixelSize={20} />}
              </div>
              <AnimatePresence mode="wait">
                <motion.div
                  key="ws-label"
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -6 }}
                  transition={{ duration: 0.15 }}
                  className="min-w-0"
                >
                  <h1 className="text-sidebar-foreground font-bold text-sm tracking-tight leading-tight truncate max-w-[136px] capitalize">
                    {header.title}
                  </h1>
                  <div className="flex items-center mt-0.5 gap-1.5 flex-wrap">
                    {header.badgeElement ? (
                      header.badgeElement
                    ) : header.badge ? (
                      <span className={`crm-type-overline px-1.5 py-0.5 rounded-sm inline-flex items-center gap-1 ${header.badge.className || themeClasses.badge}`}>
                        {BadgeIcon && <BadgeIcon className="w-2.5 h-2.5" />}
                        {header.badge.text}
                      </span>
                    ) : null}
                    {header.subtitle && (
                      <span className="text-muted-foreground crm-type-caption font-medium truncate">
                        {header.subtitle}
                      </span>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
            {/* Collapse Toggle */}
            {onToggleCollapse && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                onClick={onToggleCollapse}
                aria-label="Collapse Sidebar"
                className={`shrink-0 w-7 h-7 rounded-md transition-colors duration-150 cursor-pointer ${themeClasses.toggleBtn}`}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
            )}
          </div>
        )}
      </div>

      {/* ── Navigation Menu ── */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        <TooltipProvider delayDuration={0}>
          <div className={`flex-1 overflow-y-auto sidebar-scroll pt-3.5 pb-3 ${collapsedState ? "px-1.5" : "px-2.5"}`} {...scrollbarProps}>
            {groups.map((group, groupIdx) => (
              <div key={group.label || groupIdx} className={groupIdx > 0 ? "mt-4" : ""}>
                <AnimatePresence mode="wait">
                  {!collapsedState && group.label ? (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="px-2.5 mb-1.5"
                    >
                      <h4 className="crm-type-caption font-semibold text-muted-foreground uppercase tracking-wider">
                        {group.label}
                      </h4>
                    </motion.div>
                  ) : (
                    collapsedState && groupIdx > 0 && (
                      <div className="my-2 px-1.5">
                        <div className="h-px bg-border w-full" />
                      </div>
                    )
                  )}
                </AnimatePresence>

                <nav className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const hasChildren = item.children && item.children.length > 0;

                    if (collapsedState) {
                      if (hasChildren) {
                        return (
                          <div key={item.title}>
                            <DesktopCollapsedExpandableItem
                              item={item}
                              isChildActive={isItemActive}
                              themeClasses={themeClasses}
                              activeLayoutIdPrefix={activeLayoutIdPrefix}
                            />
                          </div>
                        );
                      }

                      const isActive = isItemActive(item);
                      return (
                        <div key={item.title}>
                          <DesktopCollapsedNavItem
                            item={item}
                            isActive={isActive}
                            themeClasses={themeClasses}
                            activeLayoutIdPrefix={activeLayoutIdPrefix}
                          />
                        </div>
                      );
                    }

                    if (hasChildren) {
                      return (
                        <div key={item.title}>
                          <DesktopExpandedExpandableItem
                            key={item.title}
                            item={item}
                            isChildActive={isItemActive}
                            themeClasses={themeClasses}
                          />
                        </div>
                      );
                    }

                    const isActive = isItemActive(item);
                    return (
                      <div key={item.title}>
                        <DesktopExpandedNavItem
                          item={item}
                          isActive={isActive}
                          themeClasses={themeClasses}
                          activeLayoutIdPrefix={activeLayoutIdPrefix}
                        />
                      </div>
                    );
                  })}
                </nav>
              </div>
            ))}
          </div>
        </TooltipProvider>
      </div>

      {/* ── Footer ── */}
      {(footer || collapsedFooter) && (
        <div
          className={`shrink-0 border-t border-border overflow-hidden ${
            collapsedState ? "p-1.5" : "p-2.5"
          }`}
        >
          {collapsedState ? (collapsedFooter || footer) : footer}
        </div>
      )}
    </div>
  );
}

export function BaseSidebar(props: BaseSidebarProps) {
  const { isCollapsed = false } = props;

  return (
    <motion.div
      initial={false}
      animate={{ width: isCollapsed ? 72 : 256 }}
      transition={{ duration: 0.25, ease: [0.4, 0, 0.2, 1] }}
      className={`hidden md:flex flex-col fixed top-0 left-0 bottom-0 h-dvh z-40 bg-sidebar text-sidebar-foreground border-r border-sidebar-border overflow-hidden select-none ${props.className || ""}`}
    >
      <BaseSidebarContent {...props} />
    </motion.div>
  );
}
