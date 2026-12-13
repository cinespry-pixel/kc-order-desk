"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  RefreshCw,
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
import { InstagramCounter } from "@/components/instagram-counter";
import { ShopifyLiveWatcher } from "@/components/shopify-live-watcher";
import { useToast } from "@/components/toast-provider";
import {
  AnimatedNumber,
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
  UserAvatar,
} from "@/components/ui/primitives";
import { formatIstDateTime, formatPendingDuration, shiftIstDateDays } from "@/lib/timezone";
import type { DashboardMetrics, InstagramAccountStats, UserRole } from "@/lib/types";

export function DashboardView({
  initialMetrics,
  initialInstagramStats,
  userRole,
}: {
  initialMetrics: DashboardMetrics;
  initialInstagramStats?: InstagramAccountStats;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [metrics, setMetrics] = useState<DashboardMetrics>(initialMetrics);
  const [preset, setPreset] = useState<"all" | "today" | "7d" | "30d" | "custom">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);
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

  async function handleSyncShopify() {
    setSyncing(true);
    try {
      const res = await fetch("/api/integrations/shopify/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sync_type: "incremental" }),
      });
      const data = (await res.json()) as { mode?: string; message?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Sync failed");
      pushToast(data.mode === "live" ? "Shopify incremental sync complete" : "Sync completed", {
        description: data.message,
        variant: data.mode === "live" ? "success" : "info",
      });
      await refreshDashboard();
    } catch (err) {
      pushToast("Shopify sync error", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSyncing(false);
    }
  }

  const formatMoney = (amount: number) => {
    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: metrics.currency || "INR",
        maximumFractionDigits: 0,
      }).format(Math.round(amount || 0));
    } catch {
      return `₹${Math.round(amount || 0).toLocaleString("en-IN")}`;
    }
  };

  const heroMetrics = [
    {
      label: "Total Orders",
      num: metrics.total_orders,
      href: "/orders",
      tone: "default",
      sub:
        metrics.cancelled_orders > 0
          ? `${metrics.active_orders} active · ${metrics.cancelled_orders} cancelled`
          : `${formatMoney(metrics.total_order_value)} gross value`,
    },
    {
      label: "Today's New",
      num: metrics.todays_new_orders,
      href: "/orders",
      tone: "accent",
      sub: `${formatMoney(metrics.todays_order_value)} today's value`,
    },
    {
      label: "Unfulfilled",
      num: metrics.unfulfilled_orders,
      href: "/orders/unfulfilled",
      tone: "amber",
      sub: `${formatMoney(metrics.unfulfilled_order_value)} open value`,
    },
    {
      label: "Fulfilled Today",
      num: metrics.fulfilled_today,
      href: "/orders",
      tone: "emerald",
      sub: `${metrics.completed_today_internal} internal completions`,
    },
  ];

  const valueMetrics = [
    {
      label: "Total Order Value",
      value: metrics.total_order_value,
      sub:
        metrics.cancelled_orders > 0
          ? `${metrics.active_orders} active (${metrics.cancelled_orders} cancelled excluded)`
          : `Across ${metrics.active_orders} active orders`,
      href: "/orders",
      tone: "default",
    },
    {
      label: "Average Order Value",
      value: metrics.average_order_value,
      sub: "Mean order value (AOV)",
      href: "/reports",
      tone: "accent",
    },
    {
      label: "Paid Order Value",
      value: metrics.paid_order_value,
      sub: "Settled & confirmed revenue",
      href: "/orders",
      tone: "emerald",
    },
    {
      label: "Payment Pending Value",
      value: metrics.pending_order_value,
      sub: `${formatMoney(metrics.unfulfilled_order_value)} awaiting fulfillment`,
      href: "/orders/payment-pending",
      tone: metrics.pending_order_value > 0 ? "amber" : "default",
    },
  ];

  const secondaryMetrics = [
    { label: "Prev. Pending", val: metrics.previous_pending_orders, href: "/orders/unfulfilled", tone: "amber" },
    { label: "Part. Fulfilled", val: metrics.partially_fulfilled_orders, href: "/orders/unfulfilled", tone: "default" },
    { label: "Payment Pending", val: metrics.payment_pending_orders, href: "/orders/payment-pending", tone: "amber" },
    { label: "Overdue Orders", val: metrics.overdue_orders, href: "/orders/overdue", tone: metrics.overdue_orders > 0 ? "crimson" : "default" },
    { label: "On Hold", val: metrics.on_hold_orders, href: "/orders/on-hold", tone: metrics.on_hold_orders > 0 ? "amber" : "default" },
    { label: "Remaining Load", val: metrics.remaining_daily_workload, href: "/orders/unfulfilled", tone: "default" },
  ];

  const toneClass = (t?: string) => {
    if (t === "accent") return "text-accent";
    if (t === "crimson") return "text-crimson";
    if (t === "emerald") return "text-emerald";
    if (t === "amber") return "text-amber";
    return "text-ink";
  };

  return (
    <PageTransition>
      <PageHeader
        eyebrow={`Operations Overview · Business Date ${metrics.business_date_ist} (IST)`}
        title="Fulfillment & Dispatch Overview"
        badge={
          <ShopifyLiveWatcher
            onOrdersChanged={() => {
              refreshDashboard();
            }}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-[10px] border border-rule bg-surface p-0.5 shadow-card">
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
                  className={`relative rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-colors ${
                    preset === id ? "text-accent-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {preset === id && (
                    <motion.span
                      layoutId="kc-dash-preset"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-[8px] bg-accent"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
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
                  className="h-9 rounded-[10px] border border-rule-strong bg-surface px-2.5 text-[12px]"
                />
                <span className="text-[12px] text-muted">to</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  aria-label="Date to"
                  className="h-9 rounded-[10px] border border-rule-strong bg-surface px-2.5 text-[12px]"
                />
                <Button size="sm" variant="secondary" onClick={() => refreshDashboard()}>
                  Apply
                </Button>
              </div>
            )}

            {userRole === "team_lead" && (
              <Button variant="primary" size="md" onClick={handleSyncShopify} disabled={syncing}>
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                <span>{syncing ? "Syncing…" : "Sync Shopify"}</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Primary KPI Grid */}
      <section aria-label="Operational KPIs" className="space-y-3">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {heroMetrics.map((cell) => (
            <div key={cell.label}>
              <Link
                href={cell.href}
                className="group flex h-full flex-col justify-between rounded-[14px] border border-rule bg-surface p-4 shadow-card transition-all duration-150 hover:border-rule-strong hover:shadow-elevated"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-muted">{cell.label}</span>
                  <ArrowUpRight className="h-4 w-4 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
                <div className={`mt-2.5 text-[26px] font-semibold tracking-[-0.02em] ${toneClass(cell.tone)}`}>
                  {loading ? "—" : <AnimatedNumber value={cell.num} />}
                </div>
                {cell.sub && (
                  <div className="mt-1 text-[11px] text-muted truncate">{cell.sub}</div>
                )}
              </Link>
            </div>
          ))}
        </div>

        {/* Order Value & Average Value Overview */}
        <SurfaceCard padding="none">
          <div className="grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-y-0 sm:divide-x lg:grid-cols-4 divide-rule">
            {valueMetrics.map((vm) => (
              <Link
                key={vm.label}
                href={vm.href}
                className="group flex flex-col justify-between px-4 py-3.5 transition-colors hover:bg-panel/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-muted">{vm.label}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-subtle opacity-0 transition-opacity group-hover:opacity-100" />
                </div>
                <div className={`mt-1.5 text-[21px] font-semibold tracking-[-0.015em] tabular-nums ${toneClass(vm.tone)}`}>
                  {loading ? "—" : formatMoney(vm.value)}
                </div>
                <div className="mt-1 truncate text-[11px] text-muted">{vm.sub}</div>
              </Link>
            ))}
          </div>
        </SurfaceCard>

        {/* Secondary Operational Strip + Daily Pace */}
        <SurfaceCard padding="none">
          <div className="grid grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-rule sm:grid-cols-3 lg:grid-cols-6">
            {secondaryMetrics.map((cell) => (
              <Link
                key={cell.label}
                href={cell.href}
                className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-panel/60"
              >
                <span className="text-[12px] text-muted">{cell.label}</span>
                <span className={`text-[14px] font-semibold tabular-nums ${toneClass(cell.tone)}`}>
                  {loading ? "—" : cell.val}
                </span>
              </Link>
            ))}
          </div>
          <div className="flex items-center gap-3 border-t border-rule bg-panel/50 px-4 py-2.5">
            <span className="text-[12px] font-medium text-muted">Daily completion pace</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-rule">
              <div
                className="h-full rounded-full bg-emerald transition-[width] duration-300"
                style={{ width: `${Math.min(100, metrics.daily_completion_pct)}%` }}
              />
            </div>
            <Link
              href="/reports"
              className="text-[12px] font-semibold tabular-nums text-emerald hover:underline"
            >
              {metrics.daily_completion_pct}%
            </Link>
          </div>
        </SurfaceCard>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8 min-w-0">
          {/* 7-Day Throughput Chart */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Incoming Volume vs. Internal Completion"
              subtitle="7-Day operational throughput"
              action={
                <Link href="/reports" className="text-[12px] font-medium text-accent hover:underline">
                  Full Analytics →
                </Link>
              }
            />
            <div className="p-5">
              <div className="h-60 w-full min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={metrics.fulfillment_trends}>
                    <CartesianGrid stroke="var(--border-rule)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                      axisLine={{ stroke: "var(--border-rule)" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "var(--text-muted)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      width={30}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--border-rule)",
                        borderRadius: "12px",
                        boxShadow: "var(--shadow-elevated)",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="new_orders"
                      name="New Orders"
                      fill="var(--status-steel)"
                      radius={[4, 4, 0, 0]}
                      barSize={18}
                      isAnimationActive={false}
                    />
                    <Bar
                      dataKey="completed"
                      name="Completed"
                      fill="var(--status-emerald)"
                      radius={[4, 4, 0, 0]}
                      barSize={18}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="pending"
                      name="Open Backlog"
                      stroke="var(--accent-primary)"
                      strokeWidth={2.2}
                      dot={{ r: 3.5, fill: "var(--accent-primary)" }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </SurfaceCard>

          {/* Staff Productivity Table */}
          <SurfaceCard padding="none" className="overflow-hidden">
            <SectionHeader
              title="Order Processing Team Performance"
              subtitle="Daily targets and shared velocity across Sasi, Nithiya & Kumutha"
              action={
                userRole !== "staff" && (
                  <Link href="/team" className="text-[12px] font-medium text-accent hover:underline">
                    Manage Team →
                  </Link>
                )
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                    <th className="px-4 py-2.5">Staff Member</th>
                    <th className="px-4 py-2.5 text-right">Target</th>
                    <th className="px-4 py-2.5 text-right">Active Desk</th>
                    <th className="px-4 py-2.5 text-right">Done</th>
                    <th className="px-4 py-2.5 text-right">Open</th>
                    <th className="px-4 py-2.5 text-right">Overdue</th>
                    <th className="px-4 py-2.5 text-right">Hold</th>
                    <th className="px-4 py-2.5 text-right">Rate</th>
                    <th className="px-4 py-2.5 text-right">Avg Hrs</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.staff_performance.map((row) => (
                    <tr key={row.staff_id} className="transition-colors hover:bg-panel/40">
                      <td className="ledger-cell font-medium">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar name={row.full_name} size="xs" online={row.is_available} />
                          <div>
                            <div className="text-[13px] font-medium text-ink">{row.full_name}</div>
                            <div className="text-[11px] text-muted">{row.staff_code}</div>
                          </div>
                        </div>
                      </td>
                      <td className="ledger-cell text-right tabular-nums text-muted">
                        {row.daily_target}
                      </td>
                      <td className="ledger-cell text-right tabular-nums">{row.assigned_total}</td>
                      <td className="ledger-cell text-right font-semibold tabular-nums text-emerald">
                        {row.completed_count}
                      </td>
                      <td className="ledger-cell text-right tabular-nums">{row.remaining_count}</td>
                      <td
                        className={`ledger-cell text-right tabular-nums ${
                          row.overdue_count > 0 ? "font-semibold text-crimson" : "text-muted"
                        }`}
                      >
                        {row.overdue_count}
                      </td>
                      <td className="ledger-cell text-right tabular-nums text-amber">
                        {row.on_hold_count}
                      </td>
                      <td className="ledger-cell text-right font-semibold tabular-nums">
                        {row.completion_pct}%
                      </td>
                      <td className="ledger-cell text-right tabular-nums text-muted">
                        {row.avg_processing_hours}h
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SurfaceCard>

          {/* Priority & Latest Open Orders */}
          <SurfaceCard padding="none" className="overflow-hidden">
            <SectionHeader
              title="Priority & Latest Open Orders"
              subtitle="Newest orders requiring desk attention"
              action={
                <Link href="/orders" className="text-[12px] font-medium text-accent hover:underline">
                  Open All Orders →
                </Link>
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                    <th className="px-4 py-2.5">Order</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Priority</th>
                    <th className="px-4 py-2.5">Desk Stage</th>
                    <th className="px-4 py-2.5">Shopify</th>
                    <th className="px-4 py-2.5">Responsible Desk</th>
                    <th className="px-4 py-2.5 text-right">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.priority_orders.map((o) => (
                    <tr key={o.id} className="transition-colors hover:bg-panel/40">
                      <td className="ledger-cell font-semibold whitespace-nowrap">
                        <Link
                          href={`/orders?search=${encodeURIComponent(o.shopify_order_number)}`}
                          className="text-accent hover:underline"
                        >
                          {o.shopify_order_number}
                        </Link>
                      </td>
                      <td className="ledger-cell max-w-[140px] truncate font-medium">
                        {o.customer_name}
                      </td>
                      <td className="ledger-cell whitespace-nowrap">
                        <PriorityTag priority={o.priority} />
                      </td>
                      <td className="ledger-cell whitespace-nowrap">
                        <InternalStatusBadge status={o.internal_status} />
                      </td>
                      <td className="ledger-cell whitespace-nowrap">
                        <FulfillmentStatusBadge status={o.shopify_fulfillment_status} />
                      </td>
                      <td className="ledger-cell text-[12px] text-muted truncate max-w-[140px]">
                        Sasi · Nithiya · Kumutha
                      </td>
                      <td className="ledger-cell text-right tabular-nums text-muted whitespace-nowrap">
                        {formatPendingDuration(o.shopify_created_at)}
                      </td>
                    </tr>
                  ))}
                  {metrics.priority_orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-[13px] text-muted">
                        No open priority orders remaining.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        </div>

        {/* Right Telemetry Column */}
        <div className="space-y-5 xl:col-span-4 min-w-0">
          {/* Order Aging */}
          <SurfaceCard padding="none">
            <SectionHeader title="Order Aging Analysis" subtitle="Open SLA buckets" />
            <div className="p-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metrics.aging_buckets} layout="vertical">
                    <CartesianGrid stroke="var(--border-rule)" horizontal={false} />
                    <XAxis
                      type="number"
                      allowDecimals={false}
                      tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="bucket"
                      width={52}
                      tick={{ fill: "var(--text-ink)", fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-surface)",
                        border: "1px solid var(--border-rule)",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Open Orders"
                      fill="var(--accent-primary)"
                      radius={[0, 4, 4, 0]}
                      barSize={14}
                      isAnimationActive={false}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </SurfaceCard>

          {/* Pending Reasons Breakdown */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Pending Reason Breakdown"
              subtitle="Hold diagnostics"
              action={
                <Link href="/orders/on-hold" className="text-[12px] font-medium text-accent hover:underline">
                  View Holds
                </Link>
              }
            />
            <div className="p-4">
              {metrics.pending_reason_breakdown.length > 0 ? (
                <div className="space-y-2.5">
                  {metrics.pending_reason_breakdown.map((r) => (
                    <div key={r.code} className="flex items-center justify-between text-[13px]">
                      <span className="text-ink">{r.label}</span>
                      <span className="rounded-[6px] bg-amber-soft px-2 py-0.5 text-[12px] font-semibold tabular-nums text-amber">
                        {r.count}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-2 text-[13px] text-muted">No active on-hold orders.</p>
              )}
            </div>
          </SurfaceCard>

          {/* Instagram Live Counter */}
          {initialInstagramStats && (
            <InstagramCounter
              initialStats={initialInstagramStats}
              canEdit={["team_lead", "ecommerce_manager", "creative_staff"].includes(userRole)}
              variant="compact"
            />
          )}

          {/* Integration Health */}
          <SurfaceCard padding="none">
            <SectionHeader title="Integration Health" subtitle="Live connection status" />
            <div className="divide-y divide-rule px-4 text-[13px]">
              <div className="flex items-center justify-between py-3">
                <span className="text-muted">Shopify Admin GraphQL</span>
                <span className="inline-flex items-center gap-1.5 font-medium">
                  {metrics.integration_health.shopify_connected ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald" />
                      <span className="text-emerald">Connected</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-4 w-4 text-amber" />
                      <span className="text-amber">{metrics.integration_health.shopify_status}</span>
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-muted">Last Shopify Sync</span>
                <span className="font-medium tabular-nums text-ink">
                  {formatIstDateTime(metrics.integration_health.shopify_last_sync)}
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-muted">WhatsApp Cloud API</span>
                <span className="font-medium text-ink">
                  {metrics.integration_health.whatsapp_dry_run ? "Dry-Run Mode" : "Live Dispatch"}
                </span>
              </div>
              <div className="flex items-center justify-between py-3">
                <span className="text-muted">Notification Queue</span>
                <span className="tabular-nums text-ink">
                  {metrics.integration_health.queue_pending} queued ·{" "}
                  <span
                    className={
                      metrics.integration_health.queue_failed > 0
                        ? "font-semibold text-crimson"
                        : "text-muted"
                    }
                  >
                    {metrics.integration_health.queue_failed} failed
                  </span>
                </span>
              </div>
            </div>
          </SurfaceCard>

          {/* Recent Operational Activity */}
          <SurfaceCard padding="none">
            <SectionHeader
              title="Recent Activity"
              subtitle="Operational audit stream"
              action={
                userRole !== "staff" && (
                  <Link href="/activity" className="text-[12px] font-medium text-accent hover:underline">
                    All Logs →
                  </Link>
                )
              }
            />
            <div className="divide-y divide-rule px-4">
              {metrics.recent_activity.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-medium capitalize text-ink">
                      {log.action.replace(/_/g, " ")}
                    </span>
                    <span className="shrink-0 text-[11px] tabular-nums text-subtle">
                      {formatPendingDuration(log.created_at)} ago
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[12px] text-muted">
                    {log.actor_name || "System"} · {log.entity_type}
                  </div>
                </div>
              ))}
            </div>
          </SurfaceCard>
        </div>
      </div>
    </PageTransition>
  );
}
