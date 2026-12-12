"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Columns3,
  List,
  Package,
  Search,
  Shuffle,
  Table2,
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
import { formatPendingDuration, isOrderOverdue } from "@/lib/timezone";
import type {
  HoldReasonCode,
  InternalOrderStatus,
  Order,
  OrderPriority,
  PendingReason,
  StaffMember,
  UserRole,
} from "@/lib/types";

const KANBAN_LANES: Array<{ status: InternalOrderStatus; title: string }> = [
  { status: "unassigned", title: "Unassigned" },
  { status: "assigned", title: "Assigned" },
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
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [viewMode, setViewMode] = useState<"table" | "kanban" | "list">("table");
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [staffFilter, setStaffFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"oldest" | "newest" | "value_desc" | "priority">("oldest");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);

  const [bulkStaffId, setBulkStaffId] = useState("");
  const [bulkStatus, setBulkStatus] = useState<InternalOrderStatus | "">("");
  const [bulkHoldReason, setBulkHoldReason] = useState<HoldReasonCode | "">("");
  const [bulkRunning, setBulkRunning] = useState(false);

  async function reloadOrders() {
    const res = await fetch(`/api/orders${presetQuery ? `?${presetQuery}` : ""}`);
    if (res.ok) {
      const data = (await res.json()) as { orders: Order[] };
      setOrders(data.orders);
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
    return orders
      .filter((o) => {
        if (statusFilter !== "all" && o.internal_status !== statusFilter) return false;
        if (priorityFilter !== "all" && o.priority !== priorityFilter) return false;
        if (staffFilter !== "all") {
          if (staffFilter === "unassigned" && o.assigned_staff_id !== null) return false;
          if (staffFilter !== "unassigned" && o.assigned_staff_id !== staffFilter) return false;
        }
        if (q) {
          const hay = [
            o.shopify_order_number,
            o.customer_name,
            o.customer_phone || "",
            o.assigned_staff_name || "",
            ...o.items.map((i) => `${i.product_title} ${i.sku || ""}`),
          ]
            .join(" ")
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "oldest") {
          return new Date(a.shopify_created_at).getTime() - new Date(b.shopify_created_at).getTime();
        }
        if (sortBy === "newest") {
          return new Date(b.shopify_created_at).getTime() - new Date(a.shopify_created_at).getTime();
        }
        if (sortBy === "value_desc") return b.total_amount - a.total_amount;
        return prioWeight[b.priority] - prioWeight[a.priority];
      });
  }, [orders, search, statusFilter, priorityFilter, staffFilter, sortBy]);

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

  async function handleAutoAllocate() {
    setBulkRunning(true);
    try {
      const res = await fetch("/api/orders/allocate", { method: "POST" });
      const data = (await res.json()) as { assignedCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "Allocation failed");
      pushToast(`Auto-allocated ${data.assignedCount || 0} orders`, { variant: "success" });
      await reloadOrders();
    } catch (err) {
      pushToast("Allocation failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setBulkRunning(false);
    }
  }

  async function handleBulkAssign() {
    if (!bulkStaffId || selectedIds.length === 0) return;
    setBulkRunning(true);
    try {
      const res = await fetch("/api/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_ids: selectedIds,
          action: "assign",
          staff_id: bulkStaffId,
        }),
      });
      if (!res.ok) throw new Error("Bulk assign failed");
      pushToast(`Assigned ${selectedIds.length} orders`, { variant: "success" });
      setSelectedIds([]);
      await reloadOrders();
    } catch (err) {
      pushToast("Bulk assign failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setBulkRunning(false);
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
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">{subtitle}</div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">
            {title}{" "}
            <span className="font-mono text-sm font-normal text-muted tabular-nums">
              ({filtered.length})
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {userRole === "team_lead" && (
            <button
              type="button"
              onClick={handleAutoAllocate}
              disabled={bulkRunning}
              className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-3 text-[12px] font-medium hover:bg-panel"
            >
              <Shuffle className="h-3.5 w-3.5 text-accent" />
              <span>Auto-Allocate Unassigned</span>
            </button>
          )}

          <div className="flex border border-rule bg-surface" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex h-8 items-center gap-1 px-2.5 text-[11px] font-mono uppercase ${
                viewMode === "table" ? "bg-ink text-surface" : "text-muted hover:bg-panel"
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("kanban")}
              className={`inline-flex h-8 items-center gap-1 px-2.5 text-[11px] font-mono uppercase ${
                viewMode === "kanban" ? "bg-ink text-surface" : "text-muted hover:bg-panel"
              }`}
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Kanban</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex h-8 items-center gap-1 px-2.5 text-[11px] font-mono uppercase ${
                viewMode === "list" ? "bg-ink text-surface" : "text-muted hover:bg-panel"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Cards</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 gap-2 border border-rule bg-surface p-2.5 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by #KC order, customer, SKU…"
            className="h-8 w-full border border-rule-strong bg-canvas pl-8 pr-2.5 text-[12px] outline-none focus:border-accent"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter internal status"
          className="h-8 border border-rule-strong bg-canvas px-2 text-[12px]"
        >
          <option value="all">All Internal Statuses</option>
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
          className="h-8 border border-rule-strong bg-canvas px-2 text-[12px]"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent</option>
          <option value="high">High</option>
          <option value="normal">Normal</option>
          <option value="low">Low</option>
        </select>
        {userRole !== "staff" && (
          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label="Filter assignee"
            className="h-8 border border-rule-strong bg-canvas px-2 text-[12px]"
          >
            <option value="all">All Assignees</option>
            <option value="unassigned">Unassigned Only</option>
            {staffMembers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.profile?.full_name || s.staff_code}
              </option>
            ))}
          </select>
        )}
        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-muted" />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort orders"
            className="h-8 w-full border border-rule-strong bg-canvas px-2 text-[12px]"
          >
            <option value="oldest">Oldest First (FIFO)</option>
            <option value="newest">Newest First</option>
            <option value="priority">Priority First</option>
            <option value="value_desc">Highest Value</option>
          </select>
        </div>
      </div>

      {/* Bulk Action Bar (Team Lead only) */}
      {userRole === "team_lead" && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border border-accent bg-accent-soft px-3 py-2 text-[12px]">
          <span className="font-mono font-semibold text-accent">
            {selectedIds.length} selected
          </span>
          <select
            value={bulkStaffId}
            onChange={(e) => setBulkStaffId(e.target.value)}
            className="h-7 border border-rule-strong bg-surface px-2 text-[12px]"
          >
            <option value="">Assign to staff…</option>
            {staffMembers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.profile?.full_name || s.staff_code}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={handleBulkAssign}
            disabled={!bulkStaffId || bulkRunning}
            className="h-7 bg-ink px-2.5 text-[11px] font-medium text-surface disabled:opacity-40"
          >
            Assign
          </button>

          <span className="text-muted">|</span>
          <select
            value={bulkStatus}
            onChange={(e) => setBulkStatus(e.target.value as InternalOrderStatus)}
            className="h-7 border border-rule-strong bg-surface px-2 text-[12px]"
          >
            <option value="">Set status…</option>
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
            className="h-7 bg-accent px-2.5 text-[11px] font-medium text-accent-ink disabled:opacity-40"
          >
            Apply Status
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
        /* Kanban View */
        <div className="flex gap-3 overflow-x-auto pb-2">
          {KANBAN_LANES.map((lane) => {
            const laneOrders = filtered.filter((o) => o.internal_status === lane.status);
            return (
              <div
                key={lane.status}
                className="w-[260px] shrink-0 border border-rule bg-surface flex flex-col"
              >
                <div className="flex items-center justify-between border-b border-rule bg-panel px-3 py-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.06em]">
                    {lane.title}
                  </span>
                  <span className="font-mono text-[11px] text-muted tabular-nums">
                    {laneOrders.length}
                  </span>
                </div>
                <div className="space-y-2 p-2 max-h-[65vh] overflow-y-auto">
                  {laneOrders.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => setDrawerOrderId(o.id)}
                      className="w-full border border-rule bg-canvas p-2.5 text-left hover:border-accent"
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
                      <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-muted">
                        <span>{o.assigned_staff_name || "Unassigned"}</span>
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
        /* Mobile / Compact Card List View */
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((o) => (
            <div
              key={o.id}
              onClick={() => setDrawerOrderId(o.id)}
              className="cursor-pointer border border-rule bg-surface p-3 hover:border-accent"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[13px] font-semibold text-accent">
                  {o.shopify_order_number}
                </span>
                <InternalStatusBadge status={o.internal_status} />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[13px]">
                <span className="font-medium truncate">{o.customer_name}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {o.currency} {o.total_amount.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <PaymentStatusBadge status={o.shopify_payment_status} />
                <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                <PriorityTag priority={o.priority} />
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-rule pt-2 font-mono text-[11px] text-muted">
                <span>{o.assigned_staff_name || "Unassigned"}</span>
                <span>Pending {formatPendingDuration(o.shopify_created_at)}</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Structured Data Grid Table + Responsive Mobile List Fallback */
        <>
          <div className="hidden md:block overflow-x-auto border border-rule bg-surface">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  {userRole === "team_lead" && (
                    <th className="w-9 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filtered.length && filtered.length > 0}
                        onChange={toggleAll}
                        aria-label="Select all orders"
                      />
                    </th>
                  )}
                  <th className="px-3 py-2">Order</th>
                  <th className="px-3 py-2">Customer &amp; Items</th>
                  <th className="px-3 py-2">Payment</th>
                  <th className="px-3 py-2">Shopify</th>
                  <th className="px-3 py-2">Internal Desk</th>
                  <th className="px-3 py-2">Assignee</th>
                  <th className="px-3 py-2">Priority</th>
                  <th className="px-3 py-2 text-right">Amount</th>
                  <th className="px-3 py-2 text-right">Age</th>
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
                  return (
                    <tr
                      key={o.id}
                      onClick={() => setDrawerOrderId(o.id)}
                      className="cursor-pointer hover:bg-panel/60 transition-colors"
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
                      <td className="ledger-cell font-mono font-semibold text-accent whitespace-nowrap">
                        {o.shopify_order_number}
                        {o.is_cancelled && (
                          <span className="ml-1.5 text-[10px] uppercase text-crimson">
                            CANC
                          </span>
                        )}
                      </td>
                      <td className="ledger-cell max-w-[230px]">
                        <div className="truncate font-medium text-ink">{o.customer_name}</div>
                        <div className="truncate text-[11px] text-muted">
                          {o.items[0]?.product_title || "—"}
                          {o.items.length > 1 ? ` +${o.items.length - 1}` : ""}
                        </div>
                      </td>
                      <td className="ledger-cell">
                        <PaymentStatusBadge status={o.shopify_payment_status} />
                      </td>
                      <td className="ledger-cell">
                        <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                      </td>
                      <td className="ledger-cell">
                        <InternalStatusBadge status={o.internal_status} />
                      </td>
                      <td className="ledger-cell text-muted truncate max-w-[130px]">
                        {o.assigned_staff_name || "Unassigned"}
                      </td>
                      <td className="ledger-cell">
                        <PriorityTag priority={o.priority} />
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums whitespace-nowrap">
                        {o.currency} {o.total_amount.toLocaleString("en-IN")}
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
                className="border border-rule bg-surface p-3 active:bg-panel"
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
                  <span className="truncate">{o.assigned_staff_name || "Unassigned"}</span>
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
