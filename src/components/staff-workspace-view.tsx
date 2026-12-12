"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, PauseCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { OrderDetailDrawer } from "@/components/order-detail-drawer";
import { InternalStatusBadge, PriorityTag } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { formatPendingDuration, getIstBusinessDate, isOrderOverdue } from "@/lib/timezone";
import type {
  InternalOrderStatus,
  Order,
  PendingReason,
  Profile,
  StaffMember,
} from "@/lib/types";

const NEXT_STAGE: Partial<Record<InternalOrderStatus, InternalOrderStatus>> = {
  unassigned: "processing",
  assigned: "processing",
  processing: "packing",
  packing: "ready_to_dispatch",
  ready_to_dispatch: "completed",
};

export function StaffWorkspaceView({
  user,
  staffMembers,
  initialOrders,
  pendingReasons,
}: {
  user: Profile;
  staffMembers: StaffMember[];
  initialOrders: Order[];
  pendingReasons: PendingReason[];
}) {
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    user.role_id === "staff" ? user.id : staffMembers[0]?.id || ""
  );
  const [queueScope, setQueueScope] = useState<"shared" | "mine">("shared");
  const [drawerOrderId, setDrawerOrderId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function reload() {
    const res = await fetch("/api/orders");
    if (res.ok) {
      const data = (await res.json()) as { orders: Order[] };
      setOrders(data.orders);
    }
  }

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const poll = setInterval(reload, 20_000);
    if (!supabase) return () => clearInterval(poll);

    const channel = supabase
      .channel("kc-workspace-orders")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => reload()
      )
      .subscribe();

    return () => {
      clearInterval(poll);
      supabase.removeChannel(channel);
    };
  }, []);

  const activeStaff = staffMembers.find((s) => s.id === selectedStaffId) || staffMembers[0];
  const activeStaffId = activeStaff?.id || user.id;

  const allActiveOrders = useMemo(
    () => orders.filter((o) => !o.is_cancelled),
    [orders]
  );

  const myOrders = useMemo(
    () => allActiveOrders.filter((o) => o.assigned_staff_id === activeStaffId),
    [allActiveOrders, activeStaffId]
  );

  const sharedRemainingOrders = useMemo(
    () =>
      allActiveOrders.filter(
        (o) =>
          o.internal_status !== "completed" &&
          o.shopify_fulfillment_status !== "fulfilled"
      ),
    [allActiveOrders]
  );

  const todayIst = getIstBusinessDate();
  const todaysOrders = allActiveOrders.filter((o) => o.business_date === todayIst);
  const myCompleted = myOrders.filter((o) => o.internal_status === "completed");
  const myRemaining = myOrders.filter(
    (o) =>
      o.internal_status !== "completed" &&
      o.shopify_fulfillment_status !== "fulfilled"
  );
  const visibleRemaining = queueScope === "shared" ? sharedRemainingOrders : myRemaining;

  const overdueOrders = sharedRemainingOrders.filter((o) =>
    isOrderOverdue(
      o.due_at,
      o.internal_status,
      o.is_cancelled,
      o.shopify_fulfillment_status
    )
  );
  const onHoldOrders = sharedRemainingOrders.filter((o) => o.internal_status === "on_hold");

  const dailyTarget = activeStaff?.daily_target || 12;
  const completionPct =
    dailyTarget > 0
      ? Math.min(100, Math.round((myCompleted.length / dailyTarget) * 1000) / 10)
      : 0;

  async function handleQuickAdvance(order: Order) {
    const next = NEXT_STAGE[order.internal_status];
    if (!next) return;
    setBusyId(order.id);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_status: next,
          notes: `Processed by ${user.full_name} in Shared Workbench`,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      pushToast(`${order.shopify_order_number} → ${next.replace(/_/g, " ")}`, {
        variant: "success",
      });
      await reload();
    } catch (err) {
      pushToast("Update failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Shared Operations Workbench · Sasi, Nithiya &amp; Kumutha · {todayIst} (IST)
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">
            {activeStaff?.profile?.full_name || user.full_name} — Order Processing Desk
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-rule bg-surface">
            <button
              type="button"
              onClick={() => setQueueScope("shared")}
              className={`px-2.5 py-1.5 font-mono text-[11px] uppercase ${
                queueScope === "shared" ? "bg-ink text-surface" : "text-muted hover:bg-panel"
              }`}
            >
              All Open Orders ({sharedRemainingOrders.length})
            </button>
            <button
              type="button"
              onClick={() => setQueueScope("mine")}
              className={`px-2.5 py-1.5 font-mono text-[11px] uppercase ${
                queueScope === "mine" ? "bg-ink text-surface" : "text-muted hover:bg-panel"
              }`}
            >
              My Queue ({myRemaining.length})
            </button>
          </div>

          {user.role_id !== "staff" && staffMembers.length > 0 && (
            <select
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="h-8 border border-rule-strong bg-surface px-2.5 text-[12px]"
            >
              {staffMembers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.profile?.full_name || s.staff_code} ({s.staff_code})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Personal & Shared Desk Metrics Strip */}
      <div className="grid grid-cols-2 divide-y sm:divide-x divide-rule border border-rule-strong bg-surface sm:grid-cols-4 lg:grid-cols-7">
        <div className="p-3">
          <div className="editorial-label">Shared Open</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {sharedRemainingOrders.length}
          </div>
        </div>
        <div className="p-3">
          <div className="editorial-label">Today&apos;s New</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-accent">
            {todaysOrders.length}
          </div>
        </div>
        <div className="p-3">
          <div className="editorial-label">Handled by Me</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-emerald">
            {myCompleted.length}
          </div>
        </div>
        <div className="p-3">
          <div className="editorial-label">My Active</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {myRemaining.length}
          </div>
        </div>
        <div className="p-3">
          <div className="editorial-label">Overdue (Desk)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-crimson">
            {overdueOrders.length}
          </div>
        </div>
        <div className="p-3">
          <div className="editorial-label">On Hold (Desk)</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-amber">
            {onHoldOrders.length}
          </div>
        </div>
        <div className="p-3">
          <div className="editorial-label">Target Pace</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums">
            {myCompleted.length}/{dailyTarget}{" "}
            <span className="text-[12px] text-muted">({completionPct}%)</span>
          </div>
        </div>
      </div>

      {/* Active Shared / Personal Queue */}
      <section className="border border-rule bg-surface">
        <div className="flex items-center justify-between border-b border-rule bg-panel px-4 py-2.5">
          <div>
            <div className="editorial-label">
              {queueScope === "shared"
                ? "Collaborative Team Queue — Any Staff Member Can Process"
                : "Orders Attributed to Selected Staff"}
            </div>
            <h2 className="text-[14px] font-semibold">
              Open Orders to Process ({visibleRemaining.length})
            </h2>
          </div>
          <span className="font-mono text-[11px] text-muted">
            Click order for notes / hold reason
          </span>
        </div>

        {visibleRemaining.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="All open orders completed"
            description="No pending orders remain in this queue."
          />
        ) : (
          <div className="divide-y divide-rule">
            {visibleRemaining
              .sort((a, b) => {
                const pw = { urgent: 4, high: 3, normal: 2, low: 1 };
                if (pw[b.priority] !== pw[a.priority]) return pw[b.priority] - pw[a.priority];
                return (
                  new Date(a.shopify_created_at).getTime() -
                  new Date(b.shopify_created_at).getTime()
                );
              })
              .map((o) => {
                const next = NEXT_STAGE[o.internal_status];
                const overdue = isOrderOverdue(
                  o.due_at,
                  o.internal_status,
                  o.is_cancelled,
                  o.shopify_fulfillment_status
                );
                return (
                  <div
                    key={o.id}
                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-panel/50"
                  >
                    <button
                      type="button"
                      onClick={() => setDrawerOrderId(o.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[13px] font-semibold text-accent">
                          {o.shopify_order_number}
                        </span>
                        <InternalStatusBadge status={o.internal_status} />
                        <PriorityTag priority={o.priority} />
                        {o.assigned_staff_name && (
                          <span className="border border-rule bg-panel px-1.5 py-0.5 font-mono text-[10px] text-muted">
                            Handled by: {o.assigned_staff_name}
                          </span>
                        )}
                        {overdue && (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-crimson font-semibold">
                            <Clock className="h-3 w-3" /> Overdue
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-[13px] font-medium text-ink">
                        {o.customer_name} · {o.items[0]?.product_title}
                        {o.items.length > 1 ? ` +${o.items.length - 1} items` : ""}
                      </div>
                      {o.hold_reason_code && (
                        <div className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-amber">
                          <PauseCircle className="h-3 w-3" />
                          Hold: {o.hold_reason_code.replace(/_/g, " ")}
                          {o.hold_reason_notes ? ` — ${o.hold_reason_notes}` : ""}
                        </div>
                      )}
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono text-[11px] text-muted tabular-nums">
                        {formatPendingDuration(o.shopify_created_at)}
                      </span>
                      {user.role_id !== "managing_director" && next && (
                        <button
                          type="button"
                          disabled={busyId === o.id}
                          onClick={() => handleQuickAdvance(o)}
                          className="inline-flex h-8 items-center gap-1.5 bg-ink px-3 text-[12px] font-medium text-surface hover:opacity-90 disabled:opacity-50"
                        >
                          <span>Move to {next.replace(/_/g, " ")}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDrawerOrderId(o.id)}
                        className="h-8 border border-rule-strong bg-surface px-2.5 text-[12px] hover:bg-panel"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </section>

      {/* Completed Orders */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Completed History</div>
          <h2 className="text-[14px] font-semibold">
            Completed Orders ({myCompleted.length})
          </h2>
        </div>
        <div className="divide-y divide-rule">
          {myCompleted.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setDrawerOrderId(o.id)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[12px] hover:bg-panel/50"
            >
              <span className="font-mono font-semibold text-emerald">
                {o.shopify_order_number}
              </span>
              <span className="truncate px-3 text-ink">{o.customer_name}</span>
              <span className="font-mono text-muted shrink-0">
                {o.currency} {o.total_amount.toLocaleString("en-IN")}
              </span>
            </button>
          ))}
          {myCompleted.length === 0 && (
            <p className="px-4 py-6 text-center text-[12px] text-muted">
              No completed orders recorded yet for this staff member.
            </p>
          )}
        </div>
      </section>

      <OrderDetailDrawer
        orderId={drawerOrderId}
        open={Boolean(drawerOrderId)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDrawerOrderId(null);
        }}
        userRole={user.role_id}
        userId={user.id}
        staffMembers={staffMembers}
        pendingReasons={pendingReasons}
        onOrderUpdated={reload}
      />
    </div>
  );
}
