"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";
import { NavAnimatedIcon } from "@/shared/components/sidebar/NavAnimatedIcon";
import { MOTION_EASINGS } from "@/shared/lib/motion";
import { type NavItem } from "@/shared/lib/auth/rbac";
import {
  type SidebarItemComponentProps,
  type SidebarThemeClasses,
} from "./sidebar.types";

function ExpandedNavLink({
  item,
  isActive,
  themeClasses,
  activeLayoutIdPrefix,
  isMobile,
}: SidebarItemComponentProps & { isMobile: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const [clickKey, setClickKey] = useState(0);
  const Icon = item.icon;
  const layoutSuffix = isMobile ? "MobileActive" : "Active";

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={() => setClickKey((c) => c + 1)}
      className="cursor-pointer"
    >
      <Link
        href={item.href || "#"}
        aria-current={isActive ? "page" : undefined}
        className={`w-full flex items-center gap-3 ${
          isMobile ? "px-3.5 py-2.5" : "px-3 py-2.5"
        } rounded-lg transition-all duration-150 text-[13.5px] leading-snug group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 ${
          isActive
            ? `${themeClasses.itemActiveText} font-semibold`
            : "text-sidebar-foreground/75 hover:text-sidebar-foreground hover:bg-primary/[0.06] font-medium"
        }`}
      >
        {isActive && (
          <>
            <motion.div
              layoutId={`${activeLayoutIdPrefix}${layoutSuffix}Bg`}
              transition={MOTION_EASINGS.springGlider}
              className={`absolute inset-0 rounded-lg ${themeClasses.itemActiveBg}`}
            />
            <motion.div
              layoutId={`${activeLayoutIdPrefix}${layoutSuffix}Pill`}
              transition={MOTION_EASINGS.springGlider}
              className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full z-10 ${themeClasses.activePill}`}
            />
          </>
        )}
        <NavAnimatedIcon
          icon={Icon}
          name={item.title}
          href={item.href}
          isActive={isActive}
          isHovered={isHovered}
          triggerAnimation={clickKey}
          size={18}
          className={`w-[18px] h-[18px] transition-colors shrink-0 z-10 ${
            isActive
              ? themeClasses.itemActiveText
              : "text-sidebar-foreground/50 group-hover:text-primary"
          }`}
        />
        <span className="truncate flex-1 tracking-[-0.005em] z-10">{item.title}</span>
      </Link>
    </div>
  );
}

export function MobileNavItem(props: SidebarItemComponentProps) {
  return <ExpandedNavLink {...props} isMobile />;
}

export function DesktopExpandedNavItem(props: SidebarItemComponentProps) {
  return <ExpandedNavLink {...props} isMobile={false} />;
}

function ExpandableNavGroupItem({
  item,
  isChildActive,
  themeClasses,
  isMobile,
}: {
  item: NavItem;
  isChildActive: (child: NavItem) => boolean;
  themeClasses: SidebarThemeClasses;
  isMobile: boolean;
}) {
  const isAnyChildActive = item.children?.some(isChildActive) ?? false;
  const [prevIsAnyChildActive, setPrevIsAnyChildActive] =
    useState(isAnyChildActive);
  const [isOpen, setIsOpen] = useState(isAnyChildActive);
  const [isHovered, setIsHovered] = useState(false);
  const [clickKey, setClickKey] = useState(0);
  const Icon = item.icon;

  if (isAnyChildActive !== prevIsAnyChildActive) {
    setPrevIsAnyChildActive(isAnyChildActive);
    if (isAnyChildActive) {
      setIsOpen(true);
    }
  }

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={() => {
          setClickKey((c) => c + 1);
          setIsOpen((prev) => !prev);
        }}
        className={`w-full flex items-center gap-3 ${
          isMobile ? "px-3.5 py-2.5" : "px-3 py-2.5"
        } rounded-lg transition-all duration-150 text-[13.5px] leading-snug group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 cursor-pointer ${
          isAnyChildActive
            ? "text-sidebar-foreground font-semibold"
            : "text-sidebar-foreground/75 hover:text-sidebar-foreground hover:bg-primary/[0.06] font-medium"
        }`}
      >
        <NavAnimatedIcon
          icon={Icon}
          name={item.title}
          href={item.href}
          isActive={isAnyChildActive}
          isHovered={isHovered}
          triggerAnimation={clickKey}
          size={18}
          className={`w-[18px] h-[18px] transition-colors shrink-0 z-10 ${
            isAnyChildActive
              ? "text-primary"
              : "text-sidebar-foreground/50 group-hover:text-primary"
          }`}
        />
        <span className="truncate flex-1 text-left z-10">{item.title}</span>
        <ChevronRight
          className={`w-3.5 h-3.5 text-sidebar-foreground/40 group-hover:text-primary transition-transform duration-200 shrink-0 z-10 ${
            isOpen ? "rotate-90" : "rotate-0"
          }`}
        />
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className={`overflow-hidden space-y-0.5 ${
              isMobile ? "mt-1 ml-4 pl-3" : "mt-0.5 ml-3 pl-3"
            } border-l border-sidebar-border/50`}
          >
            {item.children?.map((child) => {
              const active = isChildActive(child);
              const ChildIcon = child.icon;
              return (
                <Link
                  key={child.href || child.title}
                  href={child.href}
                  className={`w-full flex items-center gap-2.5 ${
                    isMobile
                      ? "px-3 py-2 text-[13px]"
                      : "px-2.5 py-1.5 text-[12.5px]"
                  } rounded-md transition-colors duration-150 group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    active
                      ? `${themeClasses.itemActiveText} font-semibold ${themeClasses.itemActiveBg}`
                      : "text-sidebar-foreground/70 hover:text-primary hover:bg-primary/10 font-medium"
                  }`}
                >
                  <ChildIcon
                    className={`${
                      isMobile ? "w-4 h-4" : "w-3.5 h-3.5"
                    } shrink-0 transition-colors ${
                      active
                        ? themeClasses.itemActiveText
                        : "text-sidebar-foreground/50 group-hover:text-primary"
                    }`}
                  />
                  <span className="truncate flex-1">{child.title}</span>
                  {active && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${themeClasses.activePill} shrink-0`}
                    />
                  )}
                </Link>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function MobileExpandableNavItem(props: {
  item: NavItem;
  isChildActive: (child: NavItem) => boolean;
  themeClasses: SidebarThemeClasses;
}) {
  return <ExpandableNavGroupItem {...props} isMobile />;
}

export function DesktopExpandedExpandableItem(props: {
  item: NavItem;
  isChildActive: (child: NavItem) => boolean;
  themeClasses: SidebarThemeClasses;
}) {
  return <ExpandableNavGroupItem {...props} isMobile={false} />;
}

function CollapsedNavLink({
  item,
  href,
  isActive,
  themeClasses,
  activeLayoutIdPrefix,
}: {
  item: NavItem;
  href: string;
  isActive: boolean;
  themeClasses: SidebarThemeClasses;
  activeLayoutIdPrefix: string;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [clickKey, setClickKey] = useState(0);
  const Icon = item.icon;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <div
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onClick={() => setClickKey((c) => c + 1)}
          className="cursor-pointer"
        >
          <Link
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={`flex flex-col items-center justify-center py-2 px-1 rounded-md transition-colors duration-150 group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 ${
              isActive
                ? `${themeClasses.itemActiveText} font-semibold`
                : "text-sidebar-foreground/60 hover:text-primary hover:bg-primary/10"
            }`}
          >
            {isActive && (
              <>
                <motion.div
                  layoutId={`${activeLayoutIdPrefix}CollapsedActiveBg`}
                  transition={MOTION_EASINGS.springGlider}
                  className={`absolute inset-0 rounded-md ${themeClasses.itemActiveCollapsedBg}`}
                />
                <motion.div
                  layoutId={`${activeLayoutIdPrefix}CollapsedActiveIndicator`}
                  transition={MOTION_EASINGS.springGlider}
                  className={`absolute -left-1.5 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full z-10 ${themeClasses.activePill}`}
                />
              </>
            )}
            <NavAnimatedIcon
              icon={Icon}
              name={item.title}
              href={item.href}
              isActive={isActive}
              isHovered={isHovered}
              triggerAnimation={clickKey}
              size={18}
              className={`w-[18px] h-[18px] shrink-0 transition-colors z-10 ${
                isActive
                  ? themeClasses.itemActiveText
                  : "text-sidebar-foreground/60 group-hover:text-primary"
              }`}
            />
            <span
              className={`text-[9.5px] leading-tight mt-1 text-center font-medium truncate max-w-[58px] z-10 transition-colors duration-150 ${
                isActive
                  ? `${themeClasses.itemActiveText} font-bold`
                  : "text-sidebar-foreground/70 group-hover:text-primary"
              }`}
            >
              {item.title}
            </span>
          </Link>
        </div>
      </TooltipTrigger>
      <TooltipContent
        side="right"
        sideOffset={14}
        className="rounded-lg px-3 py-1.5 font-semibold text-xs shadow-xl z-50"
      >
        {item.title}
      </TooltipContent>
    </Tooltip>
  );
}

export function DesktopCollapsedNavItem({
  item,
  isActive,
  themeClasses,
  activeLayoutIdPrefix,
}: SidebarItemComponentProps) {
  return (
    <CollapsedNavLink
      item={item}
      href={item.href || "#"}
      isActive={isActive}
      themeClasses={themeClasses}
      activeLayoutIdPrefix={activeLayoutIdPrefix}
    />
  );
}

export function DesktopCollapsedExpandableItem({
  item,
  isChildActive,
  themeClasses,
  activeLayoutIdPrefix,
}: {
  item: NavItem;
  isChildActive: (child: NavItem) => boolean;
  themeClasses: SidebarThemeClasses;
  activeLayoutIdPrefix: string;
}) {
  const isAnyChildActive = item.children?.some(isChildActive) ?? false;
  return (
    <CollapsedNavLink
      item={item}
      href={item.href || item.children?.[0]?.href || "#"}
      isActive={isAnyChildActive}
      themeClasses={themeClasses}
      activeLayoutIdPrefix={activeLayoutIdPrefix}
    />
  );
}
