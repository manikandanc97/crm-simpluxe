"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { m } from "framer-motion";
import { Grip, X } from "lucide-react";
import { MOTION_EASINGS, motionTokens } from "@/shared/lib/motion";
import { isNavRouteActive } from "@/shared/lib/auth/rbac";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/shared/ui/sheet";
import { Button } from "@/shared/ui/button";
import { useRbacNavigationGroups } from "./sidebar";

const PRIMARY_BOTTOM_TAB_COUNT = 4;

type FlatNavItem = {
  icon: React.ComponentType<{ className?: string }>;
  href: string;
  label: string;
  groupLabel?: string;
  exact?: boolean;
  iconColorClass?: string;
  iconBgClass?: string;
  activeBgClass?: string;
  activeTextClass?: string;
  activePillClass?: string;
};

function PrimaryTabLink({
  item,
  isActive,
}: {
  item: FlatNavItem;
  isActive: boolean;
}) {
  const Icon = item.icon;

  return (
    <Link
      href={item.href}
      aria-current={isActive ? "page" : undefined}
      className="group relative flex h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-0.5 transition-colors duration-150 ease-out active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:transition-none motion-reduce:transform-none"
    >
      {isActive && (
        <m.span
          layoutId="mobile-nav-active-pill"
          className={`absolute -top-2 left-1/2 -translate-x-1/2 h-[3px] w-6 rounded-b-full ${item.activePillClass || "bg-primary"}`}
          initial={false}
          transition={MOTION_EASINGS.springGlider}
        />
      )}
      <span
        aria-hidden="true"
        className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 ${
          item.iconColorClass || ""
        } ${
          item.iconBgClass
            ? `${item.iconBgClass} ${isActive ? "ring-1 ring-current/20" : "group-hover:scale-105"}`
            : ""
        }`}
      >
        {isActive && (
          <m.span
            layoutId="mobile-nav-indicator"
            className={`absolute inset-0 rounded-xl ${item.activeBgClass || "bg-primary/10"}`}
            initial={false}
            transition={MOTION_EASINGS.springGlider}
          />
        )}
        <Icon
          className={`relative z-10 h-[18px] w-[18px] transition-colors duration-150 ${
            item.iconColorClass
              ? item.iconColorClass
              : isActive
                ? "text-primary"
                : "text-muted-foreground group-hover:text-foreground"
          } ${isActive ? "stroke-[2.15]" : "stroke-[1.75]"}`}
        />
      </span>
      <span
        className={`relative z-10 max-w-full truncate text-[11px] leading-none tracking-tight transition-colors duration-150 ${
          isActive
            ? `${item.activeTextClass || "text-primary"} font-semibold`
            : "font-medium text-muted-foreground group-hover:text-foreground"
        }`}
      >
        {item.label}
      </span>
    </Link>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const groups = useRbacNavigationGroups();
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const allItems = useMemo<FlatNavItem[]>(() => {
    return groups.flatMap((group) =>
      group.items.map((item) => ({
        icon: item.icon,
        href: item.href,
        label: item.title,
        groupLabel: group.label,
        exact: item.exact || item.match === "exact",
        iconColorClass: item.iconColorClass,
        iconBgClass: item.iconBgClass,
        activeBgClass: item.activeBgClass,
        activeTextClass: item.activeTextClass,
        activePillClass: item.activePillClass,
      }))
    );
  }, [groups]);

  const primaryItems = useMemo(
    () => allItems.slice(0, PRIMARY_BOTTOM_TAB_COUNT),
    [allItems]
  );

  const moreItems = useMemo(
    () => allItems.slice(PRIMARY_BOTTOM_TAB_COUNT),
    [allItems]
  );

  const allHrefs = useMemo(
    () => allItems.map((item) => item.href).filter(Boolean),
    [allItems]
  );

  const activeMoreItem = useMemo(
    () =>
      moreItems.find((item) =>
        isNavRouteActive(item.href, pathname, allHrefs, item.exact)
      ),
    [moreItems, pathname, allHrefs]
  );

  const hasMoreItems = moreItems.length > 0;
  const isMoreTabActive = isMoreOpen || Boolean(activeMoreItem);

  const leftItems = hasMoreItems ? primaryItems.slice(0, 2) : primaryItems;
  const rightItems = hasMoreItems ? primaryItems.slice(2, PRIMARY_BOTTOM_TAB_COUNT) : [];

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMoreOpen(false);
  }, [pathname]);

  const gridColsClass = hasMoreItems ? "grid-cols-5" : "grid-cols-4";

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-50 px-3 pt-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
    >
      <div
        className={`pointer-events-auto relative grid ${gridColsClass} h-16 items-center rounded-2xl border border-border/80 bg-card/95 px-1.5 backdrop-blur-xl shadow-elevated`}
      >
        {leftItems.map((item) => {
          const isActive =
            !isMoreOpen &&
            isNavRouteActive(item.href, pathname, allHrefs, item.exact);

          return (
            <PrimaryTabLink key={item.href} item={item} isActive={isActive} />
          );
        })}

        {hasMoreItems && (
          <Sheet open={isMoreOpen} onOpenChange={setIsMoreOpen}>
            <div className="relative flex flex-col items-center justify-center">
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label={isMoreOpen ? "Close navigation menu" : "More navigation menu"}
                  aria-expanded={isMoreOpen}
                  aria-haspopup="dialog"
                  className={`group relative -mt-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/20 shadow-elevated ring-4 ring-background transition-all duration-150 ease-out hover:brightness-95 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:transform-none cursor-pointer ${
                    activeMoreItem
                      ? `${activeMoreItem.activePillClass || "bg-primary"} text-white`
                      : "bg-primary text-primary-foreground"
                  }`}
                >
                  {isMoreOpen ? (
                    <X
                      aria-hidden="true"
                      className="h-5 w-5 stroke-[2.25] transition-transform duration-150"
                    />
                  ) : activeMoreItem ? (
                    (() => {
                      const ActiveIcon = activeMoreItem.icon;
                      return (
                        <ActiveIcon
                          aria-hidden="true"
                          className="h-[21px] w-[21px] stroke-[2.1] transition-transform duration-150 group-hover:scale-105"
                        />
                      );
                    })()
                  ) : (
                    <Grip
                      aria-hidden="true"
                      className="h-[22px] w-[22px] stroke-[2.3] transition-transform duration-150 group-hover:scale-105"
                    />
                  )}
                </button>
              </SheetTrigger>
              <span
                className={`mt-1 max-w-full truncate px-0.5 text-[11px] leading-none tracking-tight transition-colors duration-150 ${
                  isMoreTabActive
                    ? `${activeMoreItem?.activeTextClass || "text-primary"} font-semibold`
                    : "font-medium text-muted-foreground"
                }`}
              >
                {isMoreOpen ? "Close" : activeMoreItem ? activeMoreItem.label : "More"}
              </span>
            </div>

            <SheetContent
              side="bottom"
              showCloseButton={false}
              className="md:hidden gap-0 rounded-t-2xl border-t border-border/80 bg-card/98 backdrop-blur-xl px-3.5 pt-2 pb-[calc(0.875rem+env(safe-area-inset-bottom))] shadow-elevated"
            >
              {/* Drag Handle */}
              <div
                aria-hidden="true"
                className="mx-auto mb-2.5 h-1 w-8 rounded-full bg-muted-foreground/25"
              />

              {/* Header */}
              <div className="mb-3 flex items-center justify-between gap-2 px-0.5">
                <div className="min-w-0">
                  <SheetTitle className="text-sm font-bold leading-tight text-foreground">
                    More Modules
                  </SheetTitle>
                  <SheetDescription className="sr-only">
                    Quick access to all workspace tools
                  </SheetDescription>
                </div>
                <SheetClose asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 shrink-0 rounded-full bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                    aria-label="Close more menu"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </SheetClose>
              </div>

              {/* Compact Bento App Launcher Grid */}
              <div className="grid grid-cols-3 gap-2">
                {moreItems.map((item, index) => {
                  const Icon = item.icon;
                  const isActive = isNavRouteActive(
                    item.href,
                    pathname,
                    allHrefs,
                    item.exact
                  );

                  return (
                    <m.div
                      key={item.href}
                      initial={{ opacity: 0, y: 6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{
                        duration: motionTokens.duration.fast,
                        ease: motionTokens.easing.easeOut,
                        delay: Math.min(index * 0.02, 0.12),
                      }}
                    >
                      <Link
                        href={item.href}
                        onClick={() => setIsMoreOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={`group relative flex h-full min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-all duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 motion-reduce:transition-none motion-reduce:transform-none ${
                          isActive
                            ? `${item.activeBgClass || "bg-primary/10"} border-current/20 shadow-xs ${item.iconColorClass || "text-primary"}`
                            : "bg-muted/35 border-border/60 hover:bg-muted/65 hover:border-border"
                        }`}
                      >
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className={`absolute top-2 right-2 h-1.5 w-1.5 rounded-full ${
                              item.activePillClass || "bg-primary"
                            }`}
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className={`flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105 ${
                            item.iconBgClass || "bg-muted"
                          } ${item.iconColorClass || "text-foreground"} ${
                            isActive ? "ring-1 ring-current/20" : ""
                          }`}
                        >
                          <Icon
                            className={`h-[18px] w-[18px] ${
                              isActive ? "stroke-[2.15]" : "stroke-[1.85]"
                            }`}
                          />
                        </span>
                        <span
                          className={`block max-w-full truncate text-xs leading-tight ${
                            isActive
                              ? `${item.activeTextClass || "text-primary"} font-semibold`
                              : "text-foreground font-medium"
                          }`}
                        >
                          {item.label}
                        </span>
                      </Link>
                    </m.div>
                  );
                })}
              </div>
            </SheetContent>
          </Sheet>
        )}

        {rightItems.map((item) => {
          const isActive =
            !isMoreOpen &&
            isNavRouteActive(item.href, pathname, allHrefs, item.exact);

          return (
            <PrimaryTabLink key={item.href} item={item} isActive={isActive} />
          );
        })}
      </div>
    </nav>
  );
}
