"use client";

import { useState, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useAuth } from "@/features/auth/components/auth-provider";
import { Bell, Menu } from "lucide-react";
import { AppIcon } from "@/shared/components/icons/app-icon";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/shared/ui/sheet";
import { SidebarContent } from "./sidebar";
import { Button } from "@/shared/ui/button";
import GlobalSearch from "./GlobalSearch";
import { getInitials } from "@/shared/utils/formatters";

const NotificationPanel = dynamic(() => import("./NotificationPanel"), {
  ssr: false,
  loading: () => (
    <Button
      variant="ghost"
      size="icon"
      className="relative flex items-center justify-center size-9 rounded-xl border border-amber-500/25 bg-amber-500/10 text-amber-600 shadow-xs"
      aria-label="Notifications"
      disabled
    >
      <AppIcon icon={Bell} name="notifications" size={17} />
    </Button>
  ),
});

const ProfileMenu = dynamic(() => import("./ProfileMenu"), {
  ssr: false,
  loading: () => (
    <div className="p-0.5 rounded-lg" aria-hidden="true">
      <div className="size-8 rounded-lg bg-muted/60 animate-pulse border border-border/50" />
    </div>
  ),
});

export default function Topbar() {
  const { user } = useAuth();
  const initials = getInitials(user?.name);
  const pathname = usePathname();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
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

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMobileMenuOpen(false);
  }, [pathname]);

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 w-full h-14 shrink-0 bg-background/95 backdrop-blur-md border-b border-border/60 text-sidebar-foreground px-4 sm:px-6 flex items-center"
    >
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-4">
        {/* Left: Mobile Nav Drawer & Search */}
        <div className="flex flex-1 min-w-0 items-center gap-2.5 max-w-full md:max-w-md">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="md:hidden shrink-0 size-9 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground"
              >
                <AppIcon icon={Menu} name="menu" size={18} />
                <span className="sr-only">Toggle menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-64 bg-sidebar border-r border-sidebar-border/70 [&>button]:hidden">
              <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
              <SidebarContent isMobile={true} />
            </SheetContent>
          </Sheet>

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
