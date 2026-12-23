"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Clock,
  CreditCard,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  Menu,
  PackageX,
  PauseCircle,
  RefreshCw,
  ShoppingBag,
  Truck,
  X,
} from "lucide-react";
import type { ShellNavCounts } from "@/lib/data-repository";
import { SECONDARY_NAV_ITEMS } from "@/lib/navigation-config";
import type { Profile } from "@/lib/types";

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  ListOrdered,
  PackageX,
  CreditCard,
  Clock,
  PauseCircle,
  Truck,
  ShoppingBag,
};

const GROUP_ORDER = ["Orders", "Shipments", "Connections"];

function roleLabel(role: string): string {
  switch (role) {
    case "managing_director":
      return "Managing Director";
    case "team_lead":
      return "Team Lead";
    case "ecommerce_manager":
      return "Ecommerce Manager";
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleItems = SECONDARY_NAV_ITEMS.filter((item) =>
    item.roles.includes(user.role_id)
  );

  const activeItem =
    visibleItems.find((item) =>
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href ||
          (item.href !== "/orders" && pathname.startsWith(item.href + "/"))
    ) ||
    visibleItems.find((item) => item.href === pathname) ||
    null;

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

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ce0570] text-sm font-extrabold tracking-tight text-white shadow-sm">
            KC
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-bold text-slate-900">
              K. Chinnadurai &amp; Co.
            </div>
            <div className="text-[11px] font-medium text-slate-500">
              Order &amp; Dispatch Desk
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {GROUP_ORDER.map((group) => {
          const items = visibleItems.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = ICON_MAP[item.iconName] || ListOrdered;
                  const isActive =
                    item.href === "/"
                      ? pathname === "/"
                      : item.href === "/orders"
                      ? pathname === "/orders"
                      : pathname === item.href || pathname.startsWith(item.href + "/");

                  const countVal = item.countKey
                    ? Number(navCounts[item.countKey] || 0)
                    : 0;

                  const badgeClass =
                    item.tone === "crimson"
                      ? "bg-rose-100 text-rose-700"
                      : item.tone === "amber"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-600";

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={`group flex items-center justify-between rounded-lg px-3 py-2 text-[13.5px] font-medium transition ${
                        isActive
                          ? "bg-pink-50 text-[#ce0570]"
                          : "text-slate-700 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive
                              ? "text-[#ce0570]"
                              : "text-slate-400 group-hover:text-slate-600"
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {countVal > 0 && (
                        <span
                          className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${badgeClass}`}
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

      {/* Footer user profile */}
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {(user.full_name || "U").slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-semibold text-slate-900">
                {user.full_name}
              </div>
              <div className="truncate text-[11px] text-slate-500">
                {roleLabel(user.role_id)}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-rose-600 hover:shadow-sm transition"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
        {isDevFixture && (
          <div className="mt-2 px-1 text-center text-[10px] font-medium text-slate-400">
            Local Order Desk Mode
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f8fafc] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-slate-200 bg-white shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold text-slate-900">
                {activeItem?.label || "Order & Dispatch Desk"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/integrations/shopify"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 transition"
            >
              <RefreshCw className="h-3.5 w-3.5 text-emerald-600" />
              Sync Shopify
            </Link>
            <Link
              href="/integrations/indiapost"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ce0570] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#b00460] transition"
            >
              <Truck className="h-3.5 w-3.5" />
              Book Parcel
            </Link>
          </div>
        </header>

        {/* Page Body */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-center text-[11px] text-slate-400">
          K. Chinnadurai &amp; Co. · Shopify Order Management &amp; India Post Dispatch
        </footer>
      </div>
    </div>
  );
}
