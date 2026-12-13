"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Popover from "@radix-ui/react-popover";
import { motion } from "motion/react";
import {
  ArrowUpDown,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  Package,
  Palette,
  RefreshCw,
  Search,
  Table2,
  Users,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { OrderDetailDrawer } from "@/components/order-detail-drawer";
import { ShopifyLiveWatcher } from "@/components/shopify-live-watcher";
import {
  FulfillmentStatusBadge,
  InternalStatusBadge,
  PaymentStatusBadge,
  PriorityTag,
} from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Button, PageHeader, PageTransition, SurfaceCard } from "@/components/ui/primitives";
import {
  formatIstDateTime,
  formatPendingDuration,
  getHoursElapsed,
  getIstBusinessDate,
  isOrderOverdue,
  shiftIstDateDays,
} from "@/lib/timezone";
import type {
  HoldReasonCode,
  InternalOrderStatus,
  Order,
  OrderPriority,
  PendingReason,
  StaffMember,
  UserRole,
} from "@/lib/types";

const ORDER_TABS = [
  { href: "/orders", label: "All Orders" },
  { href: "/orders/unfulfilled", label: "Unfulfilled" },
  { href: "/orders/payment-pending", label: "Payment Pending" },
  { href: "/orders/overdue", label: "Overdue" },
  { href: "/orders/on-hold", label: "On Hold" },
];

const KANBAN_LANES: Array<{ status: InternalOrderStatus; title: string }> = [
  { status: "unassigned", title: "New Order" },
  { status: "processing", title: "Processing" },
  { status: "packing", title: "Packing" },
  { status: "ready_to_dispatch", title: "Ready to Dispatch" },
  { status: "on_hold", title: "On Hold" },
  { status: "completed", title: "Completed" },
];

const SCROLL_BATCH = 40;

type AgingBand = "critical" | "warning" | "fresh" | "none";

function getUnfulfilledAgingBand(o: Order): AgingBand {
  if (
    o.is_cancelled ||
    o.shopify_fulfillment_status === "fulfilled" ||
    o.internal_status === "completed"
  ) {
    return "none";
  }
  const hours = getHoursElapsed(o.shopify_created_at);
  if (hours >= 120) return "critical"; // 5+ days unfulfilled -> Red
  if (hours >= 48) return "warning"; // > 2 days to 5 days unfulfilled -> Orange
  return "fresh"; // 0 to 2 days (1–2d SLA window) -> Green
}

function getAgingRowClass(band: AgingBand, enabled: boolean): string {
  if (!enabled || band === "none") return "";
  if (band === "critical") {
    return "bg-crimson-soft/75 hover:bg-crimson-soft shadow-[inset_4px_0_0_var(--status-crimson)]";
  }
  if (band === "warning") {
    return "bg-amber-soft/75 hover:bg-amber-soft shadow-[inset_4px_0_0_var(--status-amber)]";
  }
  return "bg-emerald-soft/75 hover:bg-emerald-soft shadow-[inset_4px_0_0_var(--status-emerald)]";
}

function getAgingCardClass(band: AgingBand, enabled: boolean): string {
  if (!enabled || band === "none") return "bg-surface border-rule";
  if (band === "critical") {
    return "bg-crimson-soft/70 border-crimson/40 shadow-[inset_4px_0_0_var(--status-crimson)]";
  }
  if (band === "warning") {
    return "bg-amber-soft/70 border-amber/40 shadow-[inset_4px_0_0_var(--status-amber)]";
  }
  return "bg-emerald-soft/70 border-emerald/40 shadow-[inset_4px_0_0_var(--status-emerald)]";
}

type OrderDatePreset = "all" | "today" | "1d_ago" | "2d_ago" | "7d" | "30d" | "custom";

const DATE_PRESETS: Array<{ id: OrderDatePreset; label: string }> = [
  { id: "all", label: "All Time" },
  { id: "today", label: "Today" },
  { id: "1d_ago", label: "1 Day Ago" },
  { id: "2d_ago", label: "2 Days Ago" },
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "custom", label: "Custom Range" },
];

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function buildMonthGrid(year: number, monthIndex: number) {
  const firstDow = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: Array<{ day: number; dateStr: string } | null> = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  const mm = String(monthIndex + 1).padStart(2, "0");
  for (let d = 1; d <= daysInMonth; d++) {
    const dd = String(d).padStart(2, "0");
    cells.push({ day: d, dateStr: `${year}-${mm}-${dd}` });
  }
  return cells;
}

export function OrderWorkspace({
  title,
  subtitle,
  initialOrders,
  staffMembers,
  pendingReasons,
  userRole,
  userId,
  initialSearch = "",
  presetQuery = "",
}: {
  title: string;
  subtitle: string;
  initialOrders: Order[];
  staffMembers: StaffMember[];
  pendingReasons: PendingReason[];
  userRole: UserRole;
  userId: string;
  initialSearch?: string;
  presetQuery?: string;
}) {
  const pathname = usePathname();
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [viewMode, setViewMode] = useState<"table" | "kanban" | "list">("table");
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [paymentChip, setPaymentChip] = useState<"all" | "paid" | "pending">("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "oldest" | "value_desc" | "priority">("newest");

  const todayIst = useMemo(() => getIstBusinessDate(), []);
  const [datePreset, setDatePreset] = useState<OrderDatePreset>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [calOpen, setCalOpen] = useState(false);
  const [calView, setCalView] = useState(() => {
    const [y, m] = getIstBusinessDate().split("-").map(Number);
    return { year: y, month: m - 1 };
  });

  const [visibleCount, setVisibleCount] = useState(SCROLL_BATCH);
  const [agingColorsEnabled, setAgingColorsEnabled] = useState(false);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const tableSentinelRef = useRef<HTMLDivElement>(null);
  const pageSentinelRef = useRef<HTMLDivElement>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("kc_order_aging_colors");
      if (saved === "1") setAgingColorsEnabled(true);
    } catch {
      // ignore storage access issues
    }
  }, []);

  function toggleAgingColors() {
    setAgingColorsEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("kc_order_aging_colors", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  }

  const [bulkStatus, setBulkStatus] = useState<InternalOrderStatus | "">("");
  const [bulkHoldReason, setBulkHoldReason] = useState<HoldReasonCode | "">("");
  const [bulkRunning, setBulkRunning] = useState(false);
  const [reloading, setReloading] = useState(false);

  async function reloadOrders() {
    setReloading(true);
    try {
      const res = await fetch(`/api/orders${presetQuery ? `?${presetQuery}` : ""}`);
      if (res.ok) {
        const data = (await res.json()) as { orders: Order[] };
        setOrders(data.orders);
      }
    } finally {
      setReloading(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const prioWeight: Record<OrderPriority, number> = {
      urgent: 4,
      high: 3,
      normal: 2,
      low: 1,
    };
    const yesterdayIst = shiftIstDateDays(todayIst, -1);
    const twoDaysAgoIst = shiftIstDateDays(todayIst, -2);
    const sevenDaysFrom = shiftIstDateDays(todayIst, -6);
    const thirtyDaysFrom = shiftIstDateDays(todayIst, -29);
    const effectiveEnd = dateTo || dateFrom;

    return orders
      .filter((o) => {
        if (datePreset !== "all") {
          const orderDay = getIstBusinessDate(o.shopify_created_at);
          if (datePreset === "today" && orderDay !== todayIst) return false;
          if (datePreset === "1d_ago" && orderDay !== yesterdayIst) return false;
          if (datePreset === "2d_ago" && orderDay !== twoDaysAgoIst) return false;
          if (datePreset === "7d" && (orderDay < sevenDaysFrom || orderDay > todayIst)) {
            return false;
          }
          if (datePreset === "30d" && (orderDay < thirtyDaysFrom || orderDay > todayIst)) {
            return false;
          }
          if (datePreset === "custom") {
            if (dateFrom && orderDay < dateFrom) return false;
            if (effectiveEnd && orderDay > effectiveEnd) return false;
          }
        }
        if (statusFilter === "active_only" && o.is_cancelled) return false;
        if (statusFilter === "cancelled_only" && !o.is_cancelled) return false;
        if (
          statusFilter !== "all" &&
          statusFilter !== "active_only" &&
          statusFilter !== "cancelled_only" &&
          o.internal_status !== statusFilter
        ) {
          return false;
        }
        if (priorityFilter !== "all" && o.priority !== priorityFilter) return false;
        if (paymentChip === "paid" && o.shopify_payment_status !== "paid") return false;
        if (
          paymentChip === "pending" &&
          o.shopify_payment_status !== "pending" &&
          o.shopify_payment_status !== "authorized" &&
          o.shopify_payment_status !== "partially_paid"
        ) {
          return false;
        }
        if (q) {
          const hay = [
            o.shopify_order_number,
            o.customer_name,
            o.customer_phone || "",
            o.shipping_address?.city || "",
            ...o.items.map((i) => `${i.product_title} ${i.sku || ""}`),
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "newest") {
          return new Date(b.shopify_created_at).getTime() - new Date(a.shopify_created_at).getTime();
        }
        if (sortBy === "oldest") {
          return new Date(a.shopify_created_at).getTime() - new Date(b.shopify_created_at).getTime();
        }
        if (sortBy === "value_desc") return b.total_amount - a.total_amount;
        return prioWeight[b.priority] - prioWeight[a.priority];
      });
  }, [
    orders,
    search,
    statusFilter,
    paymentChip,
    priorityFilter,
    sortBy,
    datePreset,
    dateFrom,
    dateTo,
    todayIst,
  ]);

  const summary = useMemo(() => {
    let unfulfilledCount = 0;
    let processingCount = 0;
    let readyCount = 0;
    let totalValue = 0;
    let activeCount = 0;
    let cancelledCount = 0;
    for (const o of filtered) {
      if (
        !o.is_cancelled &&
        (o.shopify_fulfillment_status === "unfulfilled" || o.shopify_fulfillment_status === "partial")
      ) {
        unfulfilledCount++;
      }
      if (o.internal_status === "processing" || o.internal_status === "packing") {
        processingCount++;
      }
      if (o.internal_status === "ready_to_dispatch") {
        readyCount++;
      }
      if (!o.is_cancelled) {
        totalValue += o.total_amount;
        activeCount++;
      } else {
        cancelledCount++;
      }
    }
    const avgValue = activeCount > 0 ? Math.round(totalValue / activeCount) : 0;
    return {
      total: filtered.length,
      activeCount,
      cancelledCount,
      unfulfilledCount,
      processingCount,
      readyCount,
      totalValue,
      avgValue,
    };
  }, [filtered]);

  function applyDatePreset(preset: OrderDatePreset) {
    setDatePreset(preset);
    setVisibleCount(SCROLL_BATCH);
    if (preset === "today") {
      setDateFrom(todayIst);
      setDateTo(todayIst);
    } else if (preset === "1d_ago") {
      const d = shiftIstDateDays(todayIst, -1);
      setDateFrom(d);
      setDateTo(d);
    } else if (preset === "2d_ago") {
      const d = shiftIstDateDays(todayIst, -2);
      setDateFrom(d);
      setDateTo(d);
    } else if (preset === "7d") {
      setDateFrom(shiftIstDateDays(todayIst, -6));
      setDateTo(todayIst);
    } else if (preset === "30d") {
      setDateFrom(shiftIstDateDays(todayIst, -29));
      setDateTo(todayIst);
    } else if (preset === "all") {
      setDateFrom("");
      setDateTo("");
    }
  }

  function handleCalendarDayClick(dayStr: string) {
    setDatePreset("custom");
    setVisibleCount(SCROLL_BATCH);
    if (!dateFrom || (dateFrom && dateTo)) {
      setDateFrom(dayStr);
      setDateTo("");
    } else if (dayStr < dateFrom) {
      setDateTo(dateFrom);
      setDateFrom(dayStr);
    } else {
      setDateTo(dayStr);
    }
  }

  const calCells = useMemo(() => buildMonthGrid(calView.year, calView.month), [calView]);

  useEffect(() => {
    setVisibleCount(SCROLL_BATCH);
  }, [search, statusFilter, paymentChip, priorityFilter, sortBy, datePreset, dateFrom, dateTo]);

  const visibleOrders = useMemo(
    () => filtered.slice(0, visibleCount),
    [filtered, visibleCount]
  );
  const hasMoreOrders = visibleOrders.length < filtered.length;

  useEffect(() => {
    if (viewMode === "kanban" || !hasMoreOrders) return;

    const loadMore = () =>
      setVisibleCount((prev) => Math.min(filtered.length, prev + SCROLL_BATCH));

    const observers: IntersectionObserver[] = [];

    if (tableSentinelRef.current && tableScrollRef.current) {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) loadMore();
        },
        { root: tableScrollRef.current, rootMargin: "200px" }
      );
      obs.observe(tableSentinelRef.current);
      observers.push(obs);
    }

    if (pageSentinelRef.current) {
      const obs = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) loadMore();
        },
        { rootMargin: "260px" }
      );
      obs.observe(pageSentinelRef.current);
      observers.push(obs);
    }

    return () => {
      observers.forEach((o) => o.disconnect());
    };
  }, [viewMode, hasMoreOrders, filtered.length, visibleCount]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleAll() {
    if (selectedIds.length === visibleOrders.length && visibleOrders.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(visibleOrders.map((o) => o.id));
    }
  }

  async function handleBulkStatus() {
    if (!bulkStatus || selectedIds.length === 0) return;
    if (bulkStatus === "on_hold" && !bulkHoldReason) {
      pushToast("Select a mandatory hold reason first", { variant: "error" });
      return;
    }
    setBulkRunning(true);
    try {
      const res = await fetch("/api/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_ids: selectedIds,
          action: "status",
          new_status: bulkStatus,
          hold_reason_code: bulkStatus === "on_hold" ? bulkHoldReason : null,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Bulk status failed");
      pushToast(`Updated status on ${selectedIds.length} orders`, { variant: "success" });
      setSelectedIds([]);
      await reloadOrders();
    } catch (err) {
      pushToast("Bulk status failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setBulkRunning(false);
    }
  }

  return (
    <PageTransition>
      <PageHeader
        eyebrow={subtitle}
        title={
          <span className="inline-flex items-baseline gap-2">
            <span>{title}</span>
            <span className="text-[14px] font-medium text-muted tabular-nums">
              ({filtered.length})
            </span>
          </span>
        }
        badge={
          <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-accent-soft px-2.5 py-1 text-[11px] font-medium text-accent">
            <Users className="h-3.5 w-3.5" />
            Shared Desk: Sasi · Nithiya · Kumutha
          </span>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <ShopifyLiveWatcher
              onOrdersChanged={() => {
                reloadOrders();
              }}
            />
            <Button variant="secondary" size="sm" onClick={reloadOrders} disabled={reloading}>
              <RefreshCw className={`h-3.5 w-3.5 ${reloading ? "animate-spin text-accent" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>

            <div
              className="flex items-center rounded-[10px] border border-rule bg-surface p-0.5 shadow-card"
              role="group"
              aria-label="View mode"
            >
              {(
                [
                  { id: "table", label: "Table", icon: Table2 },
                  { id: "kanban", label: "Board", icon: Columns3 },
                  { id: "list", label: "Cards", icon: List },
                ] as const
              ).map((vm) => {
                const Icon = vm.icon;
                const active = viewMode === vm.id;
                return (
                  <button
                    key={vm.id}
                    type="button"
                    onClick={() => setViewMode(vm.id)}
                    className={`relative inline-flex h-8 items-center gap-1.5 rounded-[8px] px-2.5 text-[12px] font-medium transition-colors ${
                      active ? "text-accent-ink" : "text-muted hover:text-ink"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="kc-order-viewmode"
                        transition={{ type: "spring", stiffness: 450, damping: 34 }}
                        className="absolute inset-0 rounded-[8px] bg-accent"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{vm.label}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      {/* Shopify Tabs + Summary Metric Strip */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-rule px-3">
          <nav className="flex items-center gap-1" aria-label="Order Views">
            {ORDER_TABS.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`relative shrink-0 px-3.5 py-3 text-[13px] font-medium transition-colors ${
                    active ? "text-accent font-semibold" : "text-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                  {active && (
                    <motion.span
                      layoutId="kc-order-tab"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-accent"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
          <span className="hidden lg:inline-block pr-2 text-[12px] text-muted">
            Sorted newest first
          </span>
        </div>

        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rule sm:grid-cols-3 lg:grid-cols-6">
          <div className="px-4 py-3">
            <div className="text-[12px] text-muted">Orders shown</div>
            <div className="mt-0.5 flex items-baseline gap-1.5 text-[18px] font-semibold tabular-nums text-ink">
              <span>{summary.total}</span>
              {summary.cancelledCount > 0 && (
                <span className="text-[11px] font-normal text-muted">
                  ({summary.activeCount} active · {summary.cancelledCount} cancelled)
                </span>
              )}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[12px] text-muted">Unfulfilled</div>
            <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-amber">
              {summary.unfulfilledCount}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[12px] text-muted">In processing</div>
            <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-steel">
              {summary.processingCount}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[12px] text-muted">Ready dispatch</div>
            <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-accent">
              {summary.readyCount}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[12px] text-muted">Gross value</div>
            <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-ink">
              ₹{Math.round(summary.totalValue).toLocaleString("en-IN")}
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[12px] text-muted">Avg value</div>
            <div className="mt-0.5 text-[18px] font-semibold tabular-nums text-accent">
              ₹{summary.avgValue.toLocaleString("en-IN")}
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* Search & Filter Toolbar */}
      <SurfaceCard padding="sm" className="space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              placeholder="Search order #KC, customer, phone, or SKU…"
              className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas pl-9 pr-8 text-[13px] text-ink outline-none transition-colors focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-2.5 text-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center rounded-[10px] border border-rule bg-canvas p-0.5 shrink-0">
            {(
              [
                { key: "all", label: "All Pay" },
                { key: "paid", label: "Paid" },
                { key: "pending", label: "Pending" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => {
                  setPaymentChip(chip.key);
                }}
                className={`rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  paymentChip === chip.key
                    ? "bg-surface text-ink shadow-card"
                    : "text-muted hover:text-ink"
                }`}
              >
                {chip.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 shrink-0">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
              }}
              aria-label="Filter internal status"
              className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12px] outline-none focus:border-accent"
            >
              <option value="all">All Stages</option>
              <option value="active_only">Active Only (Exclude Cancelled)</option>
              <option value="cancelled_only">Cancelled Only</option>
              {KANBAN_LANES.map((l) => (
                <option key={l.status} value={l.status}>
                  {l.title}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) => {
                setPriorityFilter(e.target.value);
              }}
              aria-label="Filter priority"
              className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-2.5 text-[12px] outline-none focus:border-accent"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
              <option value="high">High</option>
              <option value="normal">Normal</option>
              <option value="low">Low</option>
            </select>

            <div className="flex items-center gap-1.5 rounded-[10px] border border-rule-strong bg-canvas px-2.5">
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort orders"
                className="h-9 w-full bg-transparent text-[12px] outline-none"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="priority">Priority First</option>
                <option value="value_desc">Highest Value</option>
              </select>
            </div>
          </div>
        </div>

        {/* Calendar & Date Presets Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Popover.Root open={calOpen} onOpenChange={setCalOpen}>
              <Popover.Trigger asChild>
                <button
                  type="button"
                  aria-label="Open calendar date picker"
                  className={`inline-flex h-8 items-center gap-1.5 rounded-[9px] border px-2.5 text-[12px] font-medium transition-colors ${
                    datePreset !== "all"
                      ? "border-accent/40 bg-accent-soft text-accent"
                      : "border-rule-strong bg-canvas text-ink hover:bg-panel"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>
                    {dateFrom
                      ? dateTo && dateTo !== dateFrom
                        ? `${dateFrom} → ${dateTo}`
                        : dateFrom
                      : "Calendar"}
                  </span>
                </button>
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  side="bottom"
                  align="start"
                  sideOffset={6}
                  className="z-50 w-[290px] rounded-[16px] border border-rule-strong bg-surface p-3.5 text-ink shadow-modal"
                >
                  <div className="flex items-center justify-between pb-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCalView((v) =>
                          v.month === 0
                            ? { year: v.year - 1, month: 11 }
                            : { year: v.year, month: v.month - 1 }
                        )
                      }
                      aria-label="Previous month"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-rule hover:bg-panel"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-[13px] font-semibold">
                      {MONTH_NAMES[calView.month]} {calView.year}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setCalView((v) =>
                          v.month === 11
                            ? { year: v.year + 1, month: 0 }
                            : { year: v.year, month: v.month + 1 }
                        )
                      }
                      aria-label="Next month"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-rule hover:bg-panel"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1 pb-1 text-center text-[10.5px] font-semibold text-muted">
                    {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                      <div key={d}>{d}</div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {calCells.map((cell, idx) => {
                      if (!cell) return <div key={`empty-${idx}`} />;
                      const effectiveEnd = dateTo || dateFrom;
                      const isEdge =
                        cell.dateStr === dateFrom || cell.dateStr === effectiveEnd;
                      const inRange =
                        Boolean(dateFrom && effectiveEnd) &&
                        cell.dateStr >= dateFrom &&
                        cell.dateStr <= effectiveEnd;
                      const isToday = cell.dateStr === todayIst;
                      return (
                        <button
                          key={cell.dateStr}
                          type="button"
                          onClick={() => handleCalendarDayClick(cell.dateStr)}
                          className={`relative flex h-8 items-center justify-center rounded-[8px] text-[12px] font-medium tabular-nums transition-colors ${
                            isEdge
                              ? "bg-accent font-semibold text-accent-ink"
                              : inRange
                                ? "bg-accent-soft text-accent"
                                : isToday
                                  ? "border border-accent/50 text-ink hover:bg-panel"
                                  : "text-ink hover:bg-panel"
                          }`}
                        >
                          {cell.day}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-rule pt-2.5 text-[11px] text-muted">
                    <span>Click 1 day or start → end</span>
                    {datePreset !== "all" && (
                      <button
                        type="button"
                        onClick={() => {
                          applyDatePreset("all");
                          setCalOpen(false);
                        }}
                        className="font-semibold text-accent hover:underline"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <div className="flex flex-wrap items-center gap-1 rounded-[10px] border border-rule bg-canvas p-0.5">
              {DATE_PRESETS.map((p) => {
                const active = datePreset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyDatePreset(p.id)}
                    className={`rounded-[7px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                      active
                        ? "bg-accent text-accent-ink shadow-card"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>

          {datePreset === "custom" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                aria-label="Order date from"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                }}
                className="h-8 rounded-[8px] border border-rule-strong bg-canvas px-2 text-[12px] text-ink"
              />
              <span className="text-[11.5px] text-muted">to</span>
              <input
                type="date"
                aria-label="Order date to"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                }}
                className="h-8 rounded-[8px] border border-rule-strong bg-canvas px-2 text-[12px] text-ink"
              />
            </div>
          )}

          {/* Aging Importance Color Highlight Switch */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              role="switch"
              aria-checked={agingColorsEnabled}
              onClick={toggleAgingColors}
              className={`inline-flex h-8 items-center gap-2 rounded-[9px] border px-2.5 text-[12px] font-medium transition-colors ${
                agingColorsEnabled
                  ? "border-accent/40 bg-accent-soft text-accent"
                  : "border-rule-strong bg-canvas text-ink hover:bg-panel"
              }`}
              title="Highlight unfulfilled orders by age: Green (0–2d), Orange (2–5d), Red (5d+)"
            >
              <Palette className="h-3.5 w-3.5 shrink-0" />
              <span>Importance Colors</span>
              <span
                className={`inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  agingColorsEnabled ? "bg-accent justify-end" : "bg-rule-strong justify-start"
                }`}
              >
                <span className="h-3 w-3 rounded-full bg-surface shadow-sm" />
              </span>
            </button>

            {agingColorsEnabled && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-emerald-soft px-2 py-0.5 text-emerald">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald" />
                  1–2d Fresh
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-amber-soft px-2 py-0.5 text-amber">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber" />
                  2–5d Delayed
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-crimson-soft px-2 py-0.5 text-crimson">
                  <span className="h-1.5 w-1.5 rounded-full bg-crimson" />
                  5d+ Critical
                </span>
              </div>
            )}
          </div>
        </div>
      </SurfaceCard>

      {/* Bulk Stage Toolbar */}
      {userRole === "team_lead" && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-[14px] border border-accent/30 bg-accent-soft px-4 py-2.5 text-[13px] animate-kc-pop-in">
          <span className="font-semibold text-accent tabular-nums">
            {selectedIds.length} selected
          </span>
          <span className="text-muted">Update shared desk stage:</span>
          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value as InternalOrderStatus)}
            className="h-8 rounded-[8px] border border-rule-strong bg-surface px-2.5 text-[12px]"
          >
            <option value="">Choose stage…</option>
            {KANBAN_LANES.map((l) => (
              <option key={l.status} value={l.status}>
                {l.title}
              </option>
            ))}
          </select>
          {bulkStatus === "on_hold" && (
            <select
              value={bulkHoldReason}
              onChange={(e) => setBulkHoldReason(e.target.value as HoldReasonCode)}
              className="h-8 rounded-[8px] border border-crimson/40 bg-surface px-2.5 text-[12px]"
            >
              <option value="">Hold reason…</option>
              {pendingReasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          )}
          <Button
            size="sm"
            variant="primary"
            onClick={handleBulkStatus}
            disabled={!bulkStatus || bulkRunning}
          >
            Apply Stage
          </Button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="ml-auto text-[12px] font-medium text-muted hover:text-ink"
          >
            Clear
          </button>
        </div>
      )}

      {/* Orders Display */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No matching orders"
          description="Try clearing your search filters or running a manual Shopify sync."
        />
      ) : viewMode === "kanban" ? (
        <div className="flex gap-3.5 overflow-x-auto pb-2">
          {KANBAN_LANES.map((lane) => {
            const laneOrders = filtered.filter((o) =>
              lane.status === "unassigned"
                ? o.internal_status === "unassigned" || o.internal_status === "assigned"
                : o.internal_status === lane.status
            );
            return (
              <div
                key={lane.status}
                className="flex w-[280px] shrink-0 flex-col rounded-[14px] border border-rule bg-surface shadow-card"
              >
                <div className="flex items-center justify-between border-b border-rule px-3.5 py-2.5">
                  <span className="text-[13px] font-semibold text-ink">{lane.title}</span>
                  <span className="rounded-full bg-panel px-2 py-0.5 text-[11px] font-semibold text-muted tabular-nums">
                    {laneOrders.length}
                  </span>
                </div>
                <div className="max-h-[65vh] space-y-2 overflow-y-auto p-2.5">
                  {laneOrders.map((o) => {
                    const band = getUnfulfilledAgingBand(o);
                    return (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setDrawerOrderId(o.id)}
                      className={`w-full rounded-[12px] border p-3 text-left transition-all duration-150 hover:border-accent/40 active:scale-[0.99] ${
                        agingColorsEnabled && band !== "none"
                          ? getAgingCardClass(band, true)
                          : "border-rule bg-canvas hover:bg-surface"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold text-accent tabular-nums">
                          {o.shopify_order_number}
                        </span>
                        <PriorityTag priority={o.priority} />
                      </div>
                      <div className="mt-1 truncate text-[13px] font-medium text-ink">
                        {o.customer_name}
                      </div>
                      <div className="mt-0.5 truncate text-[12px] text-muted">
                        {o.items[0]?.product_title || "No line items"}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between border-t border-rule pt-2 text-[11px] text-muted tabular-nums">
                        <span className="font-medium text-ink">
                          {o.currency} {o.total_amount.toLocaleString("en-IN")}
                        </span>
                        <span>{formatPendingDuration(o.shopify_created_at)}</span>
                      </div>
                    </button>
                    );
                  })}
                  {laneOrders.length === 0 && (
                    <div className="py-8 text-center text-[12px] text-subtle">Empty lane</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "list" ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleOrders.map((o) => {
            const band = getUnfulfilledAgingBand(o);
            return (
            <div
              key={o.id}
              onClick={() => setDrawerOrderId(o.id)}
              className={`cursor-pointer rounded-[14px] border p-4 shadow-card transition-all duration-150 hover:border-accent/40 hover:shadow-elevated active:scale-[0.99] ${getAgingCardClass(
                band,
                agingColorsEnabled
              )}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14px] font-semibold text-accent tabular-nums">
                  {o.shopify_order_number}
                </span>
                <InternalStatusBadge status={o.internal_status} />
              </div>
              <div className="mt-2 flex items-center justify-between text-[13px]">
                <span className="truncate font-medium text-ink">{o.customer_name}</span>
                <span className="font-semibold tabular-nums">
                  {o.currency} {o.total_amount.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="mt-1 truncate text-[12px] text-muted">
                {o.items[0]?.product_title || "—"}
                {o.items.length > 1 ? ` +${o.items.length - 1} items` : ""}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <PaymentStatusBadge status={o.shopify_payment_status} />
                <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                <PriorityTag priority={o.priority} />
              </div>
              <div className="mt-3 flex items-center justify-between border-t border-rule pt-2 text-[11px] text-muted">
                <span>Sasi · Nithiya · Kumutha</span>
                <span className="tabular-nums">{formatIstDateTime(o.shopify_created_at)}</span>
              </div>
            </div>
            );
          })}
        </div>
      ) : (
        <>
          <SurfaceCard padding="none" className="hidden md:block overflow-hidden">
            <div ref={tableScrollRef} className="max-h-[72vh] overflow-auto">
              <table className="w-full border-collapse text-left">
                <thead className="sticky top-0 z-10 bg-panel/95">
                  <tr className="border-b border-rule text-[12px] font-medium text-muted">
                    {userRole === "team_lead" && (
                      <th className="w-10 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={
                            selectedIds.length === visibleOrders.length &&
                            visibleOrders.length > 0
                          }
                          onChange={toggleAll}
                          aria-label="Select all loaded orders"
                        />
                      </th>
                    )}
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Payment status</th>
                    <th className="px-4 py-3">Fulfillment status</th>
                    <th className="px-4 py-3">Items</th>
                    <th className="px-4 py-3">Desk stage</th>
                    <th className="px-4 py-3 text-right">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleOrders.map((o) => {
                    const overdue = isOrderOverdue(
                      o.due_at,
                      o.internal_status,
                      o.is_cancelled,
                      o.shopify_fulfillment_status
                    );
                    const band = getUnfulfilledAgingBand(o);
                    const rowTone = getAgingRowClass(band, agingColorsEnabled);
                    const totalQty = o.items.reduce((sum, item) => sum + item.quantity, 0);
                    const thumb = o.items[0]?.image_url;
                    return (
                      <tr
                        key={o.id}
                        onClick={() => setDrawerOrderId(o.id)}
                        className={`cursor-pointer transition-colors duration-150 ${
                          rowTone || "hover:bg-panel/45"
                        }`}
                      >
                        {userRole === "team_lead" && (
                          <td
                            className="ledger-cell"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSelect(o.id);
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(o.id)}
                              onChange={() => {}}
                              aria-label={`Select ${o.shopify_order_number}`}
                            />
                          </td>
                        )}
                        <td className="ledger-cell whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-accent tabular-nums">
                              {o.shopify_order_number}
                            </span>
                            <PriorityTag priority={o.priority} />
                            {o.is_cancelled && (
                              <span className="rounded-[6px] bg-crimson-soft px-1.5 py-0.5 text-[10px] font-medium text-crimson">
                                Cancelled
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="ledger-cell text-[12px] text-muted tabular-nums whitespace-nowrap">
                          {formatIstDateTime(o.shopify_created_at)}
                        </td>
                        <td className="ledger-cell max-w-[180px]">
                          <div className="truncate font-medium text-ink">{o.customer_name}</div>
                          <div className="truncate text-[11px] text-muted">
                            {o.shipping_address?.city || o.customer_phone || "—"}
                          </div>
                        </td>
                        <td className="ledger-cell font-semibold tabular-nums whitespace-nowrap">
                          {o.currency} {o.total_amount.toLocaleString("en-IN")}
                        </td>
                        <td className="ledger-cell">
                          <PaymentStatusBadge status={o.shopify_payment_status} />
                        </td>
                        <td className="ledger-cell">
                          <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                        </td>
                        <td className="ledger-cell max-w-[230px]">
                          <div className="flex items-center gap-2.5">
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumb}
                                alt=""
                                className="h-8 w-8 shrink-0 rounded-[8px] border border-rule object-cover"
                              />
                            ) : (
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-panel text-muted">
                                <Package className="h-4 w-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="truncate text-[13px] font-medium text-ink">
                                {o.items[0]?.product_title || "Order Items"}
                              </div>
                              <div className="text-[11px] text-muted tabular-nums">
                                {totalQty || o.items.length} item
                                {(totalQty || o.items.length) === 1 ? "" : "s"}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="ledger-cell">
                          <InternalStatusBadge status={o.internal_status} />
                        </td>
                        <td
                          className={`ledger-cell text-right tabular-nums whitespace-nowrap ${
                            agingColorsEnabled && band === "critical"
                              ? "font-semibold text-crimson"
                              : agingColorsEnabled && band === "warning"
                                ? "font-semibold text-amber"
                                : agingColorsEnabled && band === "fresh"
                                  ? "font-semibold text-emerald"
                                  : overdue
                                    ? "font-semibold text-crimson"
                                    : "text-muted"
                          }`}
                        >
                          {formatPendingDuration(o.shopify_created_at)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {hasMoreOrders && <div ref={tableSentinelRef} className="h-6 w-full" />}
            </div>
          </SurfaceCard>

          {/* Mobile Responsive Cards (< 768px) */}
          <div className="space-y-2.5 md:hidden">
            {visibleOrders.map((o) => {
              const band = getUnfulfilledAgingBand(o);
              return (
              <div
                key={o.id}
                onClick={() => setDrawerOrderId(o.id)}
                className={`rounded-[14px] border p-3.5 shadow-card transition-colors active:bg-panel ${getAgingCardClass(
                  band,
                  agingColorsEnabled
                )}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold text-accent tabular-nums">
                    {o.shopify_order_number}
                  </span>
                  <InternalStatusBadge status={o.internal_status} />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate font-medium">{o.customer_name}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {o.currency} {o.total_amount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <PaymentStatusBadge status={o.shopify_payment_status} />
                  <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                  <PriorityTag priority={o.priority} />
                </div>
                <div className="mt-2.5 flex items-center justify-between border-t border-rule pt-2 text-[11px] text-muted">
                  <span className="truncate tabular-nums">
                    {formatIstDateTime(o.shopify_created_at)}
                  </span>
                  <span className="tabular-nums">
                    Age {formatPendingDuration(o.shopify_created_at)}
                  </span>
                </div>
              </div>
              );
            })}
          </div>
        </>
      )}

      {/* Infinite Scroll Status & Sentinel */}
      {viewMode !== "kanban" && filtered.length > 0 && (
        <div
          ref={pageSentinelRef}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-rule bg-surface px-4 py-2.5 text-[12.5px] shadow-card"
        >
          <span className="text-muted tabular-nums">
            Showing {visibleOrders.length} of {filtered.length} orders
            {!hasMoreOrders ? " · All orders loaded" : " · Scroll to load more"}
          </span>
          {hasMoreOrders && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                setVisibleCount((prev) => Math.min(filtered.length, prev + SCROLL_BATCH))
              }
            >
              Load {Math.min(SCROLL_BATCH, filtered.length - visibleOrders.length)} more
            </Button>
          )}
        </div>
      )}

      <OrderDetailDrawer
        orderId={drawerOrderId}
        open={Boolean(drawerOrderId)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDrawerOrderId(null);
        }}
        userRole={userRole}
        userId={userId}
        staffMembers={staffMembers}
        pendingReasons={pendingReasons}
        onOrderUpdated={reloadOrders}
      />
    </PageTransition>
  );
}
