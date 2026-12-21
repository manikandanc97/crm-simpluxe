"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { m } from "framer-motion";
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
    }));

  const allHrefs = navItems.map((item) => item.href).filter(Boolean);

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-card/95 backdrop-blur-md border-t border-border pb-safe"
    >
      <div className="flex items-center justify-around px-2 py-1.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = isNavRouteActive(item.href, pathname, allHrefs, item.exact);

          return (
            <Link
              key={item.label}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className="relative flex flex-col items-center justify-center py-1.5 px-3 min-w-16 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-lg"
            >
              <div className="relative">
                <Icon
                  className={`w-5 h-5 transition-colors duration-150 ${
                    isActive ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                {isActive && (
                  <m.div
                    layoutId="mobile-nav-indicator"
                    className="absolute -inset-1.5 bg-primary/[0.08] rounded-lg -z-10"
                    initial={false}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  />
                )}
              </div>
              <span
                className={`text-[10px] mt-1 font-medium transition-colors duration-150 ${
                  isActive ? "text-primary font-semibold" : "text-muted-foreground"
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












