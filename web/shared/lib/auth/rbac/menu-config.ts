import {
  BarChart3,
  Building2,
  CalendarDays,
  CheckSquare,
  FileText,
  Handshake,
  LayoutDashboard,
  Receipt,
  Settings,
  UserPlus,
  Users,
} from "lucide-react";
import { CRM_ROLES, type RoleKey } from "./roles";
import type { NavGroup, NavItem } from "./types";

export const navLibrary: Record<string, NavItem> = {
  dashboard: { title: "Dashboard", href: "/dashboard", icon: LayoutDashboard, exact: true },
  contacts: { title: "Contacts", href: "/contacts", icon: Users },
  companies: { title: "Companies", href: "/companies", icon: Building2 },
  leads: { title: "Leads", href: "/contacts?type=lead", icon: UserPlus },
  deals: { title: "Deals", href: "/deals", icon: Handshake },
  tasks: { title: "Tasks", href: "/tasks", icon: CheckSquare },
  calendar: { title: "Calendar", href: "/calendar", icon: CalendarDays },
  quotations: { title: "Quotations", href: "/quotations", icon: FileText },
  invoices: { title: "Invoices", href: "/invoices", icon: Receipt },
  reports: { title: "Reports", href: "/reports", icon: BarChart3 },
  settings: { title: "Settings", href: "/settings", icon: Settings },
};

export const CORE_NAVIGATION_GROUPS: NavGroup[] = [
  {
    label: "Core",
    items: [navLibrary.dashboard],
  },
  {
    label: "CRM",
    items: [
      navLibrary.contacts,
      navLibrary.companies,
      navLibrary.leads,
      navLibrary.deals,
      navLibrary.tasks,
      navLibrary.calendar,
    ],
  },
  {
    label: "Finance",
    items: [navLibrary.quotations, navLibrary.invoices],
  },
  {
    label: "Insights",
    items: [navLibrary.reports],
  },
  {
    label: "Workspace",
    items: [navLibrary.settings],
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
