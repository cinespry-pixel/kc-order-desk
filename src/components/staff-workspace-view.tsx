"use client";

import React, { useEffect, useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, Clock, PauseCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { OrderDetailDrawer } from "@/components/order-detail-drawer";
import { ShopifyLiveWatcher } from "@/components/shopify-live-watcher";
import { InternalStatusBadge, PriorityTag } from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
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
  const [stageFilter, setStageFilter] = useState<
    "all" | "processing" | "packing" | "ready_to_dispatch" | "on_hold"
  >("all");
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

  const allActiveOrders = useMemo(
    () => orders.filter((o) => !o.is_cancelled),
    [orders]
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
  const completedOrders = allActiveOrders.filter((o) => o.internal_status === "completed");
  const visibleRemaining = useMemo(() => {
    const base =
      stageFilter === "all"
        ? sharedRemainingOrders
        : sharedRemainingOrders.filter((o) => o.internal_status === stageFilter);
    return [...base].sort(
      (a, b) =>
        new Date(b.shopify_created_at).getTime() - new Date(a.shopify_created_at).getTime()
    );
  }, [sharedRemainingOrders, stageFilter]);

  const overdueOrders = sharedRemainingOrders.filter((o) =>
    isOrderOverdue(
      o.due_at,
      o.internal_status,
      o.is_cancelled,
      o.shopify_fulfillment_status
    )
  );
  const onHoldOrders = sharedRemainingOrders.filter((o) => o.internal_status === "on_hold");

  const dailyTarget =
    staffMembers.reduce((acc, s) => acc + (s.daily_target || 0), 0) ||
    activeStaff?.daily_target ||
    36;
  const completionPct =
    dailyTarget > 0
      ? Math.min(100, Math.round((completedOrders.length / dailyTarget) * 1000) / 10)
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
    <PageTransition>
      <PageHeader
        eyebrow={`Shared Operations Workbench · Sasi, Nithiya & Kumutha · ${todayIst} (IST)`}
        title={`Order Processing Desk — ${activeStaff?.profile?.full_name || user.full_name}`}
        badge={
          <ShopifyLiveWatcher
            onOrdersChanged={() => {
              reload();
            }}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap rounded-[10px] border border-rule bg-surface p-0.5 shadow-card">
              {(
                [
                  { key: "all", label: `All Open Orders (${sharedRemainingOrders.length})` },
                  { key: "processing", label: "Processing" },
                  { key: "packing", label: "Packing" },
                  { key: "ready_to_dispatch", label: "Ready" },
                  { key: "on_hold", label: "On Hold" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setStageFilter(tab.key)}
                  className={`rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                    stageFilter === tab.key
                      ? "bg-accent text-accent-ink"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {user.role_id !== "staff" && staffMembers.length > 0 && (
              <select
                value={selectedStaffId}
                onChange={(e) => setSelectedStaffId(e.target.value)}
                className="h-9 rounded-[10px] border border-rule-strong bg-surface px-3 text-[12px]"
              >
                {staffMembers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.profile?.full_name || s.staff_code} ({s.staff_code})
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      />

      {/* Shared Desk Metrics */}
      <SurfaceCard padding="none">
        <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rule sm:grid-cols-3 lg:grid-cols-6">
          <div className="p-4">
            <div className="text-[12px] text-muted">Open Queue</div>
            <div className="mt-1 text-[20px] font-semibold tabular-nums">
              {sharedRemainingOrders.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-muted">Today&apos;s New</div>
            <div className="mt-1 text-[20px] font-semibold tabular-nums text-accent">
              {todaysOrders.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-muted">Completed</div>
            <div className="mt-1 text-[20px] font-semibold tabular-nums text-emerald">
              {completedOrders.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-muted">Overdue</div>
            <div className="mt-1 text-[20px] font-semibold tabular-nums text-crimson">
              {overdueOrders.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-muted">On Hold</div>
            <div className="mt-1 text-[20px] font-semibold tabular-nums text-amber">
              {onHoldOrders.length}
            </div>
          </div>
          <div className="p-4">
            <div className="text-[12px] text-muted">Desk Pace</div>
            <div className="mt-1 text-[20px] font-semibold tabular-nums">
              {completedOrders.length}/{dailyTarget}{" "}
              <span className="text-[13px] font-normal text-muted">({completionPct}%)</span>
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* Open Shared Queue */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title={`Open Orders to Process (${visibleRemaining.length})`}
          subtitle="Collaborative shared queue · Sorted newest first"
          action={
            <span className="text-[12px] text-muted">Click any order for notes &amp; holds</span>
          }
        />

        {visibleRemaining.length === 0 ? (
          <div className="p-5">
            <EmptyState
              icon={CheckCircle2}
              title="All open orders completed"
              description="No pending orders remain in this queue."
            />
          </div>
        ) : (
          <div className="divide-y divide-rule">
            {visibleRemaining.map((o) => {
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
                  className="flex flex-col gap-3 p-4 transition-colors duration-150 sm:flex-row sm:items-center sm:justify-between hover:bg-panel/45"
                >
                  <button
                    type="button"
                    onClick={() => setDrawerOrderId(o.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-accent tabular-nums">
                        {o.shopify_order_number}
                      </span>
                      <InternalStatusBadge status={o.internal_status} />
                      <PriorityTag priority={o.priority} />
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-crimson-soft px-2 py-0.5 text-[11px] font-semibold text-crimson">
                          <Clock className="h-3 w-3" /> Overdue
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5 text-[13px] font-medium text-ink">
                      {o.customer_name} · {o.items[0]?.product_title}
                      {o.items.length > 1 ? ` +${o.items.length - 1} items` : ""}
                    </div>
                    {o.hold_reason_code && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-amber">
                        <PauseCircle className="h-3.5 w-3.5" />
                        Hold: {o.hold_reason_code.replace(/_/g, " ")}
                        {o.hold_reason_notes ? ` — ${o.hold_reason_notes}` : ""}
                      </div>
                    )}
                  </button>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-[12px] text-muted tabular-nums">
                      {formatPendingDuration(o.shopify_created_at)}
                    </span>
                    {user.role_id !== "managing_director" && next && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={busyId === o.id}
                        onClick={() => handleQuickAdvance(o)}
                      >
                        <span className="capitalize">Move to {next.replace(/_/g, " ")}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setDrawerOrderId(o.id)}>
                      Details
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SurfaceCard>

      {/* Completed Orders */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader title={`Completed Orders (${completedOrders.length})`} subtitle="History" />
        <div className="divide-y divide-rule">
          {completedOrders.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => setDrawerOrderId(o.id)}
              className="flex w-full items-center justify-between px-4 py-3 text-left text-[13px] transition-colors hover:bg-panel/45"
            >
              <span className="font-semibold text-emerald tabular-nums">
                {o.shopify_order_number}
              </span>
              <span className="truncate px-3 text-ink">{o.customer_name}</span>
              <span className="shrink-0 font-medium tabular-nums text-muted">
                {o.currency} {o.total_amount.toLocaleString("en-IN")}
              </span>
            </button>
          ))}
          {completedOrders.length === 0 && (
            <p className="px-4 py-8 text-center text-[13px] text-muted">
              No completed orders recorded yet.
            </p>
          )}
        </div>
      </SurfaceCard>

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
    </PageTransition>
  );
}
