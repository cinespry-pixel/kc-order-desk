"use client";

import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { BarChart3, Download, FileSpreadsheet, Send, Sliders, Users } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  StudioTabs,
  SurfaceCard,
} from "@/components/ui/primitives";
import { shiftIstDateDays } from "@/lib/timezone";
import type { DashboardMetrics, UserRole } from "@/lib/types";

export function ReportsView({
  initialMetrics,
  initialPreview,
  userRole,
}: {
  initialMetrics: DashboardMetrics;
  initialPreview: string;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [metrics, setMetrics] = useState(initialMetrics);
  const [preview, setPreview] = useState(initialPreview);
  const [viewTab, setViewTab] = useState<"orders" | "team" | "builder">("orders");
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "custom">("daily");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [builderFormat, setBuilderFormat] = useState<"csv" | "xlsx">("xlsx");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("view");
    if (v === "team" || v === "builder" || v === "orders") setViewTab(v);
  }, []);

  async function loadPeriod(
    next: "daily" | "weekly" | "monthly" | "custom",
    from = dateFrom,
    to = dateTo
  ) {
    setPeriod(next);
    const today = initialMetrics.business_date_ist;
    let f = from;
    let t = to;
    if (next === "daily") {
      f = today;
      t = today;
    } else if (next === "weekly") {
      f = shiftIstDateDays(today, -6);
      t = today;
    } else if (next === "monthly") {
      f = shiftIstDateDays(today, -29);
      t = today;
    }
    setDateFrom(f);
    setDateTo(t);

    const qs = new URLSearchParams();
    if (f) qs.set("dateFrom", f);
    if (t) qs.set("dateTo", t);
    const res = await fetch(`/api/reports?${qs.toString()}`);
    if (res.ok) {
      const data = (await res.json()) as {
        metrics: DashboardMetrics;
        closingPreview: string;
      };
      setMetrics(data.metrics);
      setPreview(data.closingPreview);
    }
  }

  async function sendWeeklyWhatsApp() {
    setSending(true);
    try {
      const res = await fetch("/api/integrations/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report_type: "weekly_management_report" }),
      });
      const data = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "Dispatch failed");
      pushToast(`Queued weekly management report for ${data.count} recipient(s)`, {
        variant: "success",
      });
    } catch (err) {
      pushToast("Dispatch error", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  }

  const exportQuery = new URLSearchParams();
  if (dateFrom) exportQuery.set("dateFrom", dateFrom);
  if (dateTo) exportQuery.set("dateTo", dateTo);

  return (
    <PageTransition>
      <PageHeader
        eyebrow="Executive & Operational Intelligence"
        title="Reports & Analytics"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-[10px] border border-rule bg-surface p-0.5 shadow-card">
              {(["daily", "weekly", "monthly", "custom"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => loadPeriod(p)}
                  className={`relative rounded-[8px] px-3 py-1.5 text-[12px] font-medium capitalize transition-colors ${
                    period === p ? "text-accent-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  {period === p && (
                    <motion.span
                      layoutId="kc-report-period"
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-[8px] bg-accent"
                    />
                  )}
                  <span className="relative z-10">{p}</span>
                </button>
              ))}
            </div>

            <a
              href={`/api/reports/export?format=csv&${exportQuery.toString()}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-rule-strong bg-surface px-3 text-[13px] font-medium text-ink shadow-sm transition-colors hover:bg-panel"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV Export</span>
            </a>
            <a
              href={`/api/reports/export?format=xlsx&${exportQuery.toString()}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-rule-strong bg-surface px-3 text-[13px] font-medium text-ink shadow-sm transition-colors hover:bg-panel"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald" />
              <span>Excel (.xlsx)</span>
            </a>

            {userRole === "team_lead" && (
              <Button variant="primary" disabled={sending} onClick={sendWeeklyWhatsApp}>
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? "Sending…" : "Send Weekly WhatsApp"}</span>
              </Button>
            )}
          </div>
        }
      />

      <StudioTabs<"orders" | "team" | "builder">
        layoutId="kc-reports-view-tab"
        activeTab={viewTab}
        onChange={setViewTab}
        tabs={[
          { id: "orders", label: "Sales & Order Reports", icon: BarChart3 },
          { id: "team", label: "Team Productivity", icon: Users },
          { id: "builder", label: "Custom Report Builder", icon: Sliders },
        ]}
      />

      {viewTab === "builder" && (
        <SurfaceCard padding="md" className="space-y-4">
          <div>
            <h2 className="text-[18px] font-semibold text-ink">Custom Report Builder</h2>
            <p className="text-[13.5px] text-muted">
              Select an IST business date window and export verified non-double-counted operational telemetry.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">From Date (IST)</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">To Date (IST)</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13.5px]"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12.5px] font-medium text-muted">Export Format</label>
              <select
                value={builderFormat}
                onChange={(e) => setBuilderFormat(e.target.value as "csv" | "xlsx")}
                className="h-10 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13.5px]"
              >
                <option value="xlsx">Excel Workbook (.xlsx)</option>
                <option value="csv">Comma Separated (.csv)</option>
              </select>
            </div>
            <div className="flex items-end">
              <a
                href={`/api/reports/export?format=${builderFormat}&${exportQuery.toString()}`}
                className="w-full"
              >
                <Button variant="primary" size="md" className="w-full">
                  <Download className="h-4 w-4" />
                  Download Custom Report
                </Button>
              </a>
            </div>
          </div>
        </SurfaceCard>
      )}

      {period === "custom" && (
        <SurfaceCard padding="sm" className="flex flex-wrap items-center gap-2.5">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
          />
          <span className="text-[12.5px] text-muted">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => loadPeriod("custom", dateFrom, dateTo)}
          >
            Apply Range
          </Button>
        </SurfaceCard>
      )}

      {/* Analytics Split */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard padding="none" className="lg:col-span-7">
          <SectionHeader
            title="Completed vs. Remaining Workload"
            subtitle="Staff-wise throughput comparison"
          />
          <div className="p-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={metrics.staff_performance}>
                  <CartesianGrid stroke="var(--border-rule)" vertical={false} />
                  <XAxis
                    dataKey="full_name"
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
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="completed_count"
                    name="Completed"
                    fill="var(--status-emerald)"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="remaining_count"
                    name="Remaining"
                    fill="var(--status-amber)"
                    radius={[4, 4, 0, 0]}
                    barSize={24}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </SurfaceCard>

        <SurfaceCard padding="none" className="lg:col-span-5">
          <SectionHeader
            title="WhatsApp Management Report Preview"
            subtitle="Live synthesis from database records"
          />
          <div className="p-5">
            <pre className="whitespace-pre-wrap rounded-[12px] border border-rule bg-canvas p-4 font-sans text-[12.5px] leading-relaxed text-ink">
              {preview}
            </pre>
          </div>
        </SurfaceCard>
      </div>

      {/* Staff Productivity Table */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title="Staff Productivity & SLA Summary"
          subtitle="Zero double-counting across internal completions and Shopify dispatches"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                <th className="px-4 py-2.5">Staff</th>
                <th className="px-4 py-2.5 text-right">Target</th>
                <th className="px-4 py-2.5 text-right">Desk Total</th>
                <th className="px-4 py-2.5 text-right">Completed</th>
                <th className="px-4 py-2.5 text-right">Remaining</th>
                <th className="px-4 py-2.5 text-right">Overdue</th>
                <th className="px-4 py-2.5 text-right">Completion %</th>
                <th className="px-4 py-2.5 text-right">Avg Processing</th>
              </tr>
            </thead>
            <tbody>
              {metrics.staff_performance.map((s) => (
                <tr key={s.staff_id} className="transition-colors hover:bg-panel/45">
                  <td className="ledger-cell font-medium text-ink">{s.full_name}</td>
                  <td className="ledger-cell text-right tabular-nums text-muted">
                    {s.daily_target}
                  </td>
                  <td className="ledger-cell text-right tabular-nums">{s.assigned_total}</td>
                  <td className="ledger-cell text-right font-semibold tabular-nums text-emerald">
                    {s.completed_count}
                  </td>
                  <td className="ledger-cell text-right tabular-nums">{s.remaining_count}</td>
                  <td className="ledger-cell text-right tabular-nums text-crimson">
                    {s.overdue_count}
                  </td>
                  <td className="ledger-cell text-right font-semibold tabular-nums">
                    {s.completion_pct}%
                  </td>
                  <td className="ledger-cell text-right tabular-nums text-muted">
                    {s.avg_processing_hours}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </PageTransition>
  );
}
