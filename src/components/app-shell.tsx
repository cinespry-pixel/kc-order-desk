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
  Clock,
  Command,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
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
  User,
  Users,
  X,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { useTheme } from "@/components/theme-provider";
import { ROLE_LABELS } from "@/lib/rbac";
import { getIstTimeHHMM } from "@/lib/timezone";
import type { Order, Profile, UserRole } from "@/lib/types";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  section: "Operations" | "Queues" | "Governance" | "Integrations" | "System";
  roles: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: "Overview", href: "/", icon: LayoutDashboard, section: "Operations", roles: ["managing_director", "team_lead", "staff"] },
  { label: "My Workspace", href: "/workspace", icon: Briefcase, section: "Operations", roles: ["managing_director", "team_lead", "staff"] },
  { label: "All Orders", href: "/orders", icon: ListOrdered, section: "Queues", roles: ["managing_director", "team_lead", "staff"] },
  { label: "Unfulfilled", href: "/orders/unfulfilled", icon: PackageX, section: "Queues", roles: ["managing_director", "team_lead", "staff"] },
  { label: "Payment Pending", href: "/orders/payment-pending", icon: CreditCard, section: "Queues", roles: ["managing_director", "team_lead", "staff"] },
  { label: "Overdue", href: "/orders/overdue", icon: Clock, section: "Queues", roles: ["managing_director", "team_lead", "staff"] },
  { label: "On Hold", href: "/orders/on-hold", icon: PauseCircle, section: "Queues", roles: ["managing_director", "team_lead", "staff"] },
  { label: "Team Management", href: "/team", icon: Users, section: "Governance", roles: ["managing_director", "team_lead"] },
  { label: "Reports & Analytics", href: "/reports", icon: BarChart3, section: "Governance", roles: ["managing_director", "team_lead"] },
  { label: "Notification Center", href: "/notifications", icon: Bell, section: "Governance", roles: ["managing_director", "team_lead", "staff"] },
  { label: "Activity Logs", href: "/activity", icon: Activity, section: "Governance", roles: ["managing_director", "team_lead"] },
  { label: "Shopify Integration", href: "/integrations/shopify", icon: Store, section: "Integrations", roles: ["managing_director", "team_lead"] },
  { label: "WhatsApp Integration", href: "/integrations/whatsapp", icon: MessageSquare, section: "Integrations", roles: ["managing_director", "team_lead"] },
  { label: "Automation Settings", href: "/settings/automation", icon: Sliders, section: "System", roles: ["managing_director", "team_lead"] },
  { label: "General Settings", href: "/settings", icon: Settings, section: "System", roles: ["managing_director", "team_lead"] },
  { label: "User Profile", href: "/profile", icon: User, section: "System", roles: ["managing_director", "team_lead", "staff"] },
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
  const [collapsed, setCollapsed] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [orderMatches, setOrderMatches] = useState<Order[]>([]);
  const [istClock, setIstClock] = useState("");
  const [switchingRole, setSwitchingRole] = useState(false);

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

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => item.roles.includes(user.role_id)),
    [user.role_id]
  );

  const sections = useMemo(() => {
    const order: NavItem["section"][] = [
      "Operations",
      "Queues",
      "Governance",
      "Integrations",
      "System",
    ];
    return order
      .map((sec) => ({
        title: sec,
        items: visibleNav.filter((i) => i.section === sec),
      }))
      .filter((g) => g.items.length > 0);
  }, [visibleNav]);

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

  const mobilePrimary = [
    { label: "Overview", href: "/", icon: LayoutDashboard },
    { label: "Orders", href: "/orders", icon: ListOrdered },
    { label: "My Desk", href: "/workspace", icon: CheckSquare },
    {
      label: user.role_id === "staff" ? "Alerts" : "Reports",
      href: user.role_id === "staff" ? "/notifications" : "/reports",
      icon: user.role_id === "staff" ? Bell : BarChart3,
    },
  ];

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      {/* Desktop / Tablet Sidebar */}
      <aside
        className={`hidden md:flex shrink-0 flex-col border-r border-rule bg-surface transition-[width] duration-150 ${
          collapsed ? "w-14" : "w-[236px]"
        }`}
      >
        <div className="flex h-12 items-center justify-between border-b border-rule px-3">
          <Link href="/" className="min-w-0">
            <BrandMark compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex h-7 w-7 items-center justify-center text-muted hover:bg-panel hover:text-ink"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto py-2" aria-label="Main navigation">
          {sections.map((group) => (
            <div key={group.title} className="mb-3">
              {!collapsed && (
                <div className="px-3.5 py-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-subtle">
                  {group.title}
                </div>
              )}
              <div className="space-y-0.5 px-1.5">
                {group.items.map((item) => {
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
            </div>
          ))}
        </nav>

        <div className="border-t border-rule p-2.5">
          {!collapsed ? (
            <div className="flex items-center justify-between gap-2">
              <Link href="/profile" className="min-w-0 flex-1 hover:opacity-80">
                <div className="truncate text-[12px] font-semibold text-ink">
                  {user.full_name}
                </div>
                <div className="truncate font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                  {ROLE_LABELS[user.role_id]}
                </div>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex h-7 w-7 items-center justify-center border border-rule text-muted hover:bg-panel hover:text-crimson"
                aria-label="Sign out"
                title="Sign out"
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
            <Link href="/" className="md:hidden">
              <BrandMark compact />
            </Link>
            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex h-8 w-full max-w-[260px] items-center justify-between gap-2 border border-rule bg-canvas px-2.5 text-[12px] text-muted hover:border-rule-strong hover:text-ink sm:w-64"
              aria-label="Open global search and command palette"
            >
              <span className="flex items-center gap-1.5 truncate">
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Search orders, pages…</span>
              </span>
              <kbd className="hidden sm:inline-flex items-center gap-0.5 border border-rule bg-surface px-1 font-mono text-[10px] text-subtle">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {isDevFixture && (
              <select
                aria-label="Switch active role (Dev Fixture)"
                disabled={switchingRole}
                value={user.email}
                onChange={(e) => handleDevRoleSwitch(e.target.value)}
                className="hidden sm:inline-block h-8 border border-amber/50 bg-amber-soft px-2 font-mono text-[10px] uppercase text-ink outline-none"
              >
                <option value="lead@kchinnadurai.in">Team Lead · Deepak</option>
                <option value="md@kchinnadurai.in">MD · Siva Keerthivasan</option>
                <option value="sasi@kchinnadurai.in">Order Proc · Sasi</option>
                <option value="nithya@kchinnadurai.in">Order Proc · Nithiya</option>
                <option value="kumutha@kchinnadurai.in">Order Proc · Kumutha</option>
              </select>
            )}
            <span className="hidden lg:inline-block font-mono text-[11px] tabular-nums text-muted">
              {istClock || "— IST"}
            </span>
            <button
              type="button"
              onClick={cycleTheme}
              className="inline-flex h-8 items-center gap-1.5 border border-rule bg-canvas px-2 text-[11px] font-mono uppercase tracking-[0.06em] text-muted hover:border-rule-strong hover:text-ink"
              aria-label={`Switch theme (current: ${theme})`}
              title={`Theme: ${theme}`}
            >
              {theme === "light" && <Sun className="h-3.5 w-3.5" />}
              {theme === "dark" && <Moon className="h-3.5 w-3.5" />}
              {theme === "system" && <Monitor className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{theme}</span>
            </button>
            <Link
              href="/profile"
              className="inline-flex h-8 items-center gap-1.5 border border-rule bg-panel px-2 font-mono text-[11px] font-medium text-ink hover:border-rule-strong"
            >
              <span>{user.avatar_initials}</span>
              <span className="hidden xl:inline text-muted">{ROLE_LABELS[user.role_id]}</span>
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

      {/* Mobile Overflow Navigation Drawer */}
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
                  {user.full_name} · {ROLE_LABELS[user.role_id]}
                </p>
              </div>
              <Dialog.Close className="p-1 text-muted hover:text-ink" aria-label="Close menu">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <div className="space-y-4">
              {sections.map((sec) => (
                <div key={sec.title}>
                  <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-subtle">
                    {sec.title}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {sec.items.map((item) => {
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
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 border border-crimson/40 bg-crimson-soft py-2 text-[13px] font-medium text-crimson"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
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
