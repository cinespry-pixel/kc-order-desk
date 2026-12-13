"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Tooltip from "@radix-ui/react-tooltip";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  CalendarRange,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Command,
  CreditCard,
  Film,
  Inbox,
  Instagram,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  MessageSquareText,
  Monitor,
  Moon,
  PackageX,
  PanelLeftClose,
  PanelLeftOpen,
  PauseCircle,
  PhoneCall,
  Plug,
  Radar,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Timer,
  TrendingUp,
  User,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { KcLoaderScreen } from "@/components/kc-loader";
import { LiveAiAssistant } from "@/components/live-ai-assistant";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import { UserAvatar } from "@/components/ui/primitives";
import type { ShellNavCounts } from "@/lib/data-repository";
import { ROLE_LABELS } from "@/lib/rbac";
import { getIstTimeHHMM } from "@/lib/timezone";
import type { AttendanceSession, Order, Profile, ThemePreference, UserRole } from "@/lib/types";

function ShopifyBrandIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M15.8 5.2c-.1-.5-.5-.8-.9-.8h-.8c-.3-1.4-1.3-2.4-2.6-2.4-1.2 0-2.2.8-2.6 2-.6.1-1.1.2-1.4.3-.4.1-.4.3-.5.8-.1.3-1.3 10-1.3 10L16 17l3.2-.8s-3.3-10.5-3.4-11Z"
        fill="#95BF47"
      />
      <path
        d="M14.9 4.4h-.8c-.3-1.4-1.3-2.4-2.6-2.4v15l4.5-.9L15.8 5.2c-.1-.5-.5-.8-.9-.8Z"
        fill="#5E8E3E"
      />
      <path
        d="M11.6 7.8c-.9 0-1.6.6-1.6 1.5 0 .8.6 1.2 1.3 1.5.5.2.7.4.7.7 0 .3-.3.6-.8.6-.6 0-1.1-.3-1.1-.3l-.3 1s.5.3 1.3.3c1 0 1.7-.5 1.7-1.5 0-.8-.5-1.2-1.3-1.5-.5-.2-.8-.3-.8-.7 0-.3.3-.5.7-.5.5 0 .9.2.9.2l.3-.9s-.4-.4-1-.4Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function WhatsAppBrandIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="#25D366" />
      <path
        d="M9.4 7.8c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.3.3-1 1-1 2.3s1 2.6 1.1 2.8c.2.2 1.9 3 4.7 4.1 2.3.9 2.8.7 3.3.7.5-.1 1.6-.6 1.8-1.3.2-.6.2-1.2.2-1.3-.1-.1-.2-.2-.5-.3-.3-.1-1.6-.8-1.8-.9-.2-.1-.4-.1-.6.1-.2.3-.7.9-.8 1-.2.2-.3.2-.6.1-.3-.1-1.1-.4-2.2-1.4-.8-.7-1.4-1.6-1.5-1.9-.2-.3 0-.4.1-.6.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.8-1.9Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconTileClass: string;
  category: "order_desk" | "ai_intelligence" | "marketing_tools" | "team_hub";
  roles: UserRole[];
  countKey?: keyof ShellNavCounts;
  tone?: "accent" | "crimson" | "amber" | "neutral";
}

const ALL_OPS: UserRole[] = ["managing_director", "team_lead", "ecommerce_manager", "staff"];
const ALL_MGMT: UserRole[] = ["managing_director", "team_lead", "ecommerce_manager"];
const ALL_TEAM: UserRole[] = [
  "managing_director",
  "team_lead",
  "ecommerce_manager",
  "staff",
  "creative_staff",
];

const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    href: "/",
    icon: LayoutDashboard,
    iconTileClass: "bg-accent-soft text-accent",
    category: "order_desk",
    roles: ALL_OPS,
  },
  {
    label: "My Workspace",
    href: "/workspace",
    icon: Briefcase,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "order_desk",
    roles: ALL_OPS,
  },
  {
    label: "All Orders",
    href: "/orders",
    icon: ListOrdered,
    iconTileClass: "bg-steel-soft text-steel",
    category: "order_desk",
    roles: ALL_OPS,
    countKey: "pendingOrders",
    tone: "neutral",
  },
  {
    label: "Unfulfilled",
    href: "/orders/unfulfilled",
    icon: PackageX,
    iconTileClass: "bg-amber-soft text-amber",
    category: "order_desk",
    roles: ALL_OPS,
    countKey: "unfulfilledOrders",
    tone: "amber",
  },
  {
    label: "Payment Pending",
    href: "/orders/payment-pending",
    icon: CreditCard,
    iconTileClass: "bg-amber-soft text-amber",
    category: "order_desk",
    roles: ALL_OPS,
  },
  {
    label: "Overdue",
    href: "/orders/overdue",
    icon: Clock,
    iconTileClass: "bg-crimson-soft text-crimson",
    category: "order_desk",
    roles: ALL_OPS,
    countKey: "overdueOrders",
    tone: "crimson",
  },
  {
    label: "On Hold",
    href: "/orders/on-hold",
    icon: PauseCircle,
    iconTileClass: "bg-panel text-muted",
    category: "order_desk",
    roles: ALL_OPS,
    countKey: "onHoldOrders",
    tone: "neutral",
  },
  {
    label: "Reports & Analytics",
    href: "/reports",
    icon: BarChart3,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "order_desk",
    roles: ALL_MGMT,
  },
  {
    label: "Shopify Integration",
    href: "/integrations/shopify",
    icon: ShopifyBrandIcon,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "order_desk",
    roles: ALL_MGMT,
  },
  {
    label: "WhatsApp Integration",
    href: "/integrations/whatsapp",
    icon: WhatsAppBrandIcon,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "order_desk",
    roles: ALL_MGMT,
  },
  {
    label: "App & Store Builder",
    href: "/app-studio",
    icon: Smartphone,
    iconTileClass: "bg-accent-soft text-accent",
    category: "order_desk",
    roles: ALL_MGMT,
  },

  {
    label: "Tasks & Updates",
    href: "/tasks",
    icon: ClipboardCheck,
    iconTileClass: "bg-steel-soft text-steel",
    category: "team_hub",
    roles: ALL_TEAM,
    countKey: "pendingTasks",
    tone: "neutral",
  },
  {
    label: "Content Studio",
    href: "/content",
    icon: Film,
    iconTileClass: "bg-accent-soft text-accent",
    category: "team_hub",
    roles: ALL_TEAM,
  },
  {
    label: "Attendance & Shifts",
    href: "/attendance",
    icon: Timer,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "team_hub",
    roles: ALL_TEAM,
  },
  {
    label: "Team Chat",
    href: "/chat",
    icon: MessageCircle,
    iconTileClass: "bg-accent-soft text-accent",
    category: "team_hub",
    roles: ALL_TEAM,
  },
  {
    label: "Team Directory",
    href: "/team",
    icon: Users,
    iconTileClass: "bg-steel-soft text-steel",
    category: "team_hub",
    roles: ALL_MGMT,
  },
  {
    label: "Notifications",
    href: "/notifications",
    icon: Bell,
    iconTileClass: "bg-amber-soft text-amber",
    category: "team_hub",
    roles: ALL_OPS,
    countKey: "notifications",
    tone: "accent",
  },
  {
    label: "Activity Logs",
    href: "/activity",
    icon: Activity,
    iconTileClass: "bg-panel text-muted",
    category: "team_hub",
    roles: ALL_MGMT,
  },
  {
    label: "Automation",
    href: "/settings/automation",
    icon: Sliders,
    iconTileClass: "bg-steel-soft text-steel",
    category: "team_hub",
    roles: ALL_MGMT,
  },
  {
    label: "General Settings",
    href: "/settings",
    icon: Settings,
    iconTileClass: "bg-panel text-muted",
    category: "team_hub",
    roles: ALL_MGMT,
  },
  {
    label: "User Profile",
    href: "/profile",
    icon: User,
    iconTileClass: "bg-accent-soft text-accent",
    category: "team_hub",
    roles: ALL_TEAM,
  },

  // AI & Intelligence — Dedicated Separate Category
  {
    label: "KC Live AI Workspace",
    href: "/ai",
    icon: Bot,
    iconTileClass: "bg-accent-soft text-accent",
    category: "ai_intelligence",
    roles: ALL_TEAM,
  },
  {
    label: "AI API Keys & Training",
    href: "/ai-studio",
    icon: Sparkles,
    iconTileClass: "bg-steel-soft text-steel",
    category: "ai_intelligence",
    roles: ALL_TEAM,
  },
  {
    label: "AI Marketing Copilot",
    href: "/marketing/copilot",
    icon: Radar,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "ai_intelligence",
    roles: ALL_TEAM,
  },

  // Marketing Tools — Omnichannel Marketing OS
  {
    label: "Marketing Overview",
    href: "/marketing",
    icon: Radar,
    iconTileClass: "bg-accent-soft text-accent",
    category: "marketing_tools",
    roles: ALL_TEAM,
  },
  {
    label: "Unified Inbox",
    href: "/marketing/inbox",
    icon: Inbox,
    iconTileClass: "bg-steel-soft text-steel",
    category: "marketing_tools",
    roles: ALL_TEAM,
  },
  {
    label: "WhatsApp Automation",
    href: "/marketing/whatsapp",
    icon: WhatsAppBrandIcon,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "marketing_tools",
    roles: ALL_OPS,
  },
  {
    label: "Instagram Auto DM",
    href: "/marketing/instagram",
    icon: Instagram,
    iconTileClass: "bg-accent-soft text-accent",
    category: "marketing_tools",
    roles: ALL_TEAM,
  },
  {
    label: "Social Media Studio",
    href: "/marketing/social",
    icon: CalendarRange,
    iconTileClass: "bg-amber-soft text-amber",
    category: "marketing_tools",
    roles: ALL_TEAM,
  },
  {
    label: "Email Marketing",
    href: "/marketing/email",
    icon: Mail,
    iconTileClass: "bg-steel-soft text-steel",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "SMS Marketing",
    href: "/marketing/sms",
    icon: MessageSquareText,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "AI Voice Calling",
    href: "/marketing/voice",
    icon: PhoneCall,
    iconTileClass: "bg-crimson-soft text-crimson",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "Campaign Manager",
    href: "/marketing/campaigns",
    icon: Megaphone,
    iconTileClass: "bg-accent-soft text-accent",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "Journey Builder",
    href: "/marketing/journeys",
    icon: Workflow,
    iconTileClass: "bg-steel-soft text-steel",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "Audience & CRM",
    href: "/marketing/audience",
    icon: Users,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "marketing_tools",
    roles: ALL_OPS,
  },
  {
    label: "Marketing Reports",
    href: "/marketing/reports",
    icon: TrendingUp,
    iconTileClass: "bg-emerald-soft text-emerald",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "Activity & API Logs",
    href: "/marketing/logs",
    icon: ScrollText,
    iconTileClass: "bg-panel text-muted",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
  {
    label: "Marketing Settings",
    href: "/marketing/settings",
    icon: Plug,
    iconTileClass: "bg-steel-soft text-steel",
    category: "marketing_tools",
    roles: ALL_MGMT,
  },
];

const DEFAULT_COUNTS: ShellNavCounts = {
  pendingOrders: 0,
  unfulfilledOrders: 0,
  overdueOrders: 0,
  onHoldOrders: 0,
  notifications: 0,
  pendingTasks: 0,
};

export function AppShell({
  user,
  isDevFixture,
  navCounts = DEFAULT_COUNTS,
  children,
}: {
  user: Profile;
  isDevFixture: boolean;
  navCounts?: ShellNavCounts;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [orderDeskOpen, setOrderDeskOpen] = useState(true);
  const [aiNavOpen, setAiNavOpen] = useState(true);
  const [marketingOpen, setMarketingOpen] = useState(true);
  const [teamHubOpen, setTeamHubOpen] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [cmdIndex, setCmdIndex] = useState(0);
  const [orderMatches, setOrderMatches] = useState<Order[]>([]);
  const [istClock, setIstClock] = useState("");
  const [switchingRole, setSwitchingRole] = useState(false);
  const [activeShift, setActiveShift] = useState<AttendanceSession | null>(null);
  const [navLoading, setNavLoading] = useState(false);

  useEffect(() => {
    setNavLoading(false);
  }, [pathname]);

  useEffect(() => {
    let safetyTimer: ReturnType<typeof setTimeout> | null = null;
    const onDocClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
        return;
      }
      const anchor = (e.target as HTMLElement | null)?.closest("a");
      if (!anchor) return;
      if (anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const href = anchor.getAttribute("href");
      if (!href || !href.startsWith("/") || href.startsWith("/api/")) return;
      try {
        const dest = new URL(href, window.location.origin);
        if (dest.pathname !== window.location.pathname || dest.search !== window.location.search) {
          setNavLoading(true);
          if (safetyTimer) clearTimeout(safetyTimer);
          safetyTimer = setTimeout(() => setNavLoading(false), 10_000);
        }
      } catch {
        // ignore invalid URL
      }
    };
    document.addEventListener("click", onDocClick, true);
    return () => {
      document.removeEventListener("click", onDocClick, true);
      if (safetyTimer) clearTimeout(safetyTimer);
    };
  }, []);

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(user.role_id)),
    [user.role_id]
  );

  const orderDeskItems = useMemo(
    () => visibleNav.filter((i) => i.category === "order_desk"),
    [visibleNav]
  );

  const aiNavItems = useMemo(
    () => visibleNav.filter((i) => i.category === "ai_intelligence"),
    [visibleNav]
  );

  const marketingItems = useMemo(
    () => visibleNav.filter((i) => i.category === "marketing_tools"),
    [visibleNav]
  );

  const teamHubItems = useMemo(
    () => visibleNav.filter((i) => i.category === "team_hub"),
    [visibleNav]
  );

  async function refreshAttendanceStatus() {
    try {
      const res = await fetch("/api/attendance");
      if (res.ok) {
        const data = (await res.json()) as { sessions: AttendanceSession[] };
        const open = data.sessions.find((s) => s.user_id === user.id && !s.logout_at) || null;
        setActiveShift(open);
      }
    } catch {
      // ignore
    }
  }

  useEffect(() => {
    refreshAttendanceStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  async function handleClockToggle() {
    const action = activeShift ? "clock_out" : "clock_in";
    const res = await fetch("/api/attendance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      await refreshAttendanceStatus();
      pushToast(action === "clock_in" ? "Shift clocked in (IST)" : "Shift clocked out (IST)", {
        variant: "success",
      });
    }
  }

  async function handleDevRoleSwitch(email: string) {
    setSwitchingRole(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "KcDesk!2026" }),
      });
      if (res.ok) {
        window.location.reload();
      }
    } finally {
      setSwitchingRole(false);
    }
  }

  useEffect(() => {
    const updateClock = () => setIstClock(`${getIstTimeHHMM(new Date())} IST`);
    updateClock();
    const id = setInterval(updateClock, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!cmdOpen) {
      setCmdQuery("");
      setOrderMatches([]);
      setCmdIndex(0);
      return;
    }
    const q = cmdQuery.trim();
    if (q.length < 2) {
      setOrderMatches([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/orders?search=${encodeURIComponent(q)}`);
        if (res.ok) {
          const data = (await res.json()) as { orders: Order[] };
          setOrderMatches(data.orders.slice(0, 6));
        }
      } catch {
        // ignore
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [cmdOpen, cmdQuery]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function cycleTheme() {
    const next = theme === "light" ? "dark" : theme === "dark" ? "system" : "light";
    setTheme(next);
  }

  const filteredPages = useMemo(
    () =>
      visibleNav.filter((item) =>
        item.label.toLowerCase().includes(cmdQuery.trim().toLowerCase())
      ),
    [visibleNav, cmdQuery]
  );

  const quickActions = useMemo(() => {
    const base = [
      {
        id: "theme",
        label: `Switch theme (current: ${theme})`,
        icon: theme === "dark" ? Sun : Moon,
        run: () => {
          cycleTheme();
          setCmdOpen(false);
        },
      },
      {
        id: "attendance",
        label: activeShift ? "Clock out active shift (IST)" : "Clock in shift now (IST)",
        icon: Timer,
        run: () => {
          handleClockToggle();
          setCmdOpen(false);
        },
      },
    ];
    if (user.role_id === "team_lead") {
      base.push({
        id: "sync",
        label: "Open Shopify Sync & Orders",
        icon: RefreshCw,
        run: () => {
          setCmdOpen(false);
          setNavLoading(true);
          router.push("/integrations/shopify");
        },
      });
    }
    return base.filter((a) =>
      a.label.toLowerCase().includes(cmdQuery.trim().toLowerCase())
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, activeShift, user.role_id, cmdQuery]);

  const cmdItems = useMemo(() => {
    const list: Array<{ key: string; onSelect: () => void }> = [];
    for (const o of orderMatches) {
      list.push({
        key: `order-${o.id}`,
        onSelect: () => {
          setCmdOpen(false);
          setNavLoading(true);
          router.push(`/orders?search=${encodeURIComponent(o.shopify_order_number)}`);
        },
      });
    }
    for (const p of filteredPages) {
      list.push({
        key: `page-${p.href}`,
        onSelect: () => {
          setCmdOpen(false);
          if (p.href !== pathname) setNavLoading(true);
          router.push(p.href);
        },
      });
    }
    for (const a of quickActions) {
      list.push({ key: `action-${a.id}`, onSelect: a.run });
    }
    return list;
  }, [orderMatches, filteredPages, quickActions, pathname, router]);

  useEffect(() => {
    setCmdIndex(0);
  }, [cmdQuery, cmdOpen]);

  const mobilePrimary =
    user.role_id === "creative_staff"
      ? [
          { label: "Tasks", href: "/tasks", icon: ClipboardCheck },
          { label: "Content", href: "/content", icon: Film },
          { label: "Shifts", href: "/attendance", icon: Timer },
          { label: "Chat", href: "/chat", icon: MessageCircle },
        ]
      : [
          { label: "Overview", href: "/", icon: LayoutDashboard },
          { label: "Orders", href: "/orders", icon: ListOrdered },
          { label: "Tasks", href: "/tasks", icon: ClipboardCheck },
          { label: "Chat", href: "/chat", icon: MessageCircle },
        ];

  const getCountBadge = (item: NavItem) => {
    if (!item.countKey) return null;
    const val = navCounts[item.countKey] || 0;
    if (val <= 0) return null;
    const toneCls =
      item.tone === "crimson"
        ? "bg-crimson-soft text-crimson"
        : item.tone === "amber"
          ? "bg-amber-soft text-amber"
          : item.tone === "accent"
            ? "bg-accent text-accent-ink"
            : "bg-panel text-muted";
    return (
      <span
        className={`ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${toneCls}`}
      >
        {val > 99 ? "99+" : val}
      </span>
    );
  };

  const renderCategory = (
    title: string,
    items: NavItem[],
    isOpen: boolean,
    toggle: () => void
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-3">
        {!collapsed ? (
          <button
            type="button"
            onClick={toggle}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[11px] font-semibold tracking-[0.02em] text-subtle transition-colors hover:text-ink"
          >
            <span>{title}</span>
            {isOpen ? (
              <ChevronDown className="h-3.5 w-3.5 transition-transform duration-150" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 transition-transform duration-150" />
            )}
          </button>
        ) : (
          <div className="mx-3 my-2 h-px bg-rule" />
        )}

        <AnimatePresence initial={false}>
          {(collapsed || isOpen) && (
            <motion.div
              initial={collapsed ? false : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={collapsed ? undefined : { opacity: 0, height: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden"
            >
              <div className="mt-0.5 space-y-0.5 px-2">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  const countVal = item.countKey ? navCounts[item.countKey] : 0;

                  const linkEl = (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`group relative flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[13px] transition-colors duration-150 ${
                        collapsed ? "justify-center px-0" : ""
                      } ${
                        active
                          ? "text-accent font-semibold"
                          : "text-muted font-medium hover:bg-panel hover:text-ink"
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="kc-sidebar-active"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-[10px] bg-accent-soft"
                        />
                      )}
                      <span className="relative z-10 flex items-center gap-2.5 min-w-0 flex-1 justify-center md:justify-start">
                        <span
                          className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] transition-colors ${
                            active ? "bg-surface shadow-sm" : item.iconTileClass
                          }`}
                        >
                          <Icon className="h-[15px] w-[15px]" />
                          {collapsed && countVal > 0 && (
                            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent ring-2 ring-surface" />
                          )}
                        </span>
                        {!collapsed && <span className="truncate">{item.label}</span>}
                        {!collapsed && getCountBadge(item)}
                      </span>
                    </Link>
                  );

                  if (collapsed) {
                    return (
                      <Tooltip.Root key={item.href}>
                        <Tooltip.Trigger asChild>{linkEl}</Tooltip.Trigger>
                        <Tooltip.Portal>
                          <Tooltip.Content
                            side="right"
                            sideOffset={8}
                            className="z-50 flex items-center gap-2 rounded-[10px] border border-rule bg-surface px-3 py-1.5 text-[12px] font-medium text-ink shadow-elevated"
                          >
                            <span>{item.label}</span>
                            {countVal > 0 && (
                              <span className="rounded-full bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent tabular-nums">
                                {countVal}
                              </span>
                            )}
                          </Tooltip.Content>
                        </Tooltip.Portal>
                      </Tooltip.Root>
                    );
                  }

                  return linkEl;
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <Tooltip.Provider delayDuration={180}>
      <div className="flex min-h-screen w-full bg-canvas text-ink">
        {navLoading && <KcLoaderScreen label="Loading workspace…" overlay />}

        {/* Desktop & Tablet Collapsible Sidebar */}
        <aside
          className={`hidden md:flex shrink-0 flex-col border-r border-rule bg-surface transition-[width] duration-200 ease-out ${
            collapsed ? "w-[72px]" : "w-[258px]"
          }`}
        >
          <div className="flex h-14 items-center justify-between border-b border-rule px-3.5">
            <Link
              href={user.role_id === "creative_staff" ? "/tasks" : "/"}
              className="min-w-0"
            >
              <BrandMark compact={collapsed} />
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-panel hover:text-ink"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto py-3" aria-label="Main navigation">
            {renderCategory(
              "Order Desk",
              orderDeskItems,
              orderDeskOpen,
              () => setOrderDeskOpen((v) => !v)
            )}
            {renderCategory(
              "AI & Intelligence",
              aiNavItems,
              aiNavOpen,
              () => setAiNavOpen((v) => !v)
            )}
            {renderCategory(
              "Marketing Tools",
              marketingItems,
              marketingOpen,
              () => setMarketingOpen((v) => !v)
            )}
            {renderCategory(
              "Team & Creative",
              teamHubItems,
              teamHubOpen,
              () => setTeamHubOpen((v) => !v)
            )}
          </nav>

          {/* Footer Profile & Quick Sign Out */}
          <div className="border-t border-rule p-2.5">
            {!collapsed ? (
              <div className="flex items-center justify-between gap-2 rounded-[12px] bg-panel/60 p-2">
                <Link
                  href="/profile"
                  className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[8px] transition-opacity hover:opacity-85"
                >
                  <UserAvatar name={user.full_name} initials={user.avatar_initials} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-ink">
                      {user.full_name}
                    </div>
                    <div className="truncate text-[11px] text-muted">
                      {user.job_title || ROLE_LABELS[user.role_id]}
                    </div>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-surface hover:text-crimson"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2">
                <Link href="/profile" title={user.full_name}>
                  <UserAvatar name={user.full_name} initials={user.avatar_initials} size="sm" />
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-panel hover:text-crimson"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main Workspace Container */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Navigation Bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-rule bg-surface px-3 sm:px-5 md:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <Link
                href={user.role_id === "creative_staff" ? "/tasks" : "/"}
                className="md:hidden shrink-0"
              >
                <BrandMark compact />
              </Link>
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="flex h-9 min-w-0 flex-1 max-w-[280px] items-center justify-between gap-2 rounded-[10px] border border-rule bg-canvas px-2.5 text-[13px] text-muted transition-colors hover:border-rule-strong hover:text-ink sm:flex-none sm:w-72 sm:px-3"
                aria-label="Open global search and command palette"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Search className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate sm:hidden">Search…</span>
                  <span className="hidden truncate sm:inline">
                    Search pages, orders, commands…
                  </span>
                </span>
                <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-[6px] border border-rule bg-surface px-1.5 py-0.5 text-[11px] font-medium text-subtle">
                  <Command className="h-2.5 w-2.5" />K
                </kbd>
              </button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Attendance Shift Pill */}
              <button
                type="button"
                onClick={handleClockToggle}
                className={`hidden md:inline-flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[12px] font-medium transition-all active:scale-[0.98] ${
                  activeShift
                    ? "bg-emerald-soft text-emerald border border-emerald/20"
                    : "bg-panel text-ink hover:bg-panel-hover"
                }`}
                title={activeShift ? "Click to Clock Out" : "Click to Clock In"}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeShift ? "bg-emerald animate-pulse" : "bg-subtle"
                  }`}
                />
                <span>
                  {activeShift
                    ? `Clocked in · ${getIstTimeHHMM(new Date(activeShift.login_at))}`
                    : "Clock in"}
                </span>
              </button>

              {isDevFixture && (
                <select
                  aria-label="Switch active role (Dev Fixture)"
                  disabled={switchingRole}
                  value={user.email}
                  onChange={(e) => handleDevRoleSwitch(e.target.value)}
                  className="hidden sm:inline-block h-8 rounded-[9px] border border-amber/30 bg-amber-soft px-2.5 text-[12px] font-medium text-ink outline-none max-w-[180px]"
                >
                  <option value="lead@kchinnadurai.in">Deepak (Team Lead)</option>
                  <option value="kanish@kchinnadurai.in">Kanish (Ecom Mgr)</option>
                  <option value="md@kchinnadurai.in">Siva Keerthivasan (MD)</option>
                  <option value="sasi@kchinnadurai.in">Sasi (Orders)</option>
                  <option value="nithya@kchinnadurai.in">Nithiya (Orders)</option>
                  <option value="kumutha@kchinnadurai.in">Kumutha (Orders)</option>
                  <option value="sorimuthu@kchinnadurai.in">Sori Muthu (Editor)</option>
                  <option value="sakthi@kchinnadurai.in">Sakthi (Camera)</option>
                </select>
              )}

              {/* Notifications Shortcut */}
              {user.role_id !== "creative_staff" && (
                <Link
                  href="/notifications"
                  className="relative inline-flex h-8 w-8 items-center justify-center rounded-[9px] text-muted transition-colors hover:bg-panel hover:text-ink"
                  aria-label="Notifications"
                  title="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {navCounts.notifications > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface" />
                  )}
                </Link>
              )}

              {/* IST Live Clock */}
              <span className="hidden xl:inline-block text-[12px] font-medium tabular-nums text-muted px-1">
                {istClock || "— IST"}
              </span>

              {/* Global Live AI Project & Report Analyst Trigger */}
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-rule bg-surface px-2.5 text-[12px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                aria-label="Open Live AI Analyst"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span className="hidden sm:inline">Live AI</span>
              </button>

              {/* Theme Selector */}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-rule bg-surface px-2.5 text-[12px] font-medium text-muted transition-colors hover:bg-panel hover:text-ink"
                    aria-label={`Switch theme (current: ${theme})`}
                  >
                    {theme === "light" && <Sun className="h-3.5 w-3.5" />}
                    {theme === "dark" && <Moon className="h-3.5 w-3.5" />}
                    {theme === "system" && <Monitor className="h-3.5 w-3.5" />}
                    <span className="hidden lg:inline capitalize">{theme}</span>
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 min-w-[150px] rounded-[12px] border border-rule bg-surface p-1 shadow-elevated animate-kc-pop-in"
                  >
                    {(
                      [
                        { id: "light", label: "Light", icon: Sun },
                        { id: "dark", label: "Dark", icon: Moon },
                        { id: "system", label: "System", icon: Monitor },
                      ] as Array<{ id: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }>
                    ).map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <DropdownMenu.Item
                          key={opt.id}
                          onSelect={() => setTheme(opt.id)}
                          className="flex cursor-pointer items-center justify-between rounded-[8px] px-2.5 py-1.5 text-[12px] text-ink outline-none hover:bg-panel"
                        >
                          <span className="flex items-center gap-2">
                            <Icon className="h-3.5 w-3.5 text-muted" />
                            <span>{opt.label}</span>
                          </span>
                          {theme === opt.id && <Check className="h-3.5 w-3.5 text-accent" />}
                        </DropdownMenu.Item>
                      );
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>

              {/* Profile Menu */}
              <Link
                href="/profile"
                className="inline-flex h-8 items-center gap-2 rounded-[9px] border border-rule bg-surface pl-1.5 pr-2.5 text-[12px] font-medium text-ink transition-colors hover:bg-panel"
              >
                <UserAvatar name={user.full_name} initials={user.avatar_initials} size="xs" />
                <span className="hidden sm:inline truncate max-w-[110px]">
                  {user.full_name}
                </span>
              </Link>
            </div>
          </header>

          <main className="flex min-w-0 flex-1 flex-col justify-between pb-24 md:pb-4">
            <div className="mx-auto w-full max-w-[1640px] px-4 py-5 sm:px-6 lg:px-8">
              {children}
            </div>
            <footer className="mt-8 border-t border-rule bg-surface/60 px-4 py-3 text-center text-[11.5px] text-muted sm:px-6 lg:px-8">
              © {new Date().getFullYear()} KC Workspace · All rights reserved by{" "}
              <span className="font-medium text-ink">Siva Keerthivasan &amp; KC IT Team</span>
            </footer>
          </main>
        </div>

        {/* Mobile Bottom Navigation (< 768px) */}
        <nav
          className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 border-t border-rule bg-surface px-1 md:hidden"
          aria-label="Mobile navigation"
        >
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center justify-center gap-1 rounded-[10px] text-[11px] font-medium transition-colors ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-full ${
                    active ? "bg-accent-soft" : ""
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="truncate max-w-[60px]">{item.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted"
            aria-label="More navigation pages"
          >
            <span className="flex h-7 w-11 items-center justify-center">
              <Menu className="h-4 w-4" />
            </span>
            <span>More</span>
          </button>
        </nav>

        {/* Mobile Navigation Drawer */}
        <Dialog.Root open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
            <Dialog.Content className="fixed bottom-0 left-0 right-0 z-50 max-h-[85vh] overflow-y-auto rounded-t-[20px] border-t border-rule bg-surface p-5 text-ink shadow-modal animate-kc-pop-in">
              <div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={user.full_name} initials={user.avatar_initials} size="md" />
                  <div>
                    <Dialog.Title className="text-[14px] font-semibold">
                      {user.full_name}
                    </Dialog.Title>
                    <p className="text-[12px] text-muted">
                      {user.job_title || ROLE_LABELS[user.role_id]}
                    </p>
                  </div>
                </div>
                <Dialog.Close
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-panel hover:text-ink"
                  aria-label="Close menu"
                >
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>

              <div className="space-y-5">
                {orderDeskItems.length > 0 && (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold text-muted">Order Desk</div>
                    <div className="grid grid-cols-2 gap-2">
                      {orderDeskItems.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileSheetOpen(false)}
                            className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[12px] font-medium ${
                              active
                                ? "border-accent/30 bg-accent-soft text-accent"
                                : "border-rule bg-canvas text-ink"
                            }`}
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] ${
                                active ? "bg-surface shadow-sm" : item.iconTileClass
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {aiNavItems.length > 0 && (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold text-muted">
                      AI &amp; Intelligence
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {aiNavItems.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileSheetOpen(false)}
                            className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[12px] font-medium ${
                              active
                                ? "border-accent/30 bg-accent-soft text-accent"
                                : "border-rule bg-canvas text-ink"
                            }`}
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] ${
                                active ? "bg-surface shadow-sm" : item.iconTileClass
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                {marketingItems.length > 0 && (
                  <div>
                    <div className="mb-2 text-[11px] font-semibold text-muted">
                      Marketing Tools
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {marketingItems.map((item) => {
                        const Icon = item.icon;
                        const active = pathname === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileSheetOpen(false)}
                            className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[12px] font-medium ${
                              active
                                ? "border-accent/30 bg-accent-soft text-accent"
                                : "border-rule bg-canvas text-ink"
                            }`}
                          >
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] ${
                                active ? "bg-surface shadow-sm" : item.iconTileClass
                              }`}
                            >
                              <Icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="truncate">{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-2 text-[11px] font-semibold text-muted">Team &amp; Creative</div>
                  <div className="grid grid-cols-2 gap-2">
                    {teamHubItems.map((item) => {
                      const Icon = item.icon;
                      const active = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileSheetOpen(false)}
                          className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[12px] font-medium ${
                            active
                              ? "border-accent/30 bg-accent-soft text-accent"
                              : "border-rule bg-canvas text-ink"
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] ${
                              active ? "bg-surface shadow-sm" : item.iconTileClass
                            }`}
                          >
                            <Icon className="h-3.5 w-3.5" />
                          </span>
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleClockToggle}
                    className="flex h-10 items-center justify-center gap-2 rounded-[10px] bg-panel text-[13px] font-medium text-ink"
                  >
                    <CheckSquare className="h-4 w-4" />
                    <span>{activeShift ? "Clock Out" : "Clock In"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex h-10 items-center justify-center gap-2 rounded-[10px] bg-crimson-soft text-[13px] font-medium text-crimson"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {/* Global Command Palette (Ctrl/Cmd + K) */}
        <Dialog.Root open={cmdOpen} onOpenChange={setCmdOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
            <Dialog.Content className="fixed left-1/2 top-[12%] z-50 w-[calc(100vw-24px)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[20px] border border-rule bg-surface text-ink shadow-modal animate-kc-pop-in">
              <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
              <div className="flex items-center gap-2.5 border-b border-rule px-4 py-3">
                <Search className="h-4 w-4 shrink-0 text-muted" />
                <input
                  autoFocus
                  value={cmdQuery}
                  onChange={(e) => setCmdQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (cmdItems.length === 0) return;
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      setCmdIndex((i) => (i + 1) % cmdItems.length);
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      setCmdIndex((i) => (i - 1 + cmdItems.length) % cmdItems.length);
                    } else if (e.key === "Enter") {
                      e.preventDefault();
                      cmdItems[cmdIndex]?.onSelect();
                    }
                  }}
                  placeholder="Jump to page, search order #KC-4081, or run action…"
                  className="w-full bg-transparent text-[13.5px] text-ink outline-none placeholder:text-subtle"
                />
                <Dialog.Close
                  className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-muted hover:bg-panel hover:text-ink"
                  aria-label="Close command palette"
                >
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>
              <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
                {(() => {
                  let runningIdx = 0;
                  return (
                    <>
                      {orderMatches.length > 0 && (
                        <div>
                          <div className="px-2.5 py-1 text-[11px] font-semibold text-subtle">
                            Matching Orders
                          </div>
                          {orderMatches.map((o) => {
                            const idx = runningIdx++;
                            const active = idx === cmdIndex;
                            return (
                              <button
                                key={o.id}
                                type="button"
                                onMouseEnter={() => setCmdIndex(idx)}
                                onClick={() => {
                                  setCmdOpen(false);
                                  setNavLoading(true);
                                  router.push(
                                    `/orders?search=${encodeURIComponent(o.shopify_order_number)}`
                                  );
                                }}
                                className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[13px] transition-colors ${
                                  active ? "bg-accent-soft text-accent" : "hover:bg-panel"
                                }`}
                              >
                                <span className="font-semibold tabular-nums">
                                  {o.shopify_order_number}
                                </span>
                                <span className="truncate px-2 text-muted">{o.customer_name}</span>
                                <span className="text-[11px] font-medium capitalize">
                                  {o.internal_status.replace(/_/g, " ")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {filteredPages.length > 0 && (
                        <div>
                          <div className="px-2.5 py-1 text-[11px] font-semibold text-subtle">
                            Navigation
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                            {filteredPages.map((item) => {
                              const Icon = item.icon;
                              const idx = runningIdx++;
                              const active = idx === cmdIndex;
                              return (
                                <button
                                  key={item.href}
                                  type="button"
                                  onMouseEnter={() => setCmdIndex(idx)}
                                  onClick={() => {
                                    setCmdOpen(false);
                                    if (item.href !== pathname) setNavLoading(true);
                                    router.push(item.href);
                                  }}
                                  className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] transition-colors ${
                                    active ? "bg-accent-soft text-accent font-medium" : "hover:bg-panel"
                                  }`}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="truncate">{item.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {quickActions.length > 0 && (
                        <div>
                          <div className="px-2.5 py-1 text-[11px] font-semibold text-subtle">
                            Quick Actions
                          </div>
                          {quickActions.map((act) => {
                            const Icon = act.icon;
                            const idx = runningIdx++;
                            const active = idx === cmdIndex;
                            return (
                              <button
                                key={act.id}
                                type="button"
                                onMouseEnter={() => setCmdIndex(idx)}
                                onClick={act.run}
                                className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13px] transition-colors ${
                                  active ? "bg-accent-soft text-accent font-medium" : "hover:bg-panel"
                                }`}
                              >
                                <Icon className="h-4 w-4 shrink-0" />
                                <span>{act.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
              <div className="flex items-center justify-between border-t border-rule bg-panel/60 px-4 py-2 text-[11px] text-muted">
                <span>Use ↑ ↓ arrows to navigate, Enter to open</span>
                <span>ESC to close</span>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        {/* Global Live AI Project & Reports Chat Drawer */}
        <LiveAiAssistant open={aiOpen} onOpenChange={setAiOpen} userRole={user.role_id} />
      </div>
    </Tooltip.Provider>
  );
}
