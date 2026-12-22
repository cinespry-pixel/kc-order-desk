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
    id: "home",
    label: "Home",
    shortLabel: "Home",
    description: "Business pulse, personal workspace, notifications & live activity",
    defaultHref: "/",
    creativeDefaultHref: "/tasks",
    roles: ALL_TEAM,
    hotkey: "Alt+1",
    countKeys: ["notifications"],
  },
  {
    id: "order_desk",
    label: "Order Desk",
    shortLabel: "Orders",
    description: "Shopify orders, fulfillment queues, payment pending, overdue & dispatch",
    defaultHref: "/orders",
    roles: ALL_OPS,
    hotkey: "Alt+2",
    countKeys: ["unfulfilledOrders", "overdueOrders"],
  },
  {
    id: "marketing",
    label: "Marketing",
    shortLabel: "Marketing",
    description: "WATI WhatsApp, ManyChat Instagram, Social, Email, SMS, Voice & CRM",
    defaultHref: "/marketing",
    roles: ALL_TEAM,
    hotkey: "Alt+3",
  },
  {
    id: "team_creative",
    label: "Team & Creative",
    shortLabel: "Team",
    description: "Tasks & updates, content production studio, attendance, chat & directory",
    defaultHref: "/tasks",
    roles: ALL_TEAM,
    hotkey: "Alt+4",
    countKeys: ["pendingTasks"],
  },
  {
    id: "ai_intelligence",
    label: "AI & Intelligence",
    shortLabel: "AI Hub",
    description: "KC Live AI, Gemini engine & models, RAG knowledge studio & diagnostics",
    defaultHref: "/ai",
    roles: ALL_TEAM,
    hotkey: "Alt+5",
  },
  {
    id: "reports",
    label: "Reports",
    shortLabel: "Reports",
    description: "Executive dashboard, order & marketing analytics, team KPIs & exports",
    defaultHref: "/reports",
    roles: ALL_MGMT,
    hotkey: "Alt+6",
  },
  {
    id: "settings",
    label: "Settings",
    shortLabel: "Settings",
    description: "General, roles, branches, integrations, automations, store & profile",
    defaultHref: "/profile",
    creativeDefaultHref: "/profile",
    roles: ALL_TEAM,
    hotkey: "Alt+7",
  },
];

export const SECONDARY_NAV_ITEMS: SecondaryNavItem[] = [
  // HOME WORKSPACE
  {
    label: "Business Overview",
    href: "/",
    group: "Overview",
    workspace: "home",
    roles: ALL_OPS,
    iconName: "LayoutDashboard",
    iconTileClass: "bg-accent-soft text-accent",
    description: "Live fulfillment KPIs, revenue, SLA & integration pulse",
    keywords: ["home", "overview", "pulse", "dashboard"],
  },
  {
    label: "My Workspace",
    href: "/workspace",
    group: "Overview",
    workspace: "home",
    roles: ALL_OPS,
    iconName: "Briefcase",
    iconTileClass: "bg-emerald-soft text-emerald",
    description: "Collective packing bench & priority order actions",
    keywords: ["my workspace", "quick actions", "bench"],
  },
  {
    label: "Notifications",
    href: "/notifications",
    group: "Updates",
    workspace: "home",
    roles: ALL_OPS,
    iconName: "Bell",
    iconTileClass: "bg-amber-soft text-amber",
    countKey: "notifications",
    tone: "accent",
    keywords: ["alerts", "escalations", "whatsapp reminders"],
  },
  {
    label: "Recent Activity",
    href: "/activity",
    group: "Updates",
    workspace: "home",
    roles: ALL_MGMT,
    iconName: "Activity",
    iconTileClass: "bg-panel text-muted",
    keywords: ["audit", "recent activity", "timeline"],
  },

  // ORDER DESK WORKSPACE
  {
    label: "Order Overview",
    href: "/",
    group: "Operations",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "LayoutDashboard",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["order overview", "kpi"],
  },
  {
    label: "All Orders",
    href: "/orders",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "ListOrdered",
    iconTileClass: "bg-steel-soft text-steel",
    countKey: "pendingOrders",
    tone: "neutral",
    keywords: ["all orders", "shopify orders", "infinite scroll"],
  },
  {
    label: "Unfulfilled Orders",
    href: "/orders/unfulfilled",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "PackageX",
    iconTileClass: "bg-amber-soft text-amber",
    countKey: "unfulfilledOrders",
    tone: "amber",
    keywords: ["unfulfilled", "open queue", "packing"],
  },
  {
    label: "Payment Pending",
    href: "/orders/payment-pending",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "CreditCard",
    iconTileClass: "bg-amber-soft text-amber",
    keywords: ["cod", "unpaid", "payment pending"],
  },
  {
    label: "Overdue Orders",
    href: "/orders/overdue",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "Clock",
    iconTileClass: "bg-crimson-soft text-crimson",
    countKey: "overdueOrders",
    tone: "crimson",
    keywords: ["overdue", "sla breach", "red priority"],
  },
  {
    label: "On Hold Orders",
    href: "/orders/on-hold",
    group: "Orders",
    workspace: "order_desk",
    roles: ALL_OPS,
    iconName: "PauseCircle",
    iconTileClass: "bg-panel text-muted",
    countKey: "onHoldOrders",
    tone: "neutral",
    keywords: ["hold", "paused", "stock issue"],
  },
  {
    label: "Order Reports",
    href: "/reports?view=orders",
    group: "Commerce & Dispatch",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "BarChart3",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["order reports", "csv", "excel"],
  },
  {
    label: "Shopify Connection",
    href: "/integrations/shopify",
    group: "Commerce & Dispatch",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Shopify",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["shopify", "sync", "oauth", "webhook"],
  },
  {
    label: "India Post Dispatch",
    href: "/integrations/indiapost",
    group: "Commerce & Dispatch",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "Truck",
    iconTileClass: "bg-rose-50 text-[#ce0570]",
    keywords: ["india post", "speed post", "parcel", "label", "tracking", "pincode", "tariff", "dispatch"],
  },
  {
    label: "WhatsApp Order Alerts",
    href: "/integrations/whatsapp",
    group: "Commerce & Dispatch",
    workspace: "order_desk",
    roles: ALL_MGMT,
    iconName: "WhatsApp",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["whatsapp alerts", "closing report", "cloud api"],
  },

  // MARKETING WORKSPACE (3 logical groups: Channels, Growth, Management)
  {
    label: "WhatsApp Studio",
    href: "/marketing/whatsapp",
    group: "Channels",
    workspace: "marketing",
    roles: ALL_OPS,
    iconName: "WhatsApp",
    iconTileClass: "bg-emerald-soft text-emerald",
    channelAccent: "whatsapp",
    description: "WATI-class Inbox, Gemini AI Bot, Broadcasts, Flows & Commerce",
    keywords: ["whatsapp studio", "wati", "broadcast", "templates", "chatbot"],
  },
  {
    label: "Instagram Studio",
    href: "/marketing/instagram",
    group: "Channels",
    workspace: "marketing",
    roles: ALL_TEAM,
    iconName: "Instagram",
    iconTileClass: "bg-accent-soft text-accent",
    channelAccent: "instagram",
    description: "ManyChat-class Comment-to-DM, Reels, Flow Builder & Debugger",
    keywords: ["instagram", "manychat", "auto dm", "reels", "comment trigger"],
  },
  {
    label: "Social Media Studio",
    href: "/marketing/social",
    group: "Channels",
    workspace: "marketing",
    roles: ALL_TEAM,
    iconName: "CalendarRange",
    iconTileClass: "bg-amber-soft text-amber",
    channelAccent: "social",
    description: "Calendar, Multi-platform Composer, Approvals & AI Content",
    keywords: ["social media", "buffer", "hootsuite", "calendar", "schedule post"],
  },
  {
    label: "Email Marketing",
    href: "/marketing/email",
    group: "Channels",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "Mail",
    iconTileClass: "bg-steel-soft text-steel",
    channelAccent: "email",
    description: "Klaviyo-class Builder, Flows, Deliverability & Revenue Tracking",
    keywords: ["email", "klaviyo", "resend", "brevo", "ses", "spf", "dkim"],
  },
  {
    label: "SMS Marketing",
    href: "/marketing/sms",
    group: "Channels",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "MessageSquareText",
    iconTileClass: "bg-emerald-soft text-emerald",
    channelAccent: "sms",
    description: "India DLT Templates, Tamil Unicode Segments & Delivery",
    keywords: ["sms", "dlt", "msg91", "exotel", "unicode"],
  },
  {
    label: "AI Voice Calling",
    href: "/marketing/voice",
    group: "Channels",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "PhoneCall",
    iconTileClass: "bg-crimson-soft text-crimson",
    channelAccent: "voice",
    description: "Sarvam AI / Exotel Tamil & English AI Voice Agents",
    keywords: ["voice", "ai call", "sarvam", "exotel", "cod confirmation"],
  },
  {
    label: "Marketing Overview",
    href: "/marketing",
    group: "Growth",
    workspace: "marketing",
    roles: ALL_TEAM,
    iconName: "Radar",
    iconTileClass: "bg-accent-soft text-accent",
    description: "Mission Control, Opportunity Radar & Channel Health",
    keywords: ["marketing overview", "mission control", "roi"],
  },
  {
    label: "Unified Inbox",
    href: "/marketing/inbox",
    group: "Growth",
    workspace: "marketing",
    roles: ALL_TEAM,
    iconName: "Inbox",
    iconTileClass: "bg-steel-soft text-steel",
    description: "Omnichannel 3-panel customer inbox with AI assistance",
    keywords: ["unified inbox", "omnichannel", "replies", "sla"],
  },
  {
    label: "Campaign Manager",
    href: "/marketing/campaigns",
    group: "Growth",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "Megaphone",
    iconTileClass: "bg-accent-soft text-accent",
    description: "Multi-channel launches, Safety Simulator & AI Campaign Architect",
    keywords: ["campaigns", "pongal", "safety simulator", "broadcast"],
  },
  {
    label: "Journey Builder",
    href: "/marketing/journeys",
    group: "Growth",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "Workflow",
    iconTileClass: "bg-steel-soft text-steel",
    description: "Visual cross-channel flows & Natural-Language AI Creator",
    keywords: ["journey builder", "flows", "abandoned cart", "automation"],
  },
  {
    label: "Audience & CRM",
    href: "/marketing/audience",
    group: "Growth",
    workspace: "marketing",
    roles: ALL_OPS,
    iconName: "Users",
    iconTileClass: "bg-emerald-soft text-emerald",
    description: "RFM segments, Shopify lifetime spend, tags & opt-in ledger",
    keywords: ["crm", "audience", "vip", "rfm", "contacts"],
  },
  {
    label: "Marketing Analytics",
    href: "/marketing/reports",
    group: "Management",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "TrendingUp",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["marketing analytics", "attribution", "funnel"],
  },
  {
    label: "Integrations",
    href: "/marketing/settings",
    group: "Management",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "Plug",
    iconTileClass: "bg-steel-soft text-steel",
    keywords: ["integrations", "meta", "shopify", "providers"],
  },
  {
    label: "Activity & API Logs",
    href: "/marketing/logs",
    group: "Management",
    workspace: "marketing",
    roles: ALL_MGMT,
    iconName: "ScrollText",
    iconTileClass: "bg-panel text-muted",
    keywords: ["api logs", "webhook logs", "diagnostics"],
  },

  // TEAM & CREATIVE WORKSPACE
  {
    label: "Tasks & Updates",
    href: "/tasks",
    group: "Operations & Production",
    workspace: "team_creative",
    roles: ALL_TEAM,
    iconName: "ClipboardCheck",
    iconTileClass: "bg-steel-soft text-steel",
    countKey: "pendingTasks",
    tone: "neutral",
    keywords: ["tasks", "updates", "assignments", "sori muthu", "sakthi"],
  },
  {
    label: "Content Studio",
    href: "/content",
    group: "Operations & Production",
    workspace: "team_creative",
    roles: ALL_TEAM,
    iconName: "Film",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["content studio", "reels", "references", "instagram followers"],
  },
  {
    label: "Attendance & Shifts",
    href: "/attendance",
    group: "Operations & Production",
    workspace: "team_creative",
    roles: ALL_TEAM,
    iconName: "Timer",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["attendance", "clock in", "login logout", "shifts"],
  },
  {
    label: "Team Chat",
    href: "/chat",
    group: "Collaboration",
    workspace: "team_creative",
    roles: ALL_TEAM,
    iconName: "MessageCircle",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["chat", "dm", "channels", "reactions"],
  },
  {
    label: "Team Directory",
    href: "/team",
    group: "Collaboration",
    workspace: "team_creative",
    roles: ALL_MGMT,
    iconName: "Users",
    iconTileClass: "bg-steel-soft text-steel",
    keywords: ["directory", "team members", "roles"],
  },
  {
    label: "Team Performance",
    href: "/team?view=performance",
    group: "Collaboration",
    workspace: "team_creative",
    roles: ALL_MGMT,
    iconName: "TrendingUp",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["team performance", "productivity", "staff targets"],
  },

  // AI & INTELLIGENCE WORKSPACE
  {
    label: "KC Live AI",
    href: "/ai",
    group: "Conversational AI",
    workspace: "ai_intelligence",
    roles: ALL_TEAM,
    iconName: "Bot",
    iconTileClass: "bg-accent-soft text-accent",
    description: "ChatGPT-class Gemini workspace with live workspace tools",
    keywords: ["kc live ai", "ask ai", "gemini chat"],
  },
  {
    label: "AI Marketing Copilot",
    href: "/marketing/copilot",
    group: "Conversational AI",
    workspace: "ai_intelligence",
    roles: ALL_TEAM,
    iconName: "Radar",
    iconTileClass: "bg-emerald-soft text-emerald",
    description: "Campaign drafts, segments & Tamil marketing copy",
    keywords: ["copilot", "ai marketing", "tamil copy"],
  },
  {
    label: "Knowledge Studio",
    href: "/ai-studio?tab=knowledge",
    group: "Gemini Engine & RAG",
    workspace: "ai_intelligence",
    roles: ALL_TEAM,
    iconName: "Brain",
    iconTileClass: "bg-steel-soft text-steel",
    description: "Company knowledge, RAG indexing & training rules",
    keywords: ["knowledge studio", "rag", "embeddings", "training"],
  },
  {
    label: "AI Engine & Models",
    href: "/ai-studio",
    group: "Gemini Engine & RAG",
    workspace: "ai_intelligence",
    roles: ALL_TEAM,
    iconName: "Sparkles",
    iconTileClass: "bg-accent-soft text-accent",
    description: "Live Gemini discovery, Smart Model Repair & API keys",
    keywords: ["ai engine", "gemini models", "api key", "smart model repair"],
  },
  {
    label: "AI Diagnostics",
    href: "/ai-studio?tab=diagnostics",
    group: "Gemini Engine & RAG",
    workspace: "ai_intelligence",
    roles: ALL_TEAM,
    iconName: "Activity",
    iconTileClass: "bg-panel text-muted",
    description: "Provider latency, tool audit & telemetry snapshots",
    keywords: ["ai diagnostics", "tool calls", "telemetry"],
  },

  // REPORTS WORKSPACE
  {
    label: "Executive Dashboard",
    href: "/?view=executive",
    group: "Business Intelligence",
    workspace: "reports",
    roles: ALL_MGMT,
    iconName: "LayoutDashboard",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["executive dashboard", "md summary"],
  },
  {
    label: "Sales & Order Reports",
    href: "/reports",
    group: "Business Intelligence",
    workspace: "reports",
    roles: ALL_MGMT,
    iconName: "BarChart3",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["sales reports", "order reports", "excel", "csv"],
  },
  {
    label: "Marketing Reports",
    href: "/marketing/reports",
    group: "Channel & Team Analytics",
    workspace: "reports",
    roles: ALL_MGMT,
    iconName: "TrendingUp",
    iconTileClass: "bg-steel-soft text-steel",
    keywords: ["marketing reports", "roi", "attribution"],
  },
  {
    label: "Team Reports",
    href: "/reports?view=team",
    group: "Channel & Team Analytics",
    workspace: "reports",
    roles: ALL_MGMT,
    iconName: "Users",
    iconTileClass: "bg-amber-soft text-amber",
    keywords: ["team reports", "staff productivity", "attendance summary"],
  },
  {
    label: "Custom Report Builder",
    href: "/reports?view=builder",
    group: "Channel & Team Analytics",
    workspace: "reports",
    roles: ALL_MGMT,
    iconName: "Sliders",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["custom report", "report builder", "export"],
  },

  // SETTINGS WORKSPACE
  {
    label: "General Settings",
    href: "/settings",
    group: "Platform",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "Settings",
    iconTileClass: "bg-panel text-muted",
    keywords: ["general settings", "working hours", "sla"],
  },
  {
    label: "User Management",
    href: "/team?view=users",
    group: "Organization & Access",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "Users",
    iconTileClass: "bg-steel-soft text-steel",
    keywords: ["user management", "staff accounts"],
  },
  {
    label: "Roles & Permissions",
    href: "/settings?tab=roles",
    group: "Organization & Access",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "ShieldCheck",
    iconTileClass: "bg-emerald-soft text-emerald",
    keywords: ["roles", "permissions", "rbac"],
  },
  {
    label: "Branch Management",
    href: "/settings?tab=branches",
    group: "Organization & Access",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "Building2",
    iconTileClass: "bg-amber-soft text-amber",
    keywords: ["branches", "showrooms", "k. chinnadurai"],
  },
  {
    label: "Integrations",
    href: "/marketing/settings",
    group: "Connections & Automation",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "Plug",
    iconTileClass: "bg-steel-soft text-steel",
    keywords: ["integrations marketplace", "meta", "shopify", "sarvam"],
  },
  {
    label: "Automation Settings",
    href: "/settings/automation",
    group: "Connections & Automation",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "Sliders",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["cron", "schedules", "escalations", "whatsapp schedules"],
  },
  {
    label: "App & Store Builder",
    href: "/app-studio",
    group: "Connections & Automation",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "Smartphone",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["app studio", "storefront", "pwa", "customer app"],
  },
  {
    label: "Audit Logs",
    href: "/activity",
    group: "Security & Preferences",
    workspace: "settings",
    roles: ALL_MGMT,
    iconName: "ScrollText",
    iconTileClass: "bg-panel text-muted",
    keywords: ["audit logs", "security log"],
  },
  {
    label: "User Profile",
    href: "/profile",
    group: "Security & Preferences",
    workspace: "settings",
    roles: ALL_TEAM,
    iconName: "User",
    iconTileClass: "bg-accent-soft text-accent",
    keywords: ["profile", "density", "font scale", "favorites", "sign out"],
  },
];

export const GLOBAL_QUICK_CREATE: QuickCreateOption[] = [
  {
    id: "create-campaign",
    label: "New Campaign",
    description: "Launch omnichannel or festival broadcast with safety checks",
    href: "/marketing/campaigns?create=1",
    iconName: "Megaphone",
    roles: ALL_MGMT,
  },
  {
    id: "create-automation",
    label: "New Automation Flow",
    description: "Build or AI-draft a WhatsApp / IG / Email journey",
    href: "/marketing/journeys?create=1",
    iconName: "Workflow",
    roles: ALL_MGMT,
  },
  {
    id: "create-social",
    label: "New Social Post",
    description: "Schedule reel, carousel, or Tamil story post",
    href: "/marketing/social?create=1",
    iconName: "CalendarRange",
    roles: ALL_TEAM,
  },
  {
    id: "create-email",
    label: "New Email",
    description: "Design responsive Shopify product email campaign",
    href: "/marketing/email?create=1",
    iconName: "Mail",
    roles: ALL_MGMT,
  },
  {
    id: "create-sms",
    label: "New SMS Campaign",
    description: "Send DLT-verified Tamil / English SMS campaign",
    href: "/marketing/sms?create=1",
    iconName: "MessageSquareText",
    roles: ALL_MGMT,
  },
  {
    id: "create-voice",
    label: "New AI Voice Agent",
    description: "Configure Sarvam / Exotel voice assistant",
    href: "/marketing/voice?create=1",
    iconName: "PhoneCall",
    roles: ALL_MGMT,
  },
  {
    id: "create-task",
    label: "New Task",
    description: "Assign shoot, edit, design or dispatch task",
    href: "/tasks?create=1",
    iconName: "ClipboardCheck",
    roles: ALL_TEAM,
  },
  {
    id: "create-report",
    label: "New Custom Report",
    description: "Build & export filtered order, team, or ROI report",
    href: "/reports?view=builder",
    iconName: "BarChart3",
    roles: ALL_MGMT,
  },
];

export function resolveWorkspaceFromRoute(
  pathname: string,
  search = ""
): PrimaryWorkspaceId {
  const full = `${pathname}${search}`;
  if (
    full.startsWith("/reports?view=orders") ||
    pathname.startsWith("/orders") ||
    pathname.startsWith("/integrations/")
  ) {
    return "order_desk";
  }
  if (pathname === "/marketing/copilot") {
    return "ai_intelligence";
  }
  if (pathname.startsWith("/marketing")) {
    return "marketing";
  }
  if (
    pathname.startsWith("/tasks") ||
    pathname.startsWith("/content") ||
    pathname.startsWith("/attendance") ||
    pathname.startsWith("/chat") ||
    (pathname.startsWith("/team") && !search.includes("view=users"))
  ) {
    return "team_creative";
  }
  if (pathname.startsWith("/ai")) {
    return "ai_intelligence";
  }
  if (
    pathname.startsWith("/reports") ||
    full.includes("view=executive")
  ) {
    return "reports";
  }
  if (
    pathname.startsWith("/settings") ||
    pathname.startsWith("/app-studio") ||
    pathname.startsWith("/profile") ||
    (pathname.startsWith("/team") && search.includes("view=users"))
  ) {
    return "settings";
  }
  return "home";
}
