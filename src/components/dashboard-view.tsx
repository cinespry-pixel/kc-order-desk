"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  RefreshCw,
  Shuffle,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  FulfillmentStatusBadge,
  InternalStatusBadge,
  PriorityTag,
} from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { formatIstDateTime, formatPendingDuration, shiftIstDateDays } from "@/lib/timezone";
import type { DashboardMetrics, UserRole } from "@/lib/types";

export function DashboardView({
  initialMetrics,
  userRole,
}: {
  initialMetrics: DashboardMetrics;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics);
  const [preset, setPreset] = useState<"all" | "today" | "7d" | "30d" | "custom">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [allocating, setAllocating] = useState(false);
  const [syncing, setSyncing] = useState(false);

  async function refreshDashboard(from = dateFrom, to = dateTo) {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (from) qs.set("dateFrom", from);
      if (to) qs.set("dateTo", to);
      const res = await fetch(`/api/dashboard?${qs.toString()}`);
      if (res.ok) {
        setMetrics((await res.json()) as DashboardMetrics);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const id = setInterval(() => {
      refreshDashboard();
    }, 30_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFrom, dateTo]);

  function applyPreset(next: "all" | "today" | "7d" | "30d" | "custom") {
    setPreset(next);
    const today = initialMetrics.business_date_ist;
    if (next === "all") {
      setDateFrom("");
      setDateTo("");
      refreshDashboard("", "");
    } else if (next === "today") {
      setDateFrom(today);
      setDateTo(today);
      refreshDashboard(today, today);
    } else if (next === "7d") {
      const from = shiftIstDateDays(today, -6);
      setDateFrom(from);
      setDateTo(today);
      refreshDashboard(from, today);
    } else if (next === "30d") {
      const from = shiftIstDateDays(today, -29);
      setDateFrom(from);
      setDateTo(today);
      refreshDashboard(from, today);
    }
  }

  async function handleAutoAllocate() {
    setAllocating(true);
    try {
      const res = await fetch("/api/orders/allocate", { method: "POST" });
      const data = (await res.json()) as { assignedCount?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "Allocation failed");
      pushToast(
        data.assignedCount
          ? `Allocated ${data.assignedCount} orders`
          : "No eligible unassigned orders",
        { variant: "success" }
      );
      await refreshDashboard();
    } catch (err) {
      pushToast("Auto-allocation failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setAllocating(false);
    }
  }

  async function handleSyncShopify() {
    setSyncing(true);
    try {
      const res = await fetch("/api/integrations/shopify/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sync_type: "incremental" }),
      });
      const data = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Sync failed");
      pushToast("Shopify Sync Completed", {
        description: data.message,
        variant: "success",
      });
      await refreshDashboard();
    } catch (err) {
      pushToast("Shopify Sync Error", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSyncing(false);
    }
  }

  const kpiCells: Array<{
    label: string;
    value: string | number;
    href: string;
    tone?: "default" | "accent" | "crimson" | "emerald" | "amber";
    sub?: string;
  }> = [
    { label: "Total Orders", value: metrics.total_orders, href: "/orders" },
    { label: "Today's New", value: metrics.todays_new_orders, href: "/orders", tone: "accent" },
    { label: "Prev. Pending", value: metrics.previous_pending_orders, href: "/orders/unfulfilled", tone: "amber" },
    { label: "Unfulfilled", value: metrics.unfulfilled_orders, href: "/orders/unfulfilled" },
    { label: "Part. Fulfilled", value: metrics.partially_fulfilled_orders, href: "/orders/unfulfilled" },
    { label: "Payment Pending", value: metrics.payment_pending_orders, href: "/orders/payment-pending", tone: "amber" },
    { label: "Fulfilled Today", value: metrics.fulfilled_today, href: "/orders", tone: "emerald", sub: `${metrics.completed_today_internal} internal` },
    { label: "Overdue Orders", value: metrics.overdue_orders, href: "/orders/overdue", tone: metrics.overdue_orders > 0 ? "crimson" : "default" },
    { label: "On Hold", value: metrics.on_hold_orders, href: "/orders/on-hold", tone: metrics.on_hold_orders > 0 ? "amber" : "default" },
    { label: "Remaining Load", value: metrics.remaining_daily_workload, href: "/orders/unfulfilled" },
    { label: "Completion", value: `${metrics.daily_completion_pct}%`, href: "/reports", tone: "emerald" },
  ];

  const toneClass = (t?: string) => {
    if (t === "accent") return "text-accent";
    if (t === "crimson") return "text-crimson";
    if (t === "emerald") return "text-emerald";
    if (t === "amber") return "text-amber";
    return "text-ink";
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col gap-3 border-b border-rule pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="editorial-label">
            Operations Ledger · Business Date {metrics.business_date_ist} (IST)
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-ink">
            Fulfillment &amp; Dispatch Overview
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-rule bg-surface">
            {(
              [
                ["all", "All"],
                ["today", "Today"],
                ["7d", "7D"],
                ["30d", "30D"],
                ["custom", "Custom"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => applyPreset(id)}
                className={`px-2.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.06em] transition-colors ${
                  preset === id
                    ? "bg-ink text-surface font-semibold"
                    : "text-muted hover:bg-panel hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {preset === "custom" && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                aria-label="Date from"
                className="h-8 border border-rule-strong bg-surface px-2 font-mono text-[11px]"
              />
              <span className="text-muted text-[11px]">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                aria-label="Date to"
                className="h-8 border border-rule-strong bg-surface px-2 font-mono text-[11px]"
              />
              <button
                type="button"
                onClick={() => refreshDashboard()}
                className="h-8 border border-rule-strong bg-panel px-2.5 font-mono text-[11px] uppercase hover:bg-panel-hover"
              >
                Apply
              </button>
            </div>
          )}

          {userRole === "team_lead" && (
            <>
              <button
                type="button"
                onClick={handleAutoAllocate}
                disabled={allocating}
                className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-3 text-[12px] font-medium text-ink hover:bg-panel disabled:opacity-50"
              >
                <Shuffle className="h-3.5 w-3.5 text-accent" />
                <span>{allocating ? "Allocating…" : "Auto-Allocate"}</span>
              </button>
              <button
                type="button"
                onClick={handleSyncShopify}
                disabled={syncing}
                className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink hover:opacity-95 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                <span>{syncing ? "Syncing…" : "Sync Shopify"}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Ruled Swiss KPI Ledger Strip */}
      <section aria-label="Operational KPIs" className="border border-rule-strong bg-surface">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y divide-x divide-rule">
          {kpiCells.map((cell) => (
            <Link
              key={cell.label}
              href={cell.href}
              className="group flex flex-col justify-between p-3 hover:bg-panel transition-colors"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  {cell.label}
                </span>
                <ArrowUpRight className="h-3 w-3 shrink-0 text-subtle opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className={`mt-2 font-mono text-xl font-semibold tabular-nums ${toneClass(cell.tone)}`}>
                {loading ? "—" : cell.value}
              </div>
              {cell.sub && (
                <div className="mt-0.5 font-mono text-[10px] text-subtle truncate">
                  {cell.sub}
                </div>
              )}
            </Link>
          ))}
        </div>
        {/* Daily completion bar */}
        <div className="flex items-center gap-3 border-t border-rule bg-panel px-3 py-1.5">
          <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
            Daily Target Pace
          </span>
          <div className="h-1.5 flex-1 bg-rule">
            <div
              className="h-full bg-emerald transition-[width] duration-300"
              style={{ width: `${Math.min(100, metrics.daily_completion_pct)}%` }}
            />
          </div>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-ink">
            {metrics.daily_completion_pct}%
          </span>
        </div>
      </section>

      {/* Asymmetric Editorial Split: 8 Cols Primary Analytics + 4 Cols Telemetry */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Left 8 Columns */}
        <div className="space-y-5 xl:col-span-8 min-w-0">
          {/* Fulfillment Trends Chart */}
          <section className="border border-rule bg-surface p-4">
            <div className="mb-3 flex items-center justify-between border-b border-rule pb-2">
              <div>
                <div className="editorial-label">7-Day Throughput</div>
                <h2 className="text-[14px] font-semibold text-ink">
                  Incoming Volume vs. Internal Completion
                </h2>
              </div>
              <Link
                href="/reports"
                className="font-mono text-[11px] text-accent hover:underline"
              >
                Full Analytics →
              </Link>
            </div>
            <div className="h-56 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={metrics.fulfillment_trends}>
                  <CartesianGrid stroke="var(--border-rule)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    axisLine={{ stroke: "var(--border-strong)" }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    axisLine={false}
                    tickLine={false}
                    width={28}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "0px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="new_orders" name="New Orders" fill="var(--status-steel)" barSize={16} isAnimationActive={false} />
                  <Bar dataKey="completed" name="Completed" fill="var(--status-emerald)" barSize={16} isAnimationActive={false} />
                  <Line
                    type="monotone"
                    dataKey="pending"
                    name="Open Backlog"
                    stroke="var(--accent-primary)"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "var(--accent-primary)" }}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Staff Productivity Ledger */}
          <section className="border border-rule bg-surface">
            <div className="flex items-center justify-between border-b border-rule px-4 py-3">
              <div>
                <div className="editorial-label">Allocation &amp; Velocity</div>
                <h2 className="text-[14px] font-semibold text-ink">
                  Staff Performance Matrix
                </h2>
              </div>
              {userRole !== "staff" && (
                <Link
                  href="/team"
                  className="font-mono text-[11px] text-accent hover:underline"
                >
                  Manage Team →
                </Link>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                    <th className="px-3 py-2">Staff</th>
                    <th className="px-3 py-2 text-right">Target</th>
                    <th className="px-3 py-2 text-right">Assigned</th>
                    <th className="px-3 py-2 text-right">Done</th>
                    <th className="px-3 py-2 text-right">Open</th>
                    <th className="px-3 py-2 text-right">Overdue</th>
                    <th className="px-3 py-2 text-right">Hold</th>
                    <th className="px-3 py-2 text-right">Rate</th>
                    <th className="px-3 py-2 text-right">Avg Hrs</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.staff_performance.map((row) => (
                    <tr key={row.staff_id} className="hover:bg-panel/60">
                      <td className="ledger-cell font-medium">
                        <div className="flex items-center gap-2">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              row.is_available ? "bg-emerald" : "bg-subtle"
                            }`}
                            title={row.is_available ? "Available" : "Unavailable"}
                          />
                          <span>{row.full_name}</span>
                          <span className="font-mono text-[10px] text-subtle">
                            {row.staff_code}
                          </span>
                        </div>
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums">
                        {row.daily_target}
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums">
                        {row.assigned_total}
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums text-emerald font-semibold">
                        {row.completed_count}
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums">
                        {row.remaining_count}
                      </td>
                      <td
                        className={`ledger-cell text-right font-mono tabular-nums ${
                          row.overdue_count > 0 ? "text-crimson font-semibold" : "text-muted"
                        }`}
                      >
                        {row.overdue_count}
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums text-amber">
                        {row.on_hold_count}
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums font-semibold">
                        {row.completion_pct}%
                      </td>
                      <td className="ledger-cell text-right font-mono tabular-nums text-muted">
                        {row.avg_processing_hours}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Priority Orders Queue */}
          <section className="border border-rule bg-surface">
            <div className="flex items-center justify-between border-b border-rule px-4 py-3">
              <div>
                <div className="editorial-label">Immediate Attention</div>
                <h2 className="text-[14px] font-semibold text-ink">
                  Priority &amp; Oldest Open Orders
                </h2>
              </div>
              <Link
                href="/orders"
                className="font-mono text-[11px] text-accent hover:underline"
              >
                Open Full Queue →
              </Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                    <th className="px-2.5 py-2">Order</th>
                    <th className="px-2.5 py-2">Customer</th>
                    <th className="px-2.5 py-2">Priority</th>
                    <th className="px-2.5 py-2">Internal</th>
                    <th className="px-2.5 py-2">Shopify</th>
                    <th className="px-2.5 py-2">Assignee</th>
                    <th className="px-2.5 py-2 text-right">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.priority_orders.map((o) => (
                    <tr key={o.id} className="hover:bg-panel/60">
                      <td className="border-b border-rule px-2.5 py-2 text-[12px] font-mono font-semibold whitespace-nowrap">
                        <Link
                          href={`/orders?search=${encodeURIComponent(o.shopify_order_number)}`}
                          className="text-accent hover:underline"
                        >
                          {o.shopify_order_number}
                        </Link>
                      </td>
                      <td className="border-b border-rule px-2.5 py-2 text-[12px] max-w-[130px] truncate">{o.customer_name}</td>
                      <td className="border-b border-rule px-2.5 py-2 whitespace-nowrap">
                        <PriorityTag priority={o.priority} />
                      </td>
                      <td className="border-b border-rule px-2.5 py-2 whitespace-nowrap">
                        <InternalStatusBadge status={o.internal_status} />
                      </td>
                      <td className="border-b border-rule px-2.5 py-2 whitespace-nowrap">
                        <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                      </td>
                      <td className="border-b border-rule px-2.5 py-2 text-[12px] text-muted truncate max-w-[115px]">
                        {o.assigned_staff_name || "Unassigned"}
                      </td>
                      <td className="border-b border-rule px-2.5 py-2 text-[12px] text-right font-mono tabular-nums text-muted whitespace-nowrap">
                        {formatPendingDuration(o.shopify_created_at)}
                      </td>
                    </tr>
                  ))}
                  {metrics.priority_orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-[13px] text-muted">
                        No open priority orders remaining.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Right 4 Columns */}
        <div className="space-y-5 xl:col-span-4 min-w-0">
          {/* Order Aging Analysis */}
          <section className="border border-rule bg-surface p-4">
            <div className="mb-3 border-b border-rule pb-2">
              <div className="editorial-label">SLA Distribution</div>
              <h2 className="text-[14px] font-semibold text-ink">Order Aging Analysis</h2>
            </div>
            <div className="h-44 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.aging_buckets} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid stroke="var(--border-rule)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} hide />
                  <YAxis
                    type="category"
                    dataKey="bucket"
                    width={56}
                    tick={{ fill: "var(--text-muted)", fontSize: 11, fontFamily: "var(--font-mono)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-surface)",
                      border: "1px solid var(--border-strong)",
                      borderRadius: "0px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Open Orders" fill="var(--accent-primary)" barSize={14} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Pending Reasons Breakdown */}
          <section className="border border-rule bg-surface p-4">
            <div className="mb-2.5 flex items-center justify-between border-b border-rule pb-2">
              <div>
                <div className="editorial-label">Hold Diagnostics</div>
                <h2 className="text-[14px] font-semibold text-ink">Pending Reason Breakdown</h2>
              </div>
              <Link href="/orders/on-hold" className="font-mono text-[11px] text-accent hover:underline">
                View Holds
              </Link>
            </div>
            {metrics.pending_reason_breakdown.length > 0 ? (
              <div className="space-y-2">
                {metrics.pending_reason_breakdown.map((r) => (
                  <div key={r.code} className="flex items-center justify-between text-[12px]">
                    <span className="text-ink">{r.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-amber">
                      {r.count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-3 text-[12px] text-muted">No active on-hold orders.</p>
            )}
          </section>

          {/* Integration Health */}
          <section className="border border-rule bg-surface p-4">
            <div className="mb-3 border-b border-rule pb-2">
              <div className="editorial-label">System Telemetry</div>
              <h2 className="text-[14px] font-semibold text-ink">Integration Health</h2>
            </div>
            <div className="space-y-2.5 text-[12px]">
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Shopify Admin GraphQL</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                  {metrics.integration_health.shopify_connected ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald" />
                      <span className="text-emerald">Connected</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5 text-amber" />
                      <span className="text-amber">{metrics.integration_health.shopify_status}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">Last Shopify Sync</span>
                <span className="font-mono text-[11px] text-ink">
                  {formatIstDateTime(metrics.integration_health.shopify_last_sync)}
                </span>
              </div>
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <span className="text-muted">WhatsApp Cloud API</span>
                <span className="font-mono text-[11px] text-ink">
                  {metrics.integration_health.whatsapp_dry_run ? "Dry-Run Mode" : "Live Dispatch"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted">Notification Queue</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {metrics.integration_health.queue_pending} queued ·{" "}
                  <span
                    className={
                      metrics.integration_health.queue_failed > 0
                        ? "text-crimson font-semibold"
                        : "text-muted"
                    }
                  >
                    {metrics.integration_health.queue_failed} failed
                  </span>
                </span>
              </div>
            </div>
          </section>

          {/* Recent Operational Activity */}
          <section className="border border-rule bg-surface p-4">
            <div className="mb-3 flex items-center justify-between border-b border-rule pb-2">
              <div>
                <div className="editorial-label">Audit Stream</div>
                <h2 className="text-[14px] font-semibold text-ink">Recent Activity</h2>
              </div>
              {userRole !== "staff" && (
                <Link href="/activity" className="font-mono text-[11px] text-accent hover:underline">
                  All Logs →
                </Link>
              )}
            </div>
            <div className="space-y-2.5">
              {metrics.recent_activity.slice(0, 6).map((log) => (
                <div key={log.id} className="border-b border-rule pb-2 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-ink truncate">
                      {log.action.replace(/_/g, " ")}
                    </span>
                    <span className="font-mono text-[10px] text-subtle shrink-0">
                      {formatPendingDuration(log.created_at)} ago
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted truncate">
                    {log.actor_name || "System"} · {log.entity_type}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
