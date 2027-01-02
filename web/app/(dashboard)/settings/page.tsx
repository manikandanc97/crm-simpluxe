"use client";

import React, { useState, useEffect } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter } from "next/navigation";
import SettingsHeader from "@/features/settings/components/SettingsHeader";
import {
  WorkspaceSettingsSkeleton,
  SecuritySettingsSkeleton,
  DemoSettingsSkeleton,
  NotificationSettingsSkeleton,
  CRMSettingsSkeleton,
  BackupSettingsSkeleton,
} from "@/features/settings/components/SettingsSkeletons";

const ProfileSettings = dynamic(
  () => import("@/features/settings/components/ProfileSettings"),
  { loading: () => <WorkspaceSettingsSkeleton /> }
);
const NotificationsSettings = dynamic(
  () => import("@/features/settings/components/NotificationsSettings"),
  { loading: () => <NotificationSettingsSkeleton /> }
);
const WorkspaceSettings = dynamic(
  () => import("@/features/settings/components/WorkspaceSettings"),
  { loading: () => <WorkspaceSettingsSkeleton /> }
);
const CRMSettings = dynamic(
  () => import("@/features/settings/components/CRMSettings"),
  { loading: () => <CRMSettingsSkeleton /> }
);
const SecuritySettings = dynamic(
  () => import("@/features/settings/components/SecuritySettings"),
  { loading: () => <SecuritySettingsSkeleton /> }
);
const DemoManagementSettings = dynamic(
  () => import("@/features/settings/components/DemoManagementSettings"),
  { loading: () => <DemoSettingsSkeleton /> }
);
const BackupSettings = dynamic(
  () => import("@/features/settings/components/BackupSettings"),
  { loading: () => <BackupSettingsSkeleton /> }
);

import { m, AnimatePresence } from "framer-motion";
import { CRMPageContainer } from "@/shared/components/crm/CRMPageContainer";
import { useAuth } from "@/features/auth/components/auth-provider";
import {
  resolveCanonicalSectionId,
  isSectionAuthorized,
  getAuthorizedSettingsNav,
} from "@/features/settings/constants/settings-nav-config";

const SettingsPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, access, isInitializing } = useAuth();

  const isSuperAdmin =
    user?.role?.toUpperCase() === "SUPER_ADMIN" ||
    user?.role?.toUpperCase() === "SUPERADMIN" ||
    user?.isSuperAdmin === true;
  const canManageDemoAccount = user?.canManageDemoAccount === true;

  const rawSectionParam = searchParams.get("section");
  const canonicalInitial = resolveCanonicalSectionId(rawSectionParam);

  const [activeSection, setActiveSection] = useState<string>(
    canonicalInitial.endsWith("_redirect") ? "profile" : canonicalInitial
  );

  // Handle backward-compatibility redirects for migrated contextual settings
  useEffect(() => {
    if (!rawSectionParam) return;
    const resolved = resolveCanonicalSectionId(rawSectionParam);
    if (resolved === "invoicing_redirect") {
      router.replace("/settings?section=crm&module=invoices");
    } else if (resolved === "preferences_redirect") {
      router.replace("/settings?section=profile");
    } else if (resolved === "pipelines_redirect") {
      router.replace("/settings?section=crm&module=deals&panel=pipelines");
    } else if (resolved === "lead_sources_redirect") {
      router.replace("/settings?section=crm&module=leads&panel=sources");
    } else if (resolved === "sales_preferences_redirect") {
      router.replace("/settings?section=crm&module=deals&panel=probability");
    } else if (resolved === "revenue_targets_redirect") {
      router.replace("/settings?section=crm&module=revenue-targets");
    }
  }, [rawSectionParam, router]);

  // Sync state if URL query changes externally
  const [prevRawSection, setPrevRawSection] = useState(rawSectionParam);
  if (rawSectionParam !== prevRawSection) {
    setPrevRawSection(rawSectionParam);
    if (rawSectionParam) {
      const canonical = resolveCanonicalSectionId(rawSectionParam);
      if (!canonical.endsWith("_redirect") && canonical !== activeSection) {
        setActiveSection(canonical);
      }
    } else if (activeSection !== "profile") {
      setActiveSection("profile");
    }
  }

  // Validate permission and fallback to first permitted section if unauthorized
  const authorized = isSectionAuthorized(
    activeSection,
    user?.role,
    access?.permissions || [],
    isSuperAdmin,
    canManageDemoAccount
  );

  useEffect(() => {
    if (isInitializing) return;

    if (!authorized) {
      const authorizedNav = getAuthorizedSettingsNav(
        user?.role,
        access?.permissions || [],
        isSuperAdmin,
        canManageDemoAccount
      );
      const fallbackSection = authorizedNav[0]?.items[0]?.id || "profile";
      const newUrl = fallbackSection === "profile" ? "/settings" : `/settings?section=${fallbackSection}`;
      router.replace(newUrl);
    }
  }, [authorized, user?.role, access?.permissions, isSuperAdmin, canManageDemoAccount, isInitializing, router]);

  // Sync with browser back/forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const s = params.get("section");
      const canonical = resolveCanonicalSectionId(s);
      if (!canonical.endsWith("_redirect")) {
        setActiveSection(canonical);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const renderSection = () => {
    switch (activeSection) {
      case "profile":
        return <ProfileSettings />;
      case "notifications":
        return <NotificationsSettings />;
      case "general":
        return <WorkspaceSettings />;
      case "crm":
        return <CRMSettings />;
      case "backup":
        return <BackupSettings />;
      case "security-privacy":
        return <SecuritySettings />;
      case "demo-management":
        return canManageDemoAccount ? <DemoManagementSettings /> : <ProfileSettings />;
      default:
        return <ProfileSettings />;
    }
  };

  const contentRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [activeSection]);

  const authorizedNav = getAuthorizedSettingsNav(
    user?.role,
    access?.permissions || [],
    isSuperAdmin,
    canManageDemoAccount
  );
  const navItems = authorizedNav.flatMap((category) => category.items);

  const handleSelectSection = (sectionId: string) => {
    setActiveSection(sectionId);
    const newUrl = sectionId === "profile" ? "/settings" : `/settings?section=${sectionId}`;
    router.push(newUrl, { scroll: false });
  };

  return (
    <CRMPageContainer>
      <div className="shrink-0 space-y-4">
        <SettingsHeader activeSection={activeSection} />

        {navItems.length > 1 && (
          <nav
            aria-label="Settings sections"
            className="flex items-center gap-1 border-b border-border overflow-x-auto no-scrollbar"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSection(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative flex items-center gap-2 px-3 py-2 text-[13px] whitespace-nowrap transition-colors border-b-2 -mb-px cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-t-md ${
                    isActive
                      ? "border-primary text-foreground font-medium"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:border-border"
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      <div ref={contentRef} className="w-full sidebar-scroll">
        <AnimatePresence mode="wait" initial={false}>
          <m.div
            key={activeSection}
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -5 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="flex flex-col"
          >
            {renderSection()}
          </m.div>
        </AnimatePresence>
      </div>
    </CRMPageContainer>
  );
};

export default SettingsPage;
