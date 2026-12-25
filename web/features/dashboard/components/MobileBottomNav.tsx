"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { m } from "framer-motion";
import { MOTION_EASINGS } from "@/shared/lib/motion";
import { CORE_NAVIGATION_GROUPS, isNavRouteActive } from "@/shared/lib/auth/rbac";

export function MobileBottomNav() {
  const pathname = usePathname();
  const navItems = CORE_NAVIGATION_GROUPS
    .flatMap((group) => group.items)
    .slice(0, 4)
    .map((item) => ({
      icon: item.icon,
      href: item.href,
      label: item.title,
      exact: item.exact || item.match === "exact",
      iconColorClass: item.iconColorClass,
      iconBgClass: item.iconBgClass,
      activeBgClass: item.activeBgClass,
      activeTextClass: item.activeTextClass,
      activePillClass: item.activePillClass,
    }));

  const allHrefs = navItems.map((item) => item.href).filter(Boolean);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-md border-t border-border pb-[env(safe-area-inset-bottom)] shadow-soft"
    >
      <div className="grid grid-cols-4 items-center px-2 py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isNavRouteActive(item.href, pathname, allHrefs, item.exact);

          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className="group relative flex flex-col items-center justify-center gap-1 min-h-11 rounded-xl transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 active:opacity-80"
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
                className={`relative flex h-9 w-9 items-center justify-center rounded-xl transition-transform duration-150 ${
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
                  className={`relative z-10 h-5 w-5 transition-colors duration-150 ${
                    item.iconColorClass
                      ? item.iconColorClass
                      : isActive
                        ? "text-primary"
                        : "text-muted-foreground group-hover:text-foreground"
                  } ${isActive ? "stroke-[2.1]" : "stroke-[1.75]"}`}
                />
              </span>
              <span
                className={`text-[11px] leading-none tracking-normal truncate max-w-full px-1 transition-colors duration-150 ${
                  isActive
                    ? `${item.activeTextClass || "text-primary"} font-semibold`
                    : "text-muted-foreground font-medium group-hover:text-foreground"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}












