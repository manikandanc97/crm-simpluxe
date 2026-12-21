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
import CurrencySwitcher from "./CurrencySwitcher";
import ThemeToggle from "./ThemeToggle";
import { getInitials } from "@/shared/utils/formatters";

const NotificationPanel = dynamic(() => import("./NotificationPanel"), {
  ssr: false,
  loading: () => (
    <Button
      variant="ghost"
      size="icon"
      className="relative flex items-center justify-center w-10 h-10 rounded-xl border border-transparent text-sidebar-foreground/70"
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
    <div className="p-0.5 rounded-xl" aria-hidden="true">
      <div className="rounded-xl w-[36px] h-[36px] bg-muted/60 animate-pulse border border-border/50" />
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
      className="sticky top-0 z-30 w-full h-[72px] shrink-0 bg-background/85 backdrop-blur-md text-sidebar-foreground px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-6"
    >
      {/* Left: Mobile Nav Drawer & Search */}
      <div className="flex flex-1 items-center gap-3 max-w-full md:max-w-[460px]">
        <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="md:hidden shrink-0 w-10 h-10 rounded-xl hover:bg-muted/60 text-sidebar-foreground/75 cursor-pointer">
              <AppIcon icon={Menu} name="menu" size={18} />
              <span className="sr-only">Toggle menu</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="p-0 w-[270px] bg-sidebar border-r-0 [&>button]:hidden">
            <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
            <SidebarContent isMobile={true} />
          </SheetContent>
        </Sheet>

        <GlobalSearch />
      </div>

      {/* Right: Utilities, Profile */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <div className="flex items-center gap-1 sm:gap-1.5">
          <ThemeToggle />
          <CurrencySwitcher />
          <NotificationPanel />
        </div>

        <div className="h-6 w-px bg-border/70 mx-1 sm:mx-1.5 hidden sm:block" />

        <ProfileMenu user={user} initials={initials} />
      </div>
    </header>
  );
}
