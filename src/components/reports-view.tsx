"use client";

import React, { useState } from "react";
import { Download, FileSpreadsheet, Send } from "lucide-react";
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
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly" | "custom">("daily");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sending, setSending] = useState(false);

  async function loadPeriod(next: "daily" | "weekly" | "monthly" | "custom", from = dateFrom, to = dateTo) {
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
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-rule pb-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="editorial-label">Executive &amp; Operational Intelligence</div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">
            Reports &amp; Analytics
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-rule bg-surface">
            {(["daily", "weekly", "monthly", "custom"] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => loadPeriod(p)}
                className={`px-2.5 py-1.5 font-mono text-[11px] uppercase ${
                  period === p ? "bg-ink text-surface" : "text-muted hover:bg-panel"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <a
            href={`/api/reports/export?format=csv&${exportQuery.toString()}`}
            className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-3 text-[12px] font-medium hover:bg-panel"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV Export</span>
          </a>
          <a
            href={`/api/reports/export?format=xlsx&${exportQuery.toString()}`}
            className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-3 text-[12px] font-medium hover:bg-panel"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald" />
            <span>Excel (.xlsx)</span>
          </a>

          {userRole === "team_lead" && (
            <button
              type="button"
              disabled={sending}
              onClick={sendWeeklyWhatsApp}
              className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? "Sending…" : "Send Weekly WhatsApp"}</span>
            </button>
          )}
        </div>
      </div>

      {period === "custom" && (
        <div className="flex flex-wrap items-center gap-2 border border-rule bg-surface p-3">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-8 border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
          />
          <span className="text-[12px] text-muted">to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-8 border border-rule-strong bg-canvas px-2 font-mono text-[12px]"
          />
          <button
            type="button"
            onClick={() => loadPeriod("custom", dateFrom, dateTo)}
            className="h-8 bg-ink px-3 font-mono text-[11px] uppercase text-surface"
          >
            Apply Range
          </button>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="border border-rule bg-surface p-4 lg:col-span-7">
          <div className="mb-3 border-b border-rule pb-2">
            <div className="editorial-label">Staff-Wise Comparison</div>
            <h2 className="text-[14px] font-semibold">
              Completed vs. Remaining Workload
            </h2>
          </div>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.staff_performance}>
                <CartesianGrid stroke="var(--border-rule)" vertical={false} />
                <XAxis
                  dataKey="full_name"
                  tick={{ fill: "var(--text-muted)", fontSize: 11 }}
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
                <Bar dataKey="completed_count" name="Completed" fill="var(--status-emerald)" barSize={22} isAnimationActive={false} />
                <Bar dataKey="remaining_count" name="Remaining" fill="var(--status-amber)" barSize={22} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Dynamic Report Preview */}
        <section className="border border-rule bg-surface p-4 lg:col-span-5">
          <div className="mb-3 border-b border-rule pb-2">
            <div className="editorial-label">Live Database Synthesis</div>
            <h2 className="text-[14px] font-semibold">
              WhatsApp Management Report Preview
            </h2>
          </div>
          <pre className="whitespace-pre-wrap border border-rule bg-canvas p-3 font-mono text-[11px] leading-relaxed text-ink">
            {preview}
          </pre>
        </section>
      </div>

      {/* Staff Productivity Table */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Metric Integrity: Zero Double-Counting</div>
          <h2 className="text-[14px] font-semibold">
            Staff Productivity &amp; SLA Summary
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                <th className="px-3 py-2">Staff</th>
                <th className="px-3 py-2 text-right">Target</th>
                <th className="px-3 py-2 text-right">Assigned</th>
                <th className="px-3 py-2 text-right">Completed</th>
                <th className="px-3 py-2 text-right">Remaining</th>
                <th className="px-3 py-2 text-right">Overdue</th>
                <th className="px-3 py-2 text-right">Completion %</th>
                <th className="px-3 py-2 text-right">Avg Processing</th>
              </tr>
            </thead>
            <tbody>
              {metrics.staff_performance.map((s) => (
                <tr key={s.staff_id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-medium">{s.full_name}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums">{s.daily_target}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums">{s.assigned_total}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums text-emerald font-semibold">
                    {s.completed_count}
                  </td>
                  <td className="ledger-cell text-right font-mono tabular-nums">{s.remaining_count}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums text-crimson">
                    {s.overdue_count}
                  </td>
                  <td className="ledger-cell text-right font-mono tabular-nums font-semibold">
                    {s.completion_pct}%
                  </td>
                  <td className="ledger-cell text-right font-mono tabular-nums text-muted">
                    {s.avg_processing_hours}h
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
