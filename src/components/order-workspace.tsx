"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpDown,
  Columns3,
  List,
  Package,
  RefreshCw,
  Search,
  Table2,
  Users,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { OrderDetailDrawer } from "@/components/order-detail-drawer";
import {
  FulfillmentStatusBadge,
  InternalStatusBadge,
  PaymentStatusBadge,
  PriorityTag,
} from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { formatIstDateTime, formatPendingDuration, isOrderOverdue } from "@/lib/timezone";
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
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);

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

  const summary = useMemo(() => {
    let unfulfilledCount = 0;
    let processingCount = 0;
    let readyCount = 0;
    let totalValue = 0;
    for (const o of orders) {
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
      if (!o.is_cancelled) totalValue += o.total_amount;
    }
    return {
      total: orders.length,
      unfulfilledCount,
      processingCount,
      readyCount,
      totalValue,
    };
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const prioWeight: Record<OrderPriority, number> = {
      urgent: 4,
      high: 3,
      normal: 2,
      low: 1,
    };
    return orders
      .filter((o) => {
        if (statusFilter !== "all" && o.internal_status !== statusFilter) return false;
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
  }, [orders, search, statusFilter, paymentChip, priorityFilter, sortBy]);

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleAll() {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((o) => o.id));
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
    <div className="space-y-4 animate-kc-fade-up">
      {/* Header + View Mode Controls */}
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="editorial-label">{subtitle}</span>
            <span className="inline-flex items-center gap-1 border border-accent/30 bg-accent-soft px-2 py-0.5 font-mono text-[10px] text-accent">
              <Users className="h-3 w-3" />
              Shared Desk: Sasi · Nithiya · Kumutha
            </span>
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">
            {title}{" "}
            <span className="font-mono text-sm font-normal text-muted tabular-nums">
              ({filtered.length})
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={reloadOrders}
            disabled={reloading}
            className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-2.5 text-[12px] font-medium text-ink transition-all duration-150 hover:border-accent hover:bg-panel active:scale-[0.98]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${reloading ? "animate-spin text-accent" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <div className="flex border border-rule-strong bg-surface" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex h-8 items-center gap-1 px-2.5 font-mono text-[11px] uppercase transition-colors duration-150 ${
                viewMode === "table" ? "bg-accent text-accent-ink font-semibold" : "text-muted hover:bg-panel"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex h-8 items-center gap-1 px-2.5 font-mono text-[11px] uppercase transition-colors duration-150 ${
                viewMode === "kanban" ? "bg-accent text-accent-ink font-semibold" : "text-muted hover:bg-panel"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex h-8 items-center gap-1 px-2.5 font-mono text-[11px] uppercase transition-colors duration-150 ${
                viewMode === "list" ? "bg-accent text-accent-ink font-semibold" : "text-muted hover:bg-panel"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cards</span>
            </button>
          </div>
        </div>
      </div>

      {/* Shopify-style View Tabs + Summary Strip */}
      <div className="border border-rule bg-surface">
        <div className="flex items-center justify-between gap-2 overflow-x-auto border-b border-rule px-2">
          <nav className="flex items-center gap-1" aria-label="Order Views">
            {ORDER_TABS.map((tab) => {
              const active = pathname === tab.href;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`relative shrink-0 px-3 py-2.5 text-[12px] font-medium transition-colors duration-150 ${
                    active ? "text-accent font-semibold" : "text-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-accent" />
                  )}
                </Link>
              );
            })}
          </nav>
          <span className="hidden lg:inline-block pr-2 font-mono text-[10px] uppercase tracking-[0.08em] text-subtle">
            Sorted Newest First
          </span>
        </div>

        {/* Summary Metrics Strip */}
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rule sm:grid-cols-5">
          <div className="px-3.5 py-2.5">
            <div className="editorial-label">Orders Shown</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums">
              {summary.total}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="editorial-label">Unfulfilled</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-amber">
              {summary.unfulfilledCount}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="editorial-label">In Processing</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-steel">
              {summary.processingCount}
            </div>
          </div>
          <div className="px-3.5 py-2.5">
            <div className="editorial-label">Ready Dispatch</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-accent">
              {summary.readyCount}
            </div>
          </div>
          <div className="px-3.5 py-2.5 col-span-2 sm:col-span-1">
            <div className="editorial-label">Gross Value</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-ink">
              ₹{summary.totalValue.toLocaleString("en-IN")}
            </div>
          </div>
        </div>
      </div>

      {/* Shopify Filter Toolbar */}
      <div className="flex flex-col gap-2 border border-rule bg-surface p-2.5 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by #KC order, customer, phone, SKU…"
            className="h-8 w-full border border-rule-strong bg-canvas pl-8 pr-7 text-[12px] outline-none transition-colors focus:border-accent"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear search"
              className="absolute right-2 top-2 text-muted hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Quick Payment Chips */}
        <div className="flex items-center border border-rule bg-canvas p-0.5 shrink-0">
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
              onClick={() => setPaymentChip(chip.key)}
              className={`px-2.5 py-1 font-mono text-[10px] uppercase transition-colors ${
                paymentChip === chip.key
                  ? "bg-ink text-surface font-semibold"
                  : "text-muted hover:text-ink"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 shrink-0">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter internal status"
            className="h-8 border border-rule-strong bg-canvas px-2 text-[12px] outline-none focus:border-accent"
          >
            <option value="all">All Stages</option>
            {KANBAN_LANES.map((l) => (
              <option key={l.status} value={l.status}>
                {l.title}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter priority"
            className="h-8 border border-rule-strong bg-canvas px-2 text-[12px] outline-none focus:border-accent"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>

          <div className="flex items-center gap-1 border border-rule-strong bg-canvas px-2">
            <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort orders"
              className="h-8 w-full bg-transparent text-[12px] outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="priority">Priority First</option>
              <option value="value_desc">Highest Value</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bulk Stage Bar (Team Lead only — no staff assignment controls) */}
      {userRole === "team_lead" && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border border-accent bg-accent-soft px-3 py-2 text-[12px] animate-kc-pop-in">
          <span className="font-mono font-semibold text-accent">
            {selectedIds.length} selected
          </span>
          <span className="text-muted">· Update shared desk stage:</span>
          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value as InternalOrderStatus)}
            className="h-7 border border-rule-strong bg-surface px-2 text-[12px]"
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
              className="h-7 border border-crimson bg-surface px-2 text-[12px]"
            >
              <option value="">Hold reason…</option>
              {pendingReasons.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleBulkStatus}
            disabled={!bulkStatus || bulkRunning}
            className="h-7 bg-accent px-3 text-[11px] font-medium text-accent-ink transition-opacity disabled:opacity-40"
          >
            Apply Stage
          </button>
          <button
            type="button"
            onClick={() => setSelectedIds([])}
            className="ml-auto font-mono text-[10px] uppercase text-muted hover:text-ink"
          >
            Clear
          </button>
        </div>
      )}

      {/* Empty State */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No matching orders"
          description="Try clearing search filters or triggering a manual Shopify sync."
        />
      ) : viewMode === "kanban" ? (
        /* Kanban Board View */
        <div className="flex gap-3 overflow-x-auto pb-2">
          {KANBAN_LANES.map((lane) => {
            const laneOrders = filtered.filter((o) =>
              lane.status === "unassigned"
                ? o.internal_status === "unassigned" || o.internal_status === "assigned"
                : o.internal_status === lane.status
            );
            return (
              <div
                key={lane.status}
                className="flex w-[272px] shrink-0 flex-col border border-rule bg-surface"
              >
                <div className="flex items-center justify-between border-b border-rule bg-panel px-3 py-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em]">
                    {lane.title}
                  </span>
                  <span className="border border-rule bg-surface px-1.5 py-0.5 font-mono text-[10px] text-ink tabular-nums">
                    {laneOrders.length}
                  </span>
                </div>
                <div className="max-h-[65vh] space-y-2 overflow-y-auto p-2">
                  {laneOrders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setDrawerOrderId(o.id)}
                      className="w-full border border-rule bg-canvas p-2.5 text-left transition-all duration-150 hover:border-accent hover:bg-surface active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[12px] font-semibold text-accent">
                          {o.shopify_order_number}
                        </span>
                        <PriorityTag priority={o.priority} />
                      </div>
                      <div className="mt-1 truncate text-[12px] font-medium text-ink">
                        {o.customer_name}
                      </div>
                      <div className="mt-1 truncate text-[11px] text-muted">
                        {o.items[0]?.product_title || "No line items"}
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-rule pt-1.5 font-mono text-[10px] text-muted">
                        <span>
                          {o.currency} {o.total_amount.toLocaleString("en-IN")}
                        </span>
                        <span>{formatPendingDuration(o.shopify_created_at)}</span>
                      </div>
                    </button>
                  ))}
                  {laneOrders.length === 0 && (
                    <div className="py-6 text-center font-mono text-[11px] text-subtle">
                      Empty
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "list" ? (
        /* Card Grid View */
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((o) => (
            <div
              key={o.id}
              onClick={() => setDrawerOrderId(o.id)}
              className="cursor-pointer border border-rule bg-surface p-3.5 transition-all duration-150 hover:border-accent hover:bg-panel/30 active:scale-[0.99]"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[13px] font-semibold text-accent">
                  {o.shopify_order_number}
                </span>
                <InternalStatusBadge status={o.internal_status} />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[13px]">
                <span className="truncate font-medium text-ink">{o.customer_name}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {o.currency} {o.total_amount.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="mt-1 truncate text-[11px] text-muted">
                {o.items[0]?.product_title || "—"}
                {o.items.length > 1 ? ` +${o.items.length - 1} items` : ""}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <PaymentStatusBadge status={o.shopify_payment_status} />
                <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                <PriorityTag priority={o.priority} />
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-rule pt-2 font-mono text-[10px] text-muted">
                <span>Sasi · Nithiya · Kumutha</span>
                <span>{formatIstDateTime(o.shopify_created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Shopify-Style Smooth Table + Responsive Mobile List Fallback */
        <>
          <div className="hidden md:block overflow-x-auto border border-rule bg-surface">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  {userRole === "team_lead" && (
                    <th className="w-9 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filtered.length && filtered.length > 0}
                        onChange={toggleAll}
                        aria-label="Select all orders"
                      />
                    </th>
                  )}
                  <th className="px-3 py-2.5">Order</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Total</th>
                  <th className="px-3 py-2.5">Payment status</th>
                  <th className="px-3 py-2.5">Fulfillment status</th>
                  <th className="px-3 py-2.5">Items</th>
                  <th className="px-3 py-2.5">Desk stage</th>
                  <th className="px-3 py-2.5 text-right">Age</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((o) => {
                  const overdue = isOrderOverdue(
                    o.due_at,
                    o.internal_status,
                    o.is_cancelled,
                    o.shopify_fulfillment_status
                  );
                  const totalQty = o.items.reduce((sum, item) => sum + item.quantity, 0);
                  const thumb = o.items[0]?.image_url;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setDrawerOrderId(o.id)}
                      className="cursor-pointer transition-colors duration-150 hover:bg-accent-soft/25"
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
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-semibold text-accent">
                            {o.shopify_order_number}
                          </span>
                          <PriorityTag priority={o.priority} />
                          {o.is_cancelled && (
                            <span className="border border-crimson/30 bg-crimson-soft px-1 font-mono text-[9px] uppercase text-crimson">
                              Cancelled
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="ledger-cell font-mono text-[11px] text-muted whitespace-nowrap">
                        {formatIstDateTime(o.shopify_created_at)}
                      </td>
                      <td className="ledger-cell max-w-[180px]">
                        <div className="truncate font-medium text-ink">{o.customer_name}</div>
                        <div className="truncate font-mono text-[10px] text-muted">
                          {o.shipping_address?.city || o.customer_phone || "—"}
                        </div>
                      </td>
                      <td className="ledger-cell font-mono font-semibold tabular-nums whitespace-nowrap">
                        {o.currency} {o.total_amount.toLocaleString("en-IN")}
                      </td>
                      <td className="ledger-cell">
                        <PaymentStatusBadge status={o.shopify_payment_status} />
                      </td>
                      <td className="ledger-cell">
                        <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                      </td>
                      <td className="ledger-cell max-w-[220px]">
                        <div className="flex items-center gap-2">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt=""
                              className="h-7 w-7 shrink-0 border border-rule object-cover"
                            />
                          ) : (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-rule bg-panel text-muted">
                              <Package className="h-3.5 w-3.5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="truncate text-[12px] text-ink">
                              {o.items[0]?.product_title || "Order Items"}
                            </div>
                            <div className="font-mono text-[10px] text-muted">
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
                        className={`ledger-cell text-right font-mono tabular-nums whitespace-nowrap ${
                          overdue ? "text-crimson font-semibold" : "text-muted"
                        }`}
                      >
                        {formatPendingDuration(o.shopify_created_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive List (< 768px) */}
          <div className="space-y-2 md:hidden">
            {filtered.map((o) => (
              <div
                key={o.id}
                onClick={() => setDrawerOrderId(o.id)}
                className="border border-rule bg-surface p-3 transition-colors active:bg-panel"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[13px] font-semibold text-accent">
                    {o.shopify_order_number}
                  </span>
                  <InternalStatusBadge status={o.internal_status} />
                </div>
                <div className="mt-1 flex items-center justify-between gap-2 text-[13px]">
                  <span className="truncate font-medium">{o.customer_name}</span>
                  <span className="font-mono font-semibold tabular-nums shrink-0">
                    {o.currency} {o.total_amount.toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <PaymentStatusBadge status={o.shopify_payment_status} />
                  <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                  <PriorityTag priority={o.priority} />
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-rule pt-1.5 font-mono text-[10px] text-muted">
                  <span className="truncate">{formatIstDateTime(o.shopify_created_at)}</span>
                  <span>Age {formatPendingDuration(o.shopify_created_at)}</span>
                </div>
              </div>
            ))}
          </div>
        </>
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
    </div>
  );
}
