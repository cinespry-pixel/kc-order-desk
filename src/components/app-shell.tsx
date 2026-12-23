"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Box,
  Clock,
  CreditCard,
  FileText,
  History,
  Layers,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  PauseCircle,
  Plug,
  Printer,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  Sun,
  TrendingUp,
  Truck,
  UserCog,
  Users,
  X,
} from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import type { ShellNavCounts } from "@/lib/data-repository";
import { SECONDARY_NAV_ITEMS } from "@/lib/navigation-config";
import type { Profile } from "@/lib/types";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Activity,
  BarChart3,
  Box,
  Clock,
  CreditCard,
  FileText,
  History,
  Layers,
  LayoutDashboard,
  ListOrdered,
  MapPin,
  PackageCheck,
  PauseCircle,
  Plug,
  Printer,
  RotateCcw,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Truck,
  UserCog,
  Users,
};

const GROUP_ORDER = [
  "Overview",
  "Orders",
  "Shipments",
  "WhatsApp Automation",
  "Reports",
  "Administration",
];

function roleLabel(role: string): string {
  switch (role) {
    case "managing_director":
      return "Managing Director";
    case "team_lead":
      return "Team Lead / Admin";
    case "ecommerce_manager":
      return "Operations Manager";
    default:
      return "Staff";
  }
}

export function AppShell({
  user,
  navCounts,
  isDevFixture = false,
  children,
}: {
  user: Profile;
  navCounts: ShellNavCounts;
  isDevFixture?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const STAFF_ONLY_HREFS = new Set([
    "/",
    "/crm/inbox",
    "/process",
    "/orders/attention",
    "/shipments/dispatch-station",
    "/my-activity",
  ]);
  const visibleItems =
    user.role_id === "staff"
      ? SECONDARY_NAV_ITEMS.filter((item) => STAFF_ONLY_HREFS.has(item.href))
      : SECONDARY_NAV_ITEMS.filter((item) => item.roles.includes(user.role_id));

  const activeItem =
    visibleItems.find((item) => {
      const base = item.href.split("?")[0];
      if (base === "/") return pathname === "/";
      if (base === "/orders") return pathname === "/orders";
      return pathname === base;
    }) || null;

  function onGlobalSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = globalSearch.trim();
    router.push(q ? `/orders?search=${encodeURIComponent(q)}` : "/orders");
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const renderSidebar = (isMobile = false) => {
    const isCollapsed = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col bg-surface text-ink">
        {/* Brand header */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-rule px-4">
          <Link
            href="/"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-2.5 min-w-0"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F80088] text-xs font-extrabold tracking-tight text-white">
              KC
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-[13.5px] font-bold leading-tight text-ink">
                  K. Chinnadurai &amp; Co.
                </div>
                <div className="text-[11px] text-subtle">
                  Order &amp; Dispatch
                </div>
              </div>
            )}
          </Link>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-muted hover:bg-panel"
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="rounded-lg p-1.5 text-subtle hover:bg-panel hover:text-ink"
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
          {GROUP_ORDER.map((group) => {
            const items = visibleItems.filter((i) => i.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group}>
                {!isCollapsed && group !== "Overview" && (
                  <div className="mb-1 px-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-subtle">
                    {group}
                  </div>
                )}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = ICON_MAP[item.iconName] || ListOrdered;
                    const base = item.href.split("?")[0];
                    const isActive =
                      base === "/"
                        ? pathname === "/"
                        : item.href.includes("?")
                        ? false
                        : pathname === base;

                    const countVal = item.countKey
                      ? Number(navCounts[item.countKey] || 0)
                      : 0;

                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        title={isCollapsed ? item.label : undefined}
                        onClick={() => setMobileOpen(false)}
                        className={`group flex items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-medium transition ${
                          isActive
                            ? "bg-accent-soft text-[#F80088]"
                            : "text-muted hover:bg-panel hover:text-ink"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              isActive
                                ? "text-[#F80088]"
                                : "text-subtle group-hover:text-ink"
                            }`}
                          />
                          {!isCollapsed && (
                            <span className="truncate">{item.label}</span>
                          )}
                        </span>
                        {!isCollapsed && countVal > 0 && (
                          <span
                            className={`ml-2 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${
                              item.tone === "crimson"
                                ? "bg-crimson-soft text-crimson"
                                : "bg-panel text-muted"
                            }`}
                          >
                            {countVal}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Footer staff profile */}
        <div className="border-t border-rule p-2.5">
          <div className="flex items-center justify-between rounded-lg bg-panel px-2.5 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F80088] text-[11px] font-bold text-white">
                {(user.full_name || "U").slice(0, 1).toUpperCase()}
              </div>
              {!isCollapsed && (
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-ink">
                    {user.full_name}
                  </div>
                  <div className="truncate text-[10.5px] text-subtle">
                    {roleLabel(user.role_id)}
                  </div>
                </div>
              )}
            </div>
            {!isCollapsed && (
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                title="Sign out"
                className="rounded-md p-1 text-subtle hover:bg-surface hover:text-crimson"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          {isDevFixture && !isCollapsed && (
            <div className="mt-1.5 text-center text-[10px] text-subtle">
              Sandbox / Local Mode
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Desktop Fixed Full-Height Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-rule bg-surface lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:h-screen transition-[width] duration-150 ${
          collapsed ? "lg:w-16" : "lg:w-60"
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-scrim"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-rule bg-surface shadow-modal">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-[padding] duration-150 ${
          collapsed ? "lg:pl-16" : "lg:pl-60"
        }`}
      >
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-rule bg-surface px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-muted hover:bg-panel lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-[15px] font-semibold text-ink hidden sm:block">
              {activeItem?.label || "KC Order & Dispatch"}
            </h1>
          </div>

          {/* Global Search */}
          <form
            onSubmit={onGlobalSearchSubmit}
            className="relative hidden max-w-sm flex-1 md:block"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Search order #, customer, phone, barcode..."
              className="w-full rounded-lg border border-rule bg-panel py-1.5 pl-9 pr-3 text-xs text-ink placeholder:text-subtle focus:border-[#F80088] focus:bg-surface focus:outline-none"
            />
          </form>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              className="rounded-lg border border-rule bg-surface p-2 text-muted hover:bg-panel hover:text-ink"
              title="Toggle light/dark mode"
            >
              {resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <Link
              href="/integrations/chatty"
              className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-[#F80088] hover:text-[#F80088] transition"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#F80088]" />
              <span className="hidden md:inline">WhatsApp Automation</span>
            </Link>
            <Link
              href="/integrations/indiapost"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d80076] transition"
            >
              <Truck className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Book Dispatch</span>
            </Link>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
