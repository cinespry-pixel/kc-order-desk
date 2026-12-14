"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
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
  Brain,
  Briefcase,
  Building2,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Command,
  CreditCard,
  Film,
  Home,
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
  Plus,
  Radar,
  RefreshCw,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sliders,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Star,
  Sun,
  Timer,
  TrendingUp,
  User,
  Users,
  Workflow,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import {
  type DisplayDensity,
  type FontScaleOption,
  useDisplayPreferences,
} from "@/components/display-preferences-provider";
import { KcLoaderScreen } from "@/components/kc-loader";
import { LiveAiAssistant } from "@/components/live-ai-assistant";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import { UserAvatar } from "@/components/ui/primitives";
import type { ShellNavCounts } from "@/lib/data-repository";
import {
  GLOBAL_QUICK_CREATE,
  PRIMARY_WORKSPACES,
  type PrimaryWorkspaceId,
  SECONDARY_NAV_ITEMS,
  type SecondaryNavItem,
  resolveWorkspaceFromRoute,
} from "@/lib/navigation-config";
import { ROLE_LABELS } from "@/lib/rbac";
import { getIstTimeHHMM } from "@/lib/timezone";
import type { AttendanceSession, Order, Profile, ThemePreference } from "@/lib/types";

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

const WORKSPACE_RAIL_ICONS: Record<
  PrimaryWorkspaceId,
  React.ComponentType<{ className?: string }>
> = {
  home: Home,
  order_desk: ShoppingBag,
  marketing: Megaphone,
  team_creative: Users,
  ai_intelligence: Sparkles,
  reports: BarChart3,
  settings: Settings,
};

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Brain,
  Briefcase,
  Building2,
  CalendarRange,
  ClipboardCheck,
  Clock,
  CreditCard,
  Film,
  Inbox,
  Instagram,
  LayoutDashboard,
  ListOrdered,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  PackageX,
  PauseCircle,
  PhoneCall,
  Plug,
  Radar,
  ScrollText,
  Settings,
  ShieldCheck,
  Shopify: ShopifyBrandIcon,
  Sliders,
  Smartphone,
  Sparkles,
  Timer,
  TrendingUp,
  User,
  Users,
  WhatsApp: WhatsAppBrandIcon,
  Workflow,
};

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
  const {
    density,
    setDensity,
    fontScale,
    setFontScale,
    favorites,
    toggleFavorite,
    recentPages,
    recordVisit,
    secondaryWidth,
    setSecondaryWidth,
    secondaryCollapsed,
    setSecondaryCollapsed,
  } = useDisplayPreferences();

  const [searchStr, setSearchStr] = useState("");
  const [activeWorkspace, setActiveWorkspace] = useState<PrimaryWorkspaceId>(() =>
    resolveWorkspaceFromRoute(pathname, "")
  );
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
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

  const resizingRef = useRef(false);

  // Sync URL search string safely without Suspense requirement
  useEffect(() => {
    const s = typeof window !== "undefined" ? window.location.search : "";
    setSearchStr(s);
    setNavLoading(false);
    setActiveWorkspace(resolveWorkspaceFromRoute(pathname, s));
    setSidebarSearch("");

    const matched = SECONDARY_NAV_ITEMS.find((item) => {
      const [itemPath] = item.href.split("?");
      return itemPath === pathname && (item.href === `${pathname}${s}` || !item.href.includes("?"));
    });
    if (matched) {
      recordVisit(matched.href, matched.label);
    }
  }, [pathname, recordVisit]);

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

  // Resizable contextual sidebar drag handler
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!resizingRef.current) return;
      // Primary rail is 68px wide
      const target = e.clientX - 68;
      setSecondaryWidth(target);
    };
    const onUp = () => {
      if (resizingRef.current) {
        resizingRef.current = false;
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [setSecondaryWidth]);

  const visibleWorkspaces = useMemo(
    () => PRIMARY_WORKSPACES.filter((w) => w.roles.includes(user.role_id)),
    [user.role_id]
  );

  const visibleItems = useMemo(
    () => SECONDARY_NAV_ITEMS.filter((i) => i.roles.includes(user.role_id)),
    [user.role_id]
  );

  const activeWorkspaceMeta = useMemo(
    () =>
      visibleWorkspaces.find((w) => w.id === activeWorkspace) ||
      visibleWorkspaces[0] ||
      PRIMARY_WORKSPACES[0],
    [visibleWorkspaces, activeWorkspace]
  );

  const activeWorkspaceItems = useMemo(() => {
    const q = sidebarSearch.trim().toLowerCase();
    return visibleItems.filter((item) => {
      if (item.workspace !== activeWorkspace) return false;
      if (!q) return true;
      return (
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords || []).some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [visibleItems, activeWorkspace, sidebarSearch]);

  const groupedWorkspaceItems = useMemo(() => {
    const map = new Map<string, SecondaryNavItem[]>();
    for (const item of activeWorkspaceItems) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [activeWorkspaceItems]);

  const favoriteItems = useMemo(
    () =>
      favorites
        .map((href) => visibleItems.find((i) => i.href === href))
        .filter((x): x is SecondaryNavItem => Boolean(x)),
    [favorites, visibleItems]
  );

  const quickCreateOptions = useMemo(
    () => GLOBAL_QUICK_CREATE.filter((q) => q.roles.includes(user.role_id)),
    [user.role_id]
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

  // Keyboard shortcuts: Cmd/Ctrl + K for Smart Launcher, Alt+1..7 for workspaces
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((v) => !v);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-7]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const target = visibleWorkspaces[idx];
        if (target) {
          e.preventDefault();
          const dest =
            user.role_id === "creative_staff" && target.creativeDefaultHref
              ? target.creativeDefaultHref
              : target.defaultHref;
          setActiveWorkspace(target.id);
          if (dest !== pathname) setNavLoading(true);
          router.push(dest);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visibleWorkspaces, user.role_id, pathname, router]);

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

  const filteredPages = useMemo(() => {
    const q = cmdQuery.trim().toLowerCase();
    if (!q) return visibleItems.slice(0, 12);
    return visibleItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.workspace.toLowerCase().includes(q) ||
        (item.keywords || []).some((k) => k.toLowerCase().includes(q))
    );
  }, [visibleItems, cmdQuery]);

  const quickActions = useMemo(() => {
    const base: Array<{
      id: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      run: () => void;
    }> = [
      {
        id: "ask-ai",
        label: cmdQuery.trim()
          ? `Ask KC Live AI: "${cmdQuery.trim()}"`
          : "Ask KC Live AI (Open Assistant)",
        icon: Sparkles,
        run: () => {
          setCmdOpen(false);
          setAiOpen(true);
        },
      },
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
    for (const qc of quickCreateOptions.slice(0, 4)) {
      const QIcon = ICON_MAP[qc.iconName] || Plus;
      base.push({
        id: qc.id,
        label: qc.label,
        icon: QIcon,
        run: () => {
          setCmdOpen(false);
          setNavLoading(true);
          router.push(qc.href);
        },
      });
    }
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
  }, [theme, activeShift, user.role_id, cmdQuery, quickCreateOptions]);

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
        key: `page-${p.workspace}-${p.href}`,
        onSelect: () => {
          setCmdOpen(false);
          setActiveWorkspace(p.workspace);
          if (p.href !== `${pathname}${searchStr}`) setNavLoading(true);
          router.push(p.href);
        },
      });
    }
    for (const a of quickActions) {
      list.push({ key: `action-${a.id}`, onSelect: a.run });
    }
    return list;
  }, [orderMatches, filteredPages, quickActions, pathname, searchStr, router]);

  useEffect(() => {
    setCmdIndex(0);
  }, [cmdQuery, cmdOpen]);

  const mobilePrimary =
    user.role_id === "creative_staff"
      ? [
          { label: "Tasks", href: "/tasks", icon: ClipboardCheck },
          { label: "Content", href: "/content", icon: Film },
          { label: "Marketing", href: "/marketing", icon: Megaphone },
          { label: "Chat", href: "/chat", icon: MessageCircle },
        ]
      : [
          { label: "Home", href: "/", icon: Home },
          { label: "Orders", href: "/orders", icon: ShoppingBag },
          { label: "Marketing", href: "/marketing", icon: Megaphone },
          { label: "Team", href: "/chat", icon: MessageCircle },
        ];

  const isNavItemActive = (item: SecondaryNavItem) => {
    const [basePath, query] = item.href.split("?");
    if (query) {
      return pathname === basePath && searchStr.includes(query);
    }
    if (basePath === "/ai-studio" || basePath === "/reports" || basePath === "/settings" || basePath === "/team" || basePath === "/") {
      return pathname === basePath && !searchStr.includes("tab=") && !searchStr.includes("view=");
    }
    return pathname === basePath;
  };

  const getCountBadge = (item: SecondaryNavItem) => {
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
        className={`ml-auto inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${toneCls}`}
      >
        {val > 99 ? "99+" : val}
      </span>
    );
  };

  const getWorkspaceCount = (wsId: PrimaryWorkspaceId): number => {
    const ws = PRIMARY_WORKSPACES.find((w) => w.id === wsId);
    if (!ws?.countKeys) return 0;
    return ws.countKeys.reduce((acc, k) => acc + (navCounts[k] || 0), 0);
  };

  return (
    <Tooltip.Provider delayDuration={180}>
      <div className="flex min-h-screen w-full bg-canvas text-ink">
        {navLoading && <KcLoaderScreen label="Loading workspace…" overlay />}

        {/* LAYER 1: Compact Fixed Primary Navigation Rail */}
        <aside
          aria-label="Primary Workspace Rail"
          className="hidden md:flex w-[68px] shrink-0 flex-col items-center border-r border-rule bg-surface py-3"
        >
          <Link
            href={user.role_id === "creative_staff" ? "/tasks" : "/"}
            onClick={() => setActiveWorkspace("home")}
            className="mb-3 flex h-11 w-11 items-center justify-center rounded-[12px] border border-rule bg-panel/40 transition-colors hover:border-accent"
            title="KC Workspace by Siva Keerthivasan"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/kc-logo.png"
              alt="KC Logo"
              className="h-8 w-8 rounded-full object-contain"
            />
          </Link>

          <nav className="flex flex-1 flex-col items-center gap-1.5 px-1.5">
            {visibleWorkspaces.map((ws) => {
              const Icon = WORKSPACE_RAIL_ICONS[ws.id];
              const isActive = activeWorkspace === ws.id;
              const badgeCount = getWorkspaceCount(ws.id);
              const destHref =
                user.role_id === "creative_staff" && ws.creativeDefaultHref
                  ? ws.creativeDefaultHref
                  : ws.defaultHref;

              return (
                <Tooltip.Root key={ws.id}>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveWorkspace(ws.id);
                        if (secondaryCollapsed) setSecondaryCollapsed(false);
                        if (destHref !== pathname) {
                          setNavLoading(true);
                          router.push(destHref);
                        }
                      }}
                      aria-label={ws.label}
                      aria-current={isActive ? "page" : undefined}
                      className={`group relative flex w-[54px] flex-col items-center justify-center gap-0.5 rounded-[12px] py-2 transition-colors ${
                        isActive
                          ? "text-accent"
                          : "text-muted hover:bg-panel hover:text-ink"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="kc-rail-active"
                          transition={{ type: "spring", stiffness: 440, damping: 34 }}
                          className="absolute inset-0 rounded-[12px] border border-accent/20 bg-accent-soft"
                        />
                      )}
                      <span className="relative z-10 flex h-6 w-6 items-center justify-center">
                        <Icon className="h-[19px] w-[19px]" />
                        {badgeCount > 0 && (
                          <span className="absolute -right-1.5 -top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[9.5px] font-bold tabular-nums text-accent-ink">
                            {badgeCount > 9 ? "9+" : badgeCount}
                          </span>
                        )}
                      </span>
                      <span className="relative z-10 max-w-[50px] truncate text-[10px] font-medium leading-tight">
                        {ws.shortLabel}
                      </span>
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content
                      side="right"
                      sideOffset={10}
                      className="z-50 max-w-[230px] rounded-[12px] border border-rule bg-surface px-3.5 py-2.5 text-ink shadow-elevated"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[13px] font-semibold">{ws.label}</span>
                        <kbd className="rounded-[5px] border border-rule bg-panel px-1.5 py-0.5 text-[10.5px] text-subtle">
                          {ws.hotkey}
                        </kbd>
                      </div>
                      <p className="mt-0.5 text-[12px] text-muted">{ws.description}</p>
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              );
            })}
          </nav>

          {/* Rail Footer: User Profile & Quick Sign Out */}
          <div className="mt-2 flex flex-col items-center gap-2 border-t border-rule pt-2.5">
            <Tooltip.Root>
              <Tooltip.Trigger asChild>
                <Link
                  href="/profile"
                  className="rounded-full p-0.5 transition-transform hover:scale-105"
                  aria-label="User Profile"
                >
                  <UserAvatar
                    name={user.full_name}
                    initials={user.avatar_initials}
                    size="sm"
                    online={Boolean(activeShift)}
                  />
                </Link>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content
                  side="right"
                  sideOffset={10}
                  className="z-50 rounded-[10px] border border-rule bg-surface px-3 py-2 text-[12.5px] text-ink shadow-elevated"
                >
                  <div className="font-semibold">{user.full_name}</div>
                  <div className="text-[11.5px] text-muted">
                    {user.job_title || ROLE_LABELS[user.role_id]}
                  </div>
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>

            <button
              type="button"
              onClick={handleLogout}
              className="flex h-8 w-8 items-center justify-center rounded-[9px] text-muted transition-colors hover:bg-panel hover:text-crimson"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </aside>

        {/* LAYER 2: Contextual Secondary Sidebar */}
        {!secondaryCollapsed && (
          <aside
            aria-label={`${activeWorkspaceMeta.label} Navigation`}
            style={{ width: `${secondaryWidth}px` }}
            className="relative hidden md:flex shrink-0 flex-col border-r border-rule bg-surface/90"
          >
            {/* Brand + Workspace Header */}
            <div className="border-b border-rule px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <Link
                  href={user.role_id === "creative_staff" ? "/tasks" : "/"}
                  className="min-w-0"
                >
                  <BrandMark />
                </Link>
                <button
                  type="button"
                  onClick={() => setSecondaryCollapsed(true)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-panel hover:text-ink"
                  aria-label="Collapse secondary sidebar"
                  title="Collapse secondary sidebar"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-semibold uppercase tracking-[0.04em] text-accent">
                  {activeWorkspaceMeta.label}
                </span>
                <span className="text-[11px] text-subtle">{activeWorkspaceMeta.hotkey}</span>
              </div>

              {/* Contextual Search inside Secondary Sidebar */}
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
                <input
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder={`Filter ${activeWorkspaceMeta.shortLabel}…`}
                  className="h-[34px] w-full rounded-[9px] border border-rule bg-canvas pl-8 pr-7 text-[13.5px] text-ink outline-none transition-colors placeholder:text-subtle focus:border-accent"
                />
                {sidebarSearch && (
                  <button
                    type="button"
                    onClick={() => setSidebarSearch("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-subtle hover:text-ink"
                    aria-label="Clear sidebar filter"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Secondary Navigation Groups */}
            <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
              {/* Starred Favorites (only when unfiltered) */}
              {!sidebarSearch && favoriteItems.length > 0 && (
                <div>
                  <div className="mb-1 flex items-center gap-1.5 px-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-subtle">
                    <Star className="h-3 w-3 fill-amber text-amber" />
                    <span>Pinned</span>
                  </div>
                  <div className="space-y-0.5">
                    {favoriteItems.slice(0, 4).map((fav) => {
                      const FIcon = ICON_MAP[fav.iconName] || LayoutDashboard;
                      const active = isNavItemActive(fav);
                      return (
                        <Link
                          key={`fav-${fav.href}`}
                          href={fav.href}
                          onClick={() => setActiveWorkspace(fav.workspace)}
                          className={`flex items-center gap-2.5 rounded-[9px] px-2.5 py-1.5 text-[13.5px] transition-colors ${
                            active
                              ? "bg-accent-soft font-semibold text-accent"
                              : "text-muted hover:bg-panel hover:text-ink"
                          }`}
                        >
                          <FIcon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{fav.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              {groupedWorkspaceItems.length === 0 ? (
                <p className="px-3 py-4 text-[13px] text-muted">
                  No matching pages in {activeWorkspaceMeta.label}.
                </p>
              ) : (
                groupedWorkspaceItems.map(([groupTitle, groupItems]) => {
                  const isClosed = Boolean(collapsedGroups[`${activeWorkspace}:${groupTitle}`]);
                  return (
                    <div key={groupTitle}>
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedGroups((prev) => ({
                            ...prev,
                            [`${activeWorkspace}:${groupTitle}`]: !isClosed,
                          }))
                        }
                        className="mb-1 flex w-full items-center justify-between px-2.5 py-1 text-left text-[12px] font-semibold uppercase tracking-[0.04em] text-subtle transition-colors hover:text-ink"
                      >
                        <span>{groupTitle}</span>
                        {isClosed ? (
                          <ChevronRight className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <AnimatePresence initial={false}>
                        {!isClosed && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                            className="space-y-0.5 overflow-hidden"
                          >
                            {groupItems.map((item) => {
                              const Icon = ICON_MAP[item.iconName] || LayoutDashboard;
                              const active = isNavItemActive(item);
                              const isFav = favorites.includes(item.href);

                              return (
                                <div key={`${item.group}-${item.href}`} className="group/nav relative flex items-center">
                                  <Link
                                    href={item.href}
                                    className={`relative flex min-w-0 flex-1 items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-[14.5px] transition-colors ${
                                      active
                                        ? "bg-accent-soft font-semibold text-accent"
                                        : "font-medium text-muted hover:bg-panel hover:text-ink"
                                    }`}
                                  >
                                    <span
                                      className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px] ${
                                        active ? "bg-surface shadow-sm" : item.iconTileClass
                                      }`}
                                    >
                                      <Icon className="h-[15px] w-[15px]" />
                                    </span>
                                    <span className="truncate">{item.label}</span>
                                    {getCountBadge(item)}
                                  </Link>

                                  <button
                                    type="button"
                                    onClick={() => toggleFavorite(item.href)}
                                    aria-label={isFav ? `Unpin ${item.label}` : `Pin ${item.label}`}
                                    className={`ml-0.5 hidden h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-subtle transition-opacity hover:bg-panel hover:text-amber group-hover/nav:inline-flex ${
                                      isFav ? "!inline-flex text-amber" : ""
                                    }`}
                                  >
                                    <Star className={`h-3.5 w-3.5 ${isFav ? "fill-amber" : ""}`} />
                                  </button>
                                </div>
                              );
                            })}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  );
                })
              )}

              {/* Recently Visited */}
              {!sidebarSearch && recentPages.length > 0 && (
                <div className="border-t border-rule pt-3">
                  <div className="mb-1.5 px-2.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-subtle">
                    Recent
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-1.5">
                    {recentPages.slice(0, 4).map((rp) => (
                      <Link
                        key={rp.href}
                        href={rp.href}
                        className="max-w-full truncate rounded-[7px] border border-rule bg-panel/60 px-2 py-1 text-[12px] font-medium text-muted transition-colors hover:border-accent hover:text-ink"
                      >
                        {rp.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </nav>

            {/* Resizable Edge Handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize sidebar"
              onMouseDown={() => {
                resizingRef.current = true;
                document.body.style.cursor = "col-resize";
                document.body.style.userSelect = "none";
              }}
              className="absolute bottom-0 right-0 top-0 w-1 cursor-col-resize transition-colors hover:bg-accent/40"
            />
          </aside>
        )}

        {/* Main Workspace Container */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex h-[60px] items-center justify-between gap-2 border-b border-rule bg-surface px-3 sm:px-5 md:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              {/* Show compact brand mark on mobile or when secondary sidebar is collapsed */}
              <Link
                href={user.role_id === "creative_staff" ? "/tasks" : "/"}
                className={secondaryCollapsed ? "shrink-0" : "md:hidden shrink-0"}
              >
                <BrandMark compact />
              </Link>

              {secondaryCollapsed && (
                <button
                  type="button"
                  onClick={() => setSecondaryCollapsed(false)}
                  className="hidden md:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] border border-rule bg-surface text-muted transition-colors hover:bg-panel hover:text-ink"
                  aria-label="Expand secondary sidebar"
                  title="Expand secondary sidebar"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}

              {/* Smart Workspace Launcher Trigger */}
              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className="flex h-10 min-w-0 flex-1 max-w-[340px] items-center justify-between gap-2 rounded-[10px] border border-rule bg-canvas px-3 text-[14px] text-muted transition-colors hover:border-rule-strong hover:text-ink"
                aria-label="Open global search and command palette"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Search className="h-4 w-4 shrink-0" />
                  <span className="truncate sm:hidden">Search…</span>
                  <span className="hidden truncate sm:inline">
                    Smart Launcher — pages, orders, AI…
                  </span>
                </span>
                <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded-[6px] border border-rule bg-surface px-1.5 py-0.5 text-[11px] font-medium text-subtle">
                  <Command className="h-2.5 w-2.5" />K
                </kbd>
              </button>

              {/* Global Quick Create (+ Create) */}
              {quickCreateOptions.length > 0 && (
                <DropdownMenu.Root>
                  <DropdownMenu.Trigger asChild>
                    <button
                      type="button"
                      className="hidden sm:inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-accent px-3.5 text-[14px] font-semibold text-accent-ink shadow-sm transition-colors hover:bg-accent-hover"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Create</span>
                    </button>
                  </DropdownMenu.Trigger>
                  <DropdownMenu.Portal>
                    <DropdownMenu.Content
                      align="start"
                      sideOffset={8}
                      className="z-50 w-[290px] rounded-[14px] border border-rule bg-surface p-1.5 shadow-modal animate-kc-pop-in"
                    >
                      <div className="px-2.5 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.04em] text-subtle">
                        Quick Create
                      </div>
                      {quickCreateOptions.map((qc) => {
                        const QIcon = ICON_MAP[qc.iconName] || Plus;
                        return (
                          <DropdownMenu.Item
                            key={qc.id}
                            onSelect={() => {
                              setNavLoading(true);
                              router.push(qc.href);
                            }}
                            className="flex cursor-pointer items-start gap-2.5 rounded-[10px] px-2.5 py-2 outline-none hover:bg-panel"
                          >
                            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] bg-accent-soft text-accent">
                              <QIcon className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13.5px] font-semibold text-ink">
                                {qc.label}
                              </span>
                              <span className="block text-[12px] text-muted">
                                {qc.description}
                              </span>
                            </span>
                          </DropdownMenu.Item>
                        );
                      })}
                    </DropdownMenu.Content>
                  </DropdownMenu.Portal>
                </DropdownMenu.Root>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Attendance Shift Pill */}
              <button
                type="button"
                onClick={handleClockToggle}
                className={`hidden xl:inline-flex h-9 items-center gap-1.5 rounded-[9px] px-3 text-[13px] font-medium transition-all active:scale-[0.98] ${
                  activeShift
                    ? "bg-emerald-soft text-emerald border border-emerald/20"
                    : "bg-panel text-ink hover:bg-panel-hover"
                }`}
                title={activeShift ? "Click to Clock Out" : "Click to Clock In"}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    activeShift ? "bg-emerald animate-pulse" : "bg-subtle"
                  }`}
                />
                <span>
                  {activeShift
                    ? `In · ${getIstTimeHHMM(new Date(activeShift.login_at))}`
                    : "Clock in"}
                </span>
              </button>

              {isDevFixture && (
                <select
                  aria-label="Switch active role (Dev Fixture)"
                  disabled={switchingRole}
                  value={user.email}
                  onChange={(e) => handleDevRoleSwitch(e.target.value)}
                  className="hidden sm:inline-block h-9 rounded-[9px] border border-amber/30 bg-amber-soft px-2.5 text-[12.5px] font-medium text-ink outline-none max-w-[165px]"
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
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-[9px] text-muted transition-colors hover:bg-panel hover:text-ink"
                  aria-label="Notifications"
                  title="Notifications"
                >
                  <Bell className="h-[18px] w-[18px]" />
                  {navCounts.notifications > 0 && (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface" />
                  )}
                </Link>
              )}

              {/* IST Clock */}
              <span className="hidden 2xl:inline-block px-1 text-[13px] font-medium tabular-nums text-muted">
                {istClock || "— IST"}
              </span>

              {/* Global Live AI (Ask This Page) */}
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-rule bg-surface px-3 text-[13.5px] font-medium text-ink transition-colors hover:border-accent hover:text-accent"
                aria-label="Open Live AI Analyst"
              >
                <Sparkles className="h-4 w-4 text-accent" />
                <span className="hidden sm:inline">Ask AI</span>
              </button>

              {/* Display Density, Font Scale & Theme Popover */}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 rounded-[9px] border border-rule bg-surface px-2.5 text-[13px] font-medium text-muted transition-colors hover:bg-panel hover:text-ink"
                    aria-label="Display & theme settings"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    <span className="hidden lg:inline">View</span>
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={8}
                    className="z-50 w-[250px] rounded-[14px] border border-rule bg-surface p-2.5 shadow-modal animate-kc-pop-in space-y-3"
                  >
                    <div>
                      <div className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-subtle">
                        Theme
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: "light", label: "Light", icon: Sun },
                            { id: "dark", label: "Dark", icon: Moon },
                            { id: "system", label: "Auto", icon: Monitor },
                          ] as Array<{
                            id: ThemePreference;
                            label: string;
                            icon: React.ComponentType<{ className?: string }>;
                          }>
                        ).map((opt) => {
                          const TIcon = opt.icon;
                          const active = theme === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setTheme(opt.id)}
                              className={`flex items-center justify-center gap-1 rounded-[8px] border py-1.5 text-[12.5px] font-medium ${
                                active
                                  ? "border-accent/40 bg-accent-soft text-accent"
                                  : "border-rule bg-canvas text-muted hover:text-ink"
                              }`}
                            >
                              <TIcon className="h-3.5 w-3.5" />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-subtle">
                        Display Density
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(["compact", "comfortable", "spacious"] as DisplayDensity[]).map(
                          (d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setDensity(d)}
                              className={`rounded-[8px] border py-1.5 text-[12px] font-medium capitalize ${
                                density === d
                                  ? "border-accent/40 bg-accent-soft text-accent"
                                  : "border-rule bg-canvas text-muted hover:text-ink"
                              }`}
                            >
                              {d}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 px-1 text-[11.5px] font-semibold uppercase tracking-wide text-subtle">
                        Font Scale ({Math.round(fontScale * 100)}%)
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {([0.92, 1, 1.08, 1.15] as FontScaleOption[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setFontScale(s)}
                            className={`rounded-[8px] border py-1.5 text-[12px] font-medium tabular-nums ${
                              fontScale === s
                                ? "border-accent/40 bg-accent-soft text-accent"
                                : "border-rule bg-canvas text-muted hover:text-ink"
                            }`}
                          >
                            {Math.round(s * 100)}%
                          </button>
                        ))}
                      </div>
                    </div>
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>

              {/* Profile Link */}
              <Link
                href="/profile"
                className="inline-flex h-9 items-center gap-2 rounded-[9px] border border-rule bg-surface pl-1.5 pr-2.5 text-[13.5px] font-medium text-ink transition-colors hover:bg-panel"
              >
                <UserAvatar name={user.full_name} initials={user.avatar_initials} size="xs" />
                <span className="hidden sm:inline truncate max-w-[110px]">
                  {user.full_name}
                </span>
              </Link>
            </div>
          </header>

          <main className="flex min-w-0 flex-1 flex-col justify-between pb-24 md:pb-4">
            <div className="mx-auto w-full max-w-[1680px] px-4 py-6 sm:px-6 lg:px-8">
              {children}
            </div>
            <footer className="mt-8 border-t border-rule bg-surface/60 px-4 py-3.5 text-center text-[12.5px] text-muted sm:px-6 lg:px-8">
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
            aria-label="Open workspace switcher"
          >
            <span className="flex h-7 w-11 items-center justify-center">
              <Menu className="h-4 w-4" />
            </span>
            <span>Workspaces</span>
          </button>
        </nav>

        {/* Mobile Dual-Layer Workspace Drawer */}
        <Dialog.Root open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
            <Dialog.Content className="fixed bottom-0 left-0 right-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-[20px] border-t border-rule bg-surface p-5 text-ink shadow-modal animate-kc-pop-in">
              <div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
                <div className="flex items-center gap-2.5">
                  <UserAvatar name={user.full_name} initials={user.avatar_initials} size="md" />
                  <div>
                    <Dialog.Title className="text-[15px] font-semibold">
                      {user.full_name}
                    </Dialog.Title>
                    <p className="text-[12.5px] text-muted">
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

              {/* Workspace Tabs in Mobile Drawer */}
              <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1">
                {visibleWorkspaces.map((ws) => {
                  const active = activeWorkspace === ws.id;
                  return (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={() => setActiveWorkspace(ws.id)}
                      className={`shrink-0 rounded-[9px] border px-3 py-1.5 text-[13px] font-medium ${
                        active
                          ? "border-accent/40 bg-accent-soft text-accent"
                          : "border-rule bg-canvas text-muted"
                      }`}
                    >
                      {ws.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4">
                {groupedWorkspaceItems.map(([groupTitle, groupItems]) => (
                  <div key={groupTitle}>
                    <div className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-muted">
                      {groupTitle}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {groupItems.map((item) => {
                        const Icon = ICON_MAP[item.iconName] || LayoutDashboard;
                        const active = isNavItemActive(item);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setMobileSheetOpen(false)}
                            className={`flex items-center gap-2 rounded-[10px] border px-3 py-2.5 text-[13.5px] font-medium ${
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
                ))}

                <div className="grid grid-cols-2 gap-2 border-t border-rule pt-3">
                  <button
                    type="button"
                    onClick={handleClockToggle}
                    className="flex h-10 items-center justify-center gap-2 rounded-[10px] bg-panel text-[14px] font-medium text-ink"
                  >
                    <CheckSquare className="h-4 w-4" />
                    <span>{activeShift ? "Clock Out" : "Clock In"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex h-10 items-center justify-center gap-2 rounded-[10px] bg-crimson-soft text-[14px] font-medium text-crimson"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {/* Smart Workspace Launcher / Global Command Palette (Ctrl/Cmd + K) */}
        <Dialog.Root open={cmdOpen} onOpenChange={setCmdOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
            <Dialog.Content className="fixed left-1/2 top-[11%] z-50 w-[calc(100vw-24px)] max-w-2xl -translate-x-1/2 overflow-hidden rounded-[20px] border border-rule bg-surface text-ink shadow-modal animate-kc-pop-in">
              <Dialog.Title className="sr-only">Smart Workspace Launcher</Dialog.Title>
              <div className="flex items-center gap-2.5 border-b border-rule px-4 py-3.5">
                <Search className="h-[18px] w-[18px] shrink-0 text-muted" />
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
                  placeholder="Jump to page, create campaign, open overdue orders, or ask KC Live AI…"
                  className="w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-subtle"
                />
                <Dialog.Close
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted hover:bg-panel hover:text-ink"
                  aria-label="Close command palette"
                >
                  <X className="h-4 w-4" />
                </Dialog.Close>
              </div>
              <div className="max-h-[62vh] space-y-3 overflow-y-auto p-2.5">
                {(() => {
                  let runningIdx = 0;
                  return (
                    <>
                      {orderMatches.length > 0 && (
                        <div>
                          <div className="px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-wide text-subtle">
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
                                className={`flex w-full items-center justify-between rounded-[10px] px-3 py-2 text-left text-[14px] transition-colors ${
                                  active ? "bg-accent-soft text-accent" : "hover:bg-panel"
                                }`}
                              >
                                <span className="font-semibold tabular-nums">
                                  {o.shopify_order_number}
                                </span>
                                <span className="truncate px-2 text-muted">{o.customer_name}</span>
                                <span className="text-[12px] font-medium capitalize">
                                  {o.internal_status.replace(/_/g, " ")}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {filteredPages.length > 0 && (
                        <div>
                          <div className="px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-wide text-subtle">
                            Workspaces &amp; Tools
                          </div>
                          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                            {filteredPages.map((item) => {
                              const Icon = ICON_MAP[item.iconName] || LayoutDashboard;
                              const idx = runningIdx++;
                              const active = idx === cmdIndex;
                              return (
                                <button
                                  key={`${item.workspace}-${item.href}`}
                                  type="button"
                                  onMouseEnter={() => setCmdIndex(idx)}
                                  onClick={() => {
                                    setCmdOpen(false);
                                    setActiveWorkspace(item.workspace);
                                    if (item.href !== `${pathname}${searchStr}`) {
                                      setNavLoading(true);
                                    }
                                    router.push(item.href);
                                  }}
                                  className={`flex items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[14px] transition-colors ${
                                    active
                                      ? "bg-accent-soft font-medium text-accent"
                                      : "hover:bg-panel"
                                  }`}
                                >
                                  <Icon className="h-4 w-4 shrink-0" />
                                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                  <span className="text-[11px] text-subtle capitalize">
                                    {item.workspace.replace(/_/g, " ")}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {quickActions.length > 0 && (
                        <div>
                          <div className="px-2.5 py-1 text-[11.5px] font-semibold uppercase tracking-wide text-subtle">
                            Quick Create &amp; Actions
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
                                className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[14px] transition-colors ${
                                  active
                                    ? "bg-accent-soft font-medium text-accent"
                                    : "hover:bg-panel"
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
              <div className="flex items-center justify-between border-t border-rule bg-panel/60 px-4 py-2.5 text-[12px] text-muted">
                <span>↑ ↓ navigate · Enter open · Alt+1..7 switch workspace</span>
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
