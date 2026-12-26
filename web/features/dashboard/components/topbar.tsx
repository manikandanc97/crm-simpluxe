"use client";

import { useEffect, useRef } from "react";
import { useAuth } from "@/features/auth/components/auth-provider";
import GlobalSearch from "./GlobalSearch";
import NotificationPanel from "./NotificationPanel";
import ProfileMenu from "./ProfileMenu";
import { getInitials } from "@/shared/utils/formatters";

export default function Topbar() {
  const { user } = useAuth();
  const initials = getInitials(user?.name);
  const headerRef = useRef<HTMLElement>(null);

  // Measure actual header height → expose as --sa-header-h for crm-table-workspace-sticky
  useEffect(() => {
    if (!headerRef.current) return;
    let lastHeight = -1;
    const update = () => {
      const h = headerRef.current?.offsetHeight ?? 0;
      if (h !== lastHeight && h > 0) {
        lastHeight = h;
        document.documentElement.style.setProperty("--sa-header-h", `${h}px`);
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(headerRef.current);
    return () => ro.disconnect();
  }, []);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 w-full h-14 shrink-0 bg-background/95 backdrop-blur-md border-b border-border/60 text-sidebar-foreground px-4 sm:px-6 flex items-center"
    >
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-4">
        {/* Left: Search */}
        <div className="flex flex-1 min-w-0 items-center gap-2.5 max-w-full md:max-w-md">
          <GlobalSearch />
        </div>

        {/* Right: Notifications & Profile */}
        <div className="flex items-center gap-1.5 shrink-0">
          <NotificationPanel />
          <div className="h-4 w-px bg-border/80 mx-0.5 hidden sm:block" />
          <ProfileMenu user={user} initials={initials} />
        </div>
      </div>
    </header>
  );
}
