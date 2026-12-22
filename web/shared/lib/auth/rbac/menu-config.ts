import {
  BarChart3,
  CalendarDays,
  CheckSquare,
  FileText,
  FolderKanban,
  Handshake,
  LayoutDashboard,
  Receipt,
  Settings,
  Users,
} from "lucide-react";
import { CRM_ROLES, type RoleKey } from "./roles";
import type { NavGroup, NavItem } from "./types";

export const navLibrary: Record<string, NavItem> = {
  dashboard: { title: "Dashboard", href: "/", icon: LayoutDashboard, exact: true },
  contacts: { title: "Contacts", href: "/contacts", icon: Users },
  deals: { title: "Deals", href: "/deals", icon: Handshake },
  projects: { title: "Projects", href: "/projects", icon: FolderKanban },
  tasks: { title: "Tasks", href: "/tasks", icon: CheckSquare },
  calendar: { title: "Calendar", href: "/calendar", icon: CalendarDays },
  quotations: { title: "Quotations", href: "/quotations", icon: FileText },
  invoices: { title: "Invoices", href: "/invoices", icon: Receipt },
  reports: { title: "Reports", href: "/reports", icon: BarChart3 },
  settings: { title: "Settings", href: "/settings", icon: Settings },
};

export const CORE_NAVIGATION_GROUPS: NavGroup[] = [
  {
    items: [navLibrary.dashboard],
  },
  {
    label: "CRM",
    items: [navLibrary.contacts, navLibrary.deals],
  },
  {
    label: "Work Management",
    items: [navLibrary.projects, navLibrary.tasks, navLibrary.calendar],
  },
  {
    label: "Finance",
    items: [navLibrary.quotations, navLibrary.invoices],
  },
  {
    items: [navLibrary.reports, navLibrary.settings],
  },
];

export const roleMenuConfig: Record<RoleKey, NavGroup[]> = {
  [CRM_ROLES.SUPER_ADMIN]: CORE_NAVIGATION_GROUPS,
  [CRM_ROLES.ADMIN]: CORE_NAVIGATION_GROUPS,
  [CRM_ROLES.MANAGER]: CORE_NAVIGATION_GROUPS,
  [CRM_ROLES.SALES]: CORE_NAVIGATION_GROUPS,
  [CRM_ROLES.SUPPORT]: CORE_NAVIGATION_GROUPS,
  [CRM_ROLES.EMPLOYEE]: CORE_NAVIGATION_GROUPS,
};
