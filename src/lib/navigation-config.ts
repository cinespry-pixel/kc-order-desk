import type { ShellNavCounts } from "@/lib/data-repository";
import type { WorkspaceId } from "@/components/display-preferences-provider";
import type { UserRole } from "@/lib/types";

export type PrimaryWorkspaceId = WorkspaceId;

export interface WorkspaceDefinition {
  id: PrimaryWorkspaceId;
  label: string;
  shortLabel: string;
  description: string;
  defaultHref: string;
  creativeDefaultHref?: string;
  roles: UserRole[];
  hotkey: string;
  countKeys?: Array<keyof ShellNavCounts>;
}

export interface SecondaryNavItem {
  label: string;
  href: string;
  group: string;
  workspace: PrimaryWorkspaceId;
  roles: UserRole[];
  description?: string;
  iconName: string;
  iconTileClass: string;
  countKey?: keyof ShellNavCounts;
  tone?: "accent" | "crimson" | "amber" | "neutral";
  channelAccent?: "whatsapp" | "instagram" | "social" | "email" | "sms" | "voice";
  keywords?: string[];
}

export interface QuickCreateOption {
  id: string;
  label: string;
  description: string;
  href: string;
  iconName: string;
  roles: UserRole[];
}

export const ALL_OPS: UserRole[] = [
  "managing_director",
  "team_lead",
  "ecommerce_manager",
  "staff",
];
export const ALL_MGMT: UserRole[] = [
  "managing_director",
  "team_lead",
  "ecommerce_manager",
];
export const ALL_TEAM: UserRole[] = [
  "managing_director",
  "team_lead",
  "ecommerce_manager",
  "staff",
  "creative_staff",
];

export const PRIMARY_WORKSPACES: WorkspaceDefinition[] = [
  {
    id: "order_desk",
    label: "K. Chinnadurai & Co. Operations",
    shortLabel: "Operations",
    description: "Unified Shopify orders, India Post dispatch, reports & staff audit",
    defaultHref: "/",
    roles: ALL_TEAM,
    hotkey: "Alt+1",
    countKeys: ["unfulfilledOrders", "overdueOrders"],
  },
];

/** Exact Section 12 Navigation Structure — NO order assignment pages. */
export const SECONDARY_NAV_ITEMS: SecondaryNavItem[] = [
  {
    label: "Overview",
    href: "/",
    group: "Overview",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "LayoutDashboard",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Process Orders",
    href: "/process",
    group: "Overview",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "Sparkles",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Needs Attention",
    href: "/orders/attention",
    group: "Overview",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "Clock",
    iconTileClass: "text-rose-600",
  },
  {
    label: "Dispatch Station",
    href: "/shipments/dispatch-station",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "Truck",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "My Activity",
    href: "/my-activity",
    group: "Overview",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "History",
    iconTileClass: "text-slate-600",
  },
  // Orders
  {
    label: "All Orders",
    href: "/orders",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "ListOrdered",
    iconTileClass: "text-blue-600",
    countKey: "pendingOrders",
    tone: "neutral",
  },
  {
    label: "New Orders",
    href: "/orders/new",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Sparkles",
    iconTileClass: "text-sky-600",
  },
  {
    label: "Ready to Pack",
    href: "/orders/ready-to-pack",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "PackageCheck",
    iconTileClass: "text-violet-600",
  },
  {
    label: "Packing",
    href: "/orders/packing",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Box",
    iconTileClass: "text-amber-600",
  },
  {
    label: "Ready to Dispatch",
    href: "/orders/ready-to-dispatch",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Send",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Payment Pending",
    href: "/orders/payment-pending",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "CreditCard",
    iconTileClass: "text-orange-600",
  },
  {
    label: "Overdue",
    href: "/orders/overdue",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Clock",
    iconTileClass: "text-rose-600",
    countKey: "overdueOrders",
    tone: "crimson",
  },
  {
    label: "On Hold",
    href: "/orders/on-hold",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "PauseCircle",
    iconTileClass: "text-slate-600",
    countKey: "onHoldOrders",
    tone: "neutral",
  },
  // Shipments
  {
    label: "India Post Dispatch",
    href: "/integrations/indiapost",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Truck",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Shipment Tracking",
    href: "/shipments/tracking",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "MapPin",
    iconTileClass: "text-blue-600",
  },
  {
    label: "Bulk Dispatch",
    href: "/shipments/bulk",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Layers",
    iconTileClass: "text-indigo-600",
  },
  {
    label: "Shipping Labels",
    href: "/shipments/labels",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Printer",
    iconTileClass: "text-slate-600",
  },
  {
    label: "Dispatch Manifest",
    href: "/shipments/manifest",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "FileText",
    iconTileClass: "text-emerald-600",
  },
  {
    label: "Returns",
    href: "/shipments/returns",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "RotateCcw",
    iconTileClass: "text-rose-600",
  },
  {
    label: "Unified CRM Inbox",
    href: "/crm/inbox",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "Send",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Command Center",
    href: "/crm/command",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Activity",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Team Accountability",
    href: "/crm/accountability",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Users",
    iconTileClass: "text-emerald-600",
  },
  {
    label: "KC AI Automation",
    href: "/integrations/chatty",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Sparkles",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Live Inbox",
    href: "/marketing/inbox",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Send",
    iconTileClass: "text-emerald-600",
  },
  {
    label: "Flow Builder",
    href: "/marketing/journeys",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Layers",
    iconTileClass: "text-violet-600",
  },
  {
    label: "WhatsApp Studio",
    href: "/marketing/whatsapp",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Activity",
    iconTileClass: "text-emerald-600",
  },
  {
    label: "Audience & Leads",
    href: "/marketing/audience",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Users",
    iconTileClass: "text-blue-600",
  },
  {
    label: "Automation Reports",
    href: "/marketing/reports",
    group: "WhatsApp Automation",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "BarChart3",
    iconTileClass: "text-slate-600",
  },
  // Reports
  {
    label: "Order Reports",
    href: "/reports/orders",
    group: "Reports",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "BarChart3",
    iconTileClass: "text-blue-600",
  },
  {
    label: "Dispatch Reports",
    href: "/reports/dispatch",
    group: "Reports",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "TrendingUp",
    iconTileClass: "text-emerald-600",
  },
  {
    label: "Staff Performance",
    href: "/reports/staff",
    group: "Reports",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Users",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Activity Logs",
    href: "/activity",
    group: "Reports",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "History",
    iconTileClass: "text-slate-600",
  },
  // Administration
  {
    label: "Staff Accounts",
    href: "/admin/staff",
    group: "Administration",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "UserCog",
    iconTileClass: "text-indigo-600",
  },
  {
    label: "Shopify Integration",
    href: "/integrations/shopify",
    group: "Administration",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "ShoppingBag",
    iconTileClass: "text-emerald-600",
  },
  {
    label: "India Post Integration",
    href: "/integrations/indiapost?tab=config",
    group: "Administration",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Plug",
    iconTileClass: "text-[#F80088]",
  },
  {
    label: "Settings",
    href: "/settings",
    group: "Administration",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Settings",
    iconTileClass: "text-slate-600",
  },
  {
    label: "System Health",
    href: "/admin/health",
    group: "Administration",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Activity",
    iconTileClass: "text-emerald-600",
  },
];

export const GLOBAL_QUICK_CREATE: QuickCreateOption[] = [
  {
    id: "book-parcel",
    label: "Book India Post Parcel",
    description: "Create booking, generate barcode & PDF label",
    href: "/integrations/indiapost",
    iconName: "Truck",
    roles: ALL_TEAM,
  },
  {
    id: "sync-shopify",
    label: "Sync Shopify Orders",
    description: "Pull latest orders from your connected store",
    href: "/integrations/shopify",
    iconName: "ShoppingBag",
    roles: ALL_MGMT,
  },
];

export function resolveWorkspaceFromRoute(
  pathname: string,
  _search?: string
): PrimaryWorkspaceId {
  void pathname;
  void _search;
  return "order_desk";
}
