"use client";

import React from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { TooltipProvider } from "@/shared/ui/tooltip";
import { SimpluxeIcon } from "@/shared/ui/logo";
import { type NavItem, isNavRouteActive } from "@/shared/lib/auth/rbac";
import { useAutoFadeScrollbar } from "@/shared/hooks/use-auto-fade-scrollbar";
import {
  type BaseSidebarProps,
  type SidebarHeaderConfig,
  SIDEBAR_THEMES,
} from "./sidebar.types";
import {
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
  isMobile = false,
  variant = "primary",
  activeLayoutIdPrefix = "sidebar",
}: BaseSidebarProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchString = searchParams?.toString();
  const currentUrl = searchString ? `${pathname}?${searchString}` : pathname;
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

  const BadgeIcon = header.badge?.icon;

  return (
    <div className="flex flex-col h-full w-full min-h-0 overflow-hidden bg-sidebar text-sidebar-foreground select-none">
      {/* ── Workspace / Brand Header ── */}
      <div className="shrink-0 min-h-[72px] px-4 py-3.5 flex items-center">
        <div className="flex items-center gap-3.5 w-full min-w-0">
          <div
            className={`flex shrink-0 justify-center items-center rounded-xl w-10 h-10 border overflow-hidden transition-colors ${themeClasses.logoBox}`}
          >
            {header.logo || <SimpluxeIcon pixelSize={20} />}
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-sidebar-foreground font-semibold text-[14.5px] tracking-[-0.015em] leading-tight truncate capitalize">
              {header.title}
            </h1>
            <div className="flex items-center mt-0.5 gap-1.5 flex-wrap">
              {header.badgeElement ? (
                header.badgeElement
              ) : header.badge ? (
                <span
                  className={`crm-type-overline px-1.5 py-0.5 rounded-sm inline-flex items-center gap-1 ${
                    header.badge.className || themeClasses.badge
                  }`}
                >
                  {BadgeIcon && <BadgeIcon className="w-2.5 h-2.5" />}
                  {header.badge.text}
                </span>
              ) : null}
              {header.subtitle && (
                <span className="text-muted-foreground text-[11.5px] font-medium leading-none truncate">
                  {header.subtitle}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Navigation Menu ── */}
      <div className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
        <TooltipProvider delayDuration={0}>
          <div
            className="flex-1 overflow-y-auto sidebar-scroll px-3.5 py-5"
            {...scrollbarProps}
          >
            {groups.map((group, groupIdx) => (
              <div
                key={group.label || groupIdx}
                className={groupIdx > 0 ? "mt-6" : ""}
              >
                {group.label && (
                  <div className="px-3 mb-2">
                    <h4 className="text-[10.5px] font-semibold text-muted-foreground/75 uppercase tracking-[0.09em] leading-none">
                      {group.label}
                    </h4>
                  </div>
                )}

                <nav className="flex flex-col gap-1">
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
            ))}
          </div>
        </TooltipProvider>
      </div>

      {/* ── Footer ── */}
      {footer && (
        <div className="shrink-0 border-t border-sidebar-border/70 p-3.5 overflow-hidden">
          {footer}
        </div>
      )}
    </div>
  );
}

export function BaseSidebar(props: BaseSidebarProps) {
  return (
    <aside
      className={`hidden md:flex flex-col fixed top-0 left-0 bottom-0 h-dvh w-64 z-40 bg-sidebar text-sidebar-foreground border-r border-sidebar-border/80 overflow-hidden select-none ${
        props.className || ""
      }`}
    >
      <BaseSidebarContent {...props} />
    </aside>
  );
}
