"use client";

import React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from "@/shared/ui/tooltip";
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
  const { scrollbarProps } = useAutoFadeScrollbar(1000);
  const collapsed = !isMobile && isCollapsed;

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

  return (
    <div className="flex flex-col h-full w-full min-h-0 overflow-hidden bg-sidebar text-sidebar-foreground select-none">
      {/* ── Workspace / Brand Header ── */}
      <div
        className={`shrink-0 h-14 border-b border-sidebar-border/60 flex items-center ${
          collapsed ? "justify-center px-2" : "px-3.5"
        }`}
      >
        <div className={`flex items-center min-w-0 ${collapsed ? "justify-center" : "gap-2.5 w-full"}`}>
          <div
            className={`flex shrink-0 justify-center items-center rounded-lg w-8 h-8 border overflow-hidden transition-colors ${themeClasses.logoBox}`}
          >
            {header.logo || <SimpluxeIcon pixelSize={18} />}
          </div>
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-foreground font-semibold text-sm tracking-[-0.01em] leading-tight truncate">
                {header.title}
              </p>
              {header.subtitle && (
                <p className="text-muted-foreground text-[11px] font-medium leading-tight truncate">
                  {header.subtitle}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Navigation Menu ── */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        <TooltipProvider delayDuration={0}>
          <div
            className={`flex-1 overflow-y-auto sidebar-scroll py-4 ${
              collapsed ? "px-2" : "px-3"
            }`}
            {...scrollbarProps}
          >
            {groups.map((group, groupIdx) => {
              const showDivider = groupIdx > 0 && !group.label;
              return (
                <div
                  key={group.label || groupIdx}
                  className={
                    groupIdx > 0
                      ? showDivider || collapsed
                        ? "mt-4 pt-4 border-t border-sidebar-border/60"
                        : "mt-5"
                      : ""
                  }
                >
                  {group.label && !collapsed && (
                    <div className="px-2.5 mb-2">
                      <p className="text-[11px] font-medium text-muted-foreground/80 uppercase tracking-[0.06em] leading-none">
                        {group.label}
                      </p>
                    </div>
                  )}

                  <nav
                    aria-label={group.label || "Sidebar navigation"}
                    className="flex flex-col gap-1"
                  >
                    {group.items.map((item) => {
                      const hasChildren = item.children && item.children.length > 0;

                      if (isMobile) {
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
                      }

                      if (collapsed) {
                        if (hasChildren) {
                          return (
                            <DesktopCollapsedExpandableItem
                              key={item.title}
                              item={item}
                              isChildActive={isItemActive}
                              themeClasses={themeClasses}
                              activeLayoutIdPrefix={activeLayoutIdPrefix}
                            />
                          );
                        }

                        return (
                          <DesktopCollapsedNavItem
                            key={item.title}
                            item={item}
                            isActive={isItemActive(item)}
                            themeClasses={themeClasses}
                            activeLayoutIdPrefix={activeLayoutIdPrefix}
                          />
                        );
                      }

                      if (hasChildren) {
                        return (
                          <DesktopExpandedExpandableItem
                            key={item.title}
                            item={item}
                            isChildActive={isItemActive}
                            themeClasses={themeClasses}
                          />
                        );
                      }

                      return (
                        <DesktopExpandedNavItem
                          key={item.title}
                          item={item}
                          isActive={isItemActive(item)}
                          themeClasses={themeClasses}
                          activeLayoutIdPrefix={activeLayoutIdPrefix}
                        />
                      );
                    })}
                  </nav>
                </div>
              );
            })}
          </div>
        </TooltipProvider>
      </div>

      {/* ── Footer / Collapse Toggle ── */}
      {(footer || collapsedFooter || (!isMobile && onToggleCollapse)) && (
        <div className="shrink-0 border-t border-sidebar-border/60 p-2.5 overflow-hidden">
          {collapsed ? collapsedFooter : footer}
          {!isMobile && onToggleCollapse && (
            <TooltipProvider delayDuration={0}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    className={`w-full flex items-center ${
                      collapsed ? "justify-center" : "gap-2 px-2.5"
                    } h-8 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors cursor-pointer`}
                  >
                    {collapsed ? (
                      <PanelLeftOpen className="w-4 h-4 shrink-0" />
                    ) : (
                      <>
                        <PanelLeftClose className="w-4 h-4 shrink-0" />
                        <span>Collapse</span>
                      </>
                    )}
                  </button>
                </TooltipTrigger>
                {collapsed && (
                  <TooltipContent side="right" sideOffset={10} className="text-xs font-medium">
                    Expand sidebar
                  </TooltipContent>
                )}
              </Tooltip>
            </TooltipProvider>
          )}
        </div>
      )}
    </div>
  );
}

export function BaseSidebar(props: BaseSidebarProps) {
  const widthClass = props.isCollapsed ? "w-[68px]" : "w-64";
  return (
    <aside
      className={`hidden md:flex flex-col fixed top-0 left-0 bottom-0 h-dvh ${widthClass} z-40 bg-sidebar text-sidebar-foreground border-r border-sidebar-border/70 overflow-hidden select-none transition-[width] duration-200 ease-out ${
        props.className || ""
      }`}
    >
      <BaseSidebarContent {...props} />
    </aside>
  );
}
