"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Activity,
  BarChart3,
  Bell,
  Briefcase,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Command,
  CreditCard,
  Film,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  Monitor,
  Moon,
  PackageX,
  PanelLeftClose,
  PanelLeftOpen,
  PauseCircle,
  Search,
  Settings,
  Sliders,
  Store,
  Sun,
  Timer,
  User,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { KcLoaderScreen } from "@/components/kc-loader";
import { useTheme } from "@/components/theme-provider";
import { useToast } from "@/components/toast-provider";
import { ROLE_LABELS } from "@/lib/rbac";
import { getIstTimeHHMM } from "@/lib/timezone";
import type { AttendanceSession, Order, Profile, UserRole } from "@/lib/types";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  category: "order_desk" | "team_hub";
  roles: UserRole[];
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
  // Category 1: Order Desk
  { label: "Overview", href: "/", icon: LayoutDashboard, category: "order_desk", roles: ALL_OPS },
  { label: "My Workspace", href: "/workspace", icon: Briefcase, category: "order_desk", roles: ALL_OPS },
  { label: "All Orders", href: "/orders", icon: ListOrdered, category: "order_desk", roles: ALL_OPS },
  { label: "Unfulfilled", href: "/orders/unfulfilled", icon: PackageX, category: "order_desk", roles: ALL_OPS },
  { label: "Payment Pending", href: "/orders/payment-pending", icon: CreditCard, category: "order_desk", roles: ALL_OPS },
  { label: "Overdue", href: "/orders/overdue", icon: Clock, category: "order_desk", roles: ALL_OPS },
  { label: "On Hold", href: "/orders/on-hold", icon: PauseCircle, category: "order_desk", roles: ALL_OPS },
  { label: "Reports & Analytics", href: "/reports", icon: BarChart3, category: "order_desk", roles: ALL_MGMT },
  { label: "Shopify Integration", href: "/integrations/shopify", icon: Store, category: "order_desk", roles: ALL_MGMT },
  { label: "WhatsApp Integration", href: "/integrations/whatsapp", icon: MessageSquare, category: "order_desk", roles: ALL_MGMT },

  // Category 2: Team & Creative Hub
  { label: "Tasks & Updates", href: "/tasks", icon: ClipboardCheck, category: "team_hub", roles: ALL_TEAM },
  { label: "Content Studio", href: "/content", icon: Film, category: "team_hub", roles: ALL_TEAM },
  { label: "Attendance & Shifts", href: "/attendance", icon: Timer, category: "team_hub", roles: ALL_TEAM },
  { label: "Team Chat", href: "/chat", icon: MessageCircle, category: "team_hub", roles: ALL_TEAM },
  { label: "Team Directory", href: "/team", icon: Users, category: "team_hub", roles: ALL_MGMT },
  { label: "Notifications", href: "/notifications", icon: Bell, category: "team_hub", roles: ALL_OPS },
  { label: "Activity Logs", href: "/activity", icon: Activity, category: "team_hub", roles: ALL_MGMT },
  { label: "Automation", href: "/settings/automation", icon: Sliders, category: "team_hub", roles: ALL_MGMT },
  { label: "General Settings", href: "/settings", icon: Settings, category: "team_hub", roles: ALL_MGMT },
  { label: "User Profile", href: "/profile", icon: User, category: "team_hub", roles: ALL_TEAM },
];

export function AppShell({
  user,
  isDevFixture,
  children,
}: {
  user: Profile;
  isDevFixture: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { pushToast } = useToast();
  const [collapsed, setCollapsed] = useState(false);
  const [orderDeskOpen, setOrderDeskOpen] = useState(true);
  const [teamHubOpen, setTeamHubOpen] = useState(true);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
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

  const filteredPages = visibleNav.filter((item) =>
    item.label.toLowerCase().includes(cmdQuery.trim().toLowerCase())
  );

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

  const renderCategory = (
    title: string,
    items: NavItem[],
    isOpen: boolean,
    toggle: () => void,
    accentLabel: string
  ) => {
    if (items.length === 0) return null;
    return (
      <div className="mb-2 border-b border-rule pb-2 last:border-b-0">
        {!collapsed && (
          <button
            type="button"
            onClick={toggle}
            className="flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-panel/60"
          >
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
              {title}
            </span>
            <span className="flex items-center gap-1 font-mono text-[9px] text-subtle">
              <span>{accentLabel}</span>
              {isOpen ? (
                <ChevronDown className="h-3 w-3" />
              ) : (
                <ChevronRight className="h-3 w-3" />
              )}
            </span>
          </button>
        )}
        {(collapsed || isOpen) && (
          <div className="mt-0.5 space-y-0.5 px-1.5">
            {items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={collapsed ? item.label : undefined}
                  className={`flex items-center gap-2.5 border-l-2 px-2.5 py-1.5 text-[13px] transition-colors ${
                    active
                      ? "border-accent bg-panel font-semibold text-ink"
                      : "border-transparent text-muted hover:bg-panel-hover hover:text-ink"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      {navLoading && <KcLoaderScreen label="Loading Workspace…" overlay />}
      {/* Desktop / Tablet Sidebar split into 2 categories */}
      <aside
        className={`hidden md:flex shrink-0 flex-col border-r border-rule bg-surface transition-[width] duration-150 ${
          collapsed ? "w-14" : "w-[244px]"
        }`}
      >
        <div className="flex h-12 items-center justify-between border-b border-rule px-3">
          <Link href={user.role_id === "creative_staff" ? "/tasks" : "/"} className="min-w-0">
            <BrandMark compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex h-7 w-7 items-center justify-center text-muted hover:bg-panel hover:text-ink"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-2" aria-label="Main navigation">
          {renderCategory(
            "1 · Order Desk",
            orderDeskItems,
            orderDeskOpen,
            () => setOrderDeskOpen((v) => !v),
            `${orderDeskItems.length}`
          )}
          {renderCategory(
            "2 · Team & Creative Hub",
            teamHubItems,
            teamHubOpen,
            () => setTeamHubOpen((v) => !v),
            `${teamHubItems.length}`
          )}
        </nav>

        <div className="border-t border-rule p-2.5">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <Link href="/profile" className="min-w-0 flex-1 hover:opacity-80">
                <div className="truncate text-[12px] font-semibold text-ink">
                  {user.full_name}
                </div>
                <div className="truncate font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  {user.job_title || ROLE_LABELS[user.role_id]}
                </div>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-7 w-7 items-center justify-center border border-rule text-muted hover:bg-panel hover:text-crimson"
                aria-label="Sign out"
                title="Sign out & record logout time"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleLogout}
              className="mx-auto flex h-8 w-8 items-center justify-center border border-rule text-muted hover:bg-panel hover:text-crimson"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between gap-2 border-b border-rule bg-surface px-3 md:px-5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href={user.role_id === "creative_staff" ? "/tasks" : "/"} className="md:hidden">
              <BrandMark compact />
            </Link>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-8 w-full max-w-[240px] items-center justify-between gap-2 border border-rule bg-canvas px-2.5 text-[12px] text-muted hover:border-rule-strong hover:text-ink sm:w-60"
              aria-label="Open global search and command palette"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Search pages, orders…</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 border border-rule bg-surface px-1 font-mono text-[10px] text-subtle">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={handleClockToggle}
              className={`hidden md:inline-flex h-8 items-center gap-1.5 border px-2 font-mono text-[10px] uppercase ${
                activeShift
                  ? "border-emerald/40 bg-emerald-soft text-emerald"
                  : "border-rule bg-canvas text-muted hover:text-ink"
              }`}
              title={activeShift ? "Click to Clock Out" : "Click to Clock In"}
            >
              <Timer className="h-3 w-3" />
              <span>
                {activeShift
                  ? `IN ${getIstTimeHHMM(new Date(activeShift.login_at))}`
                  : "Clock In"}
              </span>
            </button>

            {isDevFixture && (
              <select
                aria-label="Switch active role (Dev Fixture)"
                disabled={switchingRole}
                value={user.email}
                onChange={(e) => handleDevRoleSwitch(e.target.value)}
                className="hidden sm:inline-block h-8 border border-amber/50 bg-amber-soft px-2 font-mono text-[10px] uppercase text-ink outline-none max-w-[175px]"
              >
                <option value="lead@kchinnadurai.in">Team Lead · Deepak</option>
                <option value="kanish@kchinnadurai.in">Ecom Mgr · Kanish</option>
                <option value="md@kchinnadurai.in">MD · Siva Keerthivasan</option>
                <option value="sasi@kchinnadurai.in">Orders · Sasi</option>
                <option value="nithya@kchinnadurai.in">Orders · Nithiya</option>
                <option value="kumutha@kchinnadurai.in">Orders · Kumutha</option>
                <option value="sorimuthu@kchinnadurai.in">Editor · Sori Muthu</option>
                <option value="sakthi@kchinnadurai.in">Camera · Sakthi</option>
              </select>
            )}

            <span className="hidden xl:inline-block font-mono text-[11px] tabular-nums text-muted">
              {istClock || "— IST"}
            </span>
            <button
              type="button"
              onClick={cycleTheme}
              className="inline-flex h-8 items-center gap-1.5 border border-rule bg-canvas px-2 text-[11px] font-mono uppercase tracking-[0.06em] text-muted hover:border-rule-strong hover:text-ink"
              aria-label={`Switch theme (current: ${theme})`}
            >
              {theme === "light" && <Sun className="h-3.5 w-3.5" />}
              {theme === "dark" && <Moon className="h-3.5 w-3.5" />}
              {theme === "system" && <Monitor className="h-3.5 w-3.5" />}
              <span className="hidden lg:inline">{theme}</span>
            </button>
            <Link
              href="/profile"
              className="inline-flex h-8 items-center gap-1.5 border border-rule bg-panel px-2 font-mono text-[11px] font-medium text-ink hover:border-rule-strong"
            >
              <span>{user.avatar_initials}</span>
              <span className="hidden xl:inline text-muted">
                {user.job_title || ROLE_LABELS[user.role_id]}
              </span>
            </Link>
          </div>
        </header>

        <main className="min-w-0 flex-1 pb-20 md:pb-6">
          <div className="mx-auto w-full max-w-[1680px] px-3 py-4 sm:px-5 md:py-5">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation (< 768px) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-5 border-t border-rule bg-surface md:hidden"
        aria-label="Mobile navigation"
      >
        {mobilePrimary.map((item) => {
          const Icon = item.icon;
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${
                active ? "text-accent font-semibold" : "text-muted"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[60px]">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileSheetOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 text-[10px] text-muted"
          aria-label="More navigation pages"
        >
          <Menu className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile Overflow Navigation Drawer (2 Categories) */}
      <Dialog.Root open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40" />
          <Dialog.Content className="fixed bottom-0 left-0 right-0 z-50 max-h-[82vh] overflow-y-auto border-t border-rule-strong bg-surface p-4 text-ink">
            <div className="mb-3 flex items-center justify-between border-b border-rule pb-2.5">
              <div>
                <Dialog.Title className="text-[14px] font-semibold">
                  KC Order Desk Navigation
                </Dialog.Title>
                <p className="font-mono text-[10px] uppercase text-muted">
                  {user.full_name} · {user.job_title || ROLE_LABELS[user.role_id]}
                </p>
              </div>
              <Dialog.Close className="p-1 text-muted hover:text-ink" aria-label="Close menu">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <div className="space-y-4">
              {orderDeskItems.length > 0 && (
                <div>
                  <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                    1 · Order Desk
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {orderDeskItems.map((item) => {
                      const Icon = item.icon;
                      const active = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMobileSheetOpen(false)}
                          className={`flex items-center gap-2 border px-2.5 py-2 text-[12px] ${
                            active
                              ? "border-accent bg-accent-soft font-semibold text-accent"
                              : "border-rule bg-canvas text-ink"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-accent">
                  2 · Team &amp; Creative Hub
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {teamHubItems.map((item) => {
                    const Icon = item.icon;
                    const active = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileSheetOpen(false)}
                        className={`flex items-center gap-2 border px-2.5 py-2 text-[12px] ${
                          active
                            ? "border-accent bg-accent-soft font-semibold text-accent"
                            : "border-rule bg-canvas text-ink"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleClockToggle}
                  className="flex items-center justify-center gap-2 border border-rule-strong bg-panel py-2 text-[12px] font-medium"
                >
                  <CheckSquare className="h-4 w-4" />
                  <span>{activeShift ? "Clock Out" : "Clock In"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center justify-center gap-2 border border-crimson/40 bg-crimson-soft py-2 text-[12px] font-medium text-crimson"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {/* Global Command Palette (Ctrl+K) */}
      <Dialog.Root open={cmdOpen} onOpenChange={setCmdOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40" />
          <Dialog.Content className="fixed left-1/2 top-[12%] z-50 w-[calc(100vw-24px)] max-w-xl -translate-x-1/2 border border-rule-strong bg-surface text-ink">
            <Dialog.Title className="sr-only">Command Palette</Dialog.Title>
            <div className="flex items-center gap-2 border-b border-rule px-3 py-2.5">
              <Search className="h-4 w-4 text-muted" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to page or search order #KC-4081, customer, SKU…"
                className="w-full bg-transparent text-[13px] text-ink outline-none placeholder:text-subtle"
              />
              <Dialog.Close className="text-muted hover:text-ink" aria-label="Close command palette">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <div className="max-h-[60vh] overflow-y-auto p-2">
              {orderMatches.length > 0 && (
                <div className="mb-3">
                  <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">
                    Matching Orders
                  </div>
                  {orderMatches.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        setNavLoading(true);
                        router.push(`/orders?search=${encodeURIComponent(o.shopify_order_number)}`);
                      }}
                      className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[13px] hover:bg-panel"
                    >
                      <span className="font-mono font-semibold">{o.shopify_order_number}</span>
                      <span className="truncate px-2 text-muted">{o.customer_name}</span>
                      <span className="font-mono text-[11px] uppercase text-accent">
                        {o.internal_status.replace(/_/g, " ")}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">
                Navigation ({filteredPages.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-0.5">
                {filteredPages.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.href}
                      type="button"
                      onClick={() => {
                        setCmdOpen(false);
                        if (item.href !== pathname) setNavLoading(true);
                        router.push(item.href);
                      }}
                      className="flex items-center gap-2.5 px-2.5 py-2 text-left text-[13px] hover:bg-panel"
                    >
                      <Icon className="h-3.5 w-3.5 text-muted" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
