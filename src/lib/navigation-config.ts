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
    label: "Orders & Shipments",
    shortLabel: "Orders",
    description: "Shopify orders, fulfillment queues, and India Post dispatch",
    defaultHref: "/orders",
    roles: ALL_TEAM,
    hotkey: "Alt+1",
    countKeys: ["unfulfilledOrders", "overdueOrders"],
  },
];

export const SECONDARY_NAV_ITEMS: SecondaryNavItem[] = [
  {
    label: "Overview",
    href: "/",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "LayoutDashboard",
    iconTileClass: "bg-pink-50 text-[#ce0570]",
    keywords: ["overview", "dashboard", "kpi"],
  },
  {
    label: "All Orders",
    href: "/orders",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "ListOrdered",
    iconTileClass: "bg-blue-50 text-blue-700",
    countKey: "pendingOrders",
    tone: "neutral",
    keywords: ["all orders", "shopify orders"],
  },
  {
    label: "Unfulfilled",
    href: "/orders/unfulfilled",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "PackageX",
    iconTileClass: "bg-amber-50 text-amber-700",
    countKey: "unfulfilledOrders",
    tone: "amber",
    keywords: ["unfulfilled", "packing", "open queue"],
  },
  {
    label: "Payment Pending",
    href: "/orders/payment-pending",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "CreditCard",
    iconTileClass: "bg-amber-50 text-amber-700",
    keywords: ["cod", "unpaid", "payment pending"],
  },
  {
    label: "Overdue",
    href: "/orders/overdue",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "Clock",
    iconTileClass: "bg-rose-50 text-rose-700",
    countKey: "overdueOrders",
    tone: "crimson",
    keywords: ["overdue", "sla"],
  },
  {
    label: "On Hold",
    href: "/orders/on-hold",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_TEAM,
    iconName: "PauseCircle",
    iconTileClass: "bg-slate-100 text-slate-600",
    countKey: "onHoldOrders",
    tone: "neutral",
    keywords: ["hold", "paused"],
  },
  {
    label: "India Post Dispatch",
    href: "/integrations/indiapost",
    group: "Shipments",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Truck",
    iconTileClass: "bg-pink-50 text-[#ce0570]",
    keywords: ["india post", "speed post", "parcel", "label", "tracking", "pincode", "tariff"],
  },
  {
    label: "Shopify Connection",
    href: "/integrations/shopify",
    group: "Connections",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "ShoppingBag",
    iconTileClass: "bg-emerald-50 text-emerald-700",
    keywords: ["shopify", "sync", "oauth", "webhook", "api"],
  },
];

export const GLOBAL_QUICK_CREATE: QuickCreateOption[] = [
  {
    id: "book-parcel",
    label: "Book India Post Parcel",
    description: "Create booking, generate barcode & PDF label",
    href: "/integrations/indiapost",
    iconName: "Truck",
    roles: ALL_MGMT,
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
