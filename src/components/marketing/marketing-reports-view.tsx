"use client";

import React from "react";
import { Download } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MarketingOverviewMetrics } from "@/lib/marketing/types";
import type { UserRole } from "@/lib/types";
import {
  AnimatedNumber,
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { formatInr } from "./marketing-ui";

export function MarketingReportsView({
  overview,
  userRole,
}: {
  overview: MarketingOverviewMetrics;
  userRole: UserRole;
}) {
  const chartData = overview.channel_breakdown.map((c) => ({
    Channel: c.channel.toUpperCase(),
    RevenueINR: c.revenue_inr,
    SpendINR: c.cost_inr,
    Sent: c.sent,
  }));

  function downloadAttributionCsv() {
    const headers = ["Channel", "Sent", "Delivered", "AttributedRevenueINR", "CostINR"];
    const rows = overview.channel_breakdown.map((c) => [
      c.channel,
      c.sent,
      c.delivered,
      c.revenue_inr,
      c.cost_inr,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "kc-marketing-attribution-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow={`Marketing Tools · ${overview.controls.attribution_window_days}-Day Attribution Window`}
        title="Marketing Reports & ROI Analytics"
        description="Channel performance, Shopify attributed revenue (de-duplicated across channels), provider spend, and cost per conversion."
        actions={
          <Button variant="secondary" size="md" onClick={downloadAttributionCsv}>
            <Download className="h-3.5 w-3.5" />
            Export Attribution CSV
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <SurfaceCard padding="md">
          <p className="text-[12px] text-muted">Attributed Revenue</p>
          <p className="mt-1 text-[22px] font-semibold text-ink tabular-nums">
            <AnimatedNumber value={overview.campaign_attributed_revenue_inr} prefix="₹" />
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <p className="text-[12px] text-muted">Abandoned Recovery</p>
          <p className="mt-1 text-[22px] font-semibold text-ink tabular-nums">
            <AnimatedNumber value={overview.abandoned_recovery_revenue_inr} prefix="₹" />
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <p className="text-[12px] text-muted">Verified Channel Spend</p>
          <p className="mt-1 text-[22px] font-semibold text-ink tabular-nums">
            <AnimatedNumber value={overview.marketing_expenses_inr} prefix="₹" />
          </p>
        </SurfaceCard>
        <SurfaceCard padding="md">
          <p className="text-[12px] text-muted">Est. Cost / Conversion</p>
          <p className="mt-1 text-[22px] font-semibold text-ink tabular-nums">
            <AnimatedNumber value={overview.estimated_cost_per_conversion_inr} prefix="₹" />
          </p>
        </SurfaceCard>
      </div>

      <SurfaceCard padding="none">
        <SectionHeader
          title="Revenue vs Spend by Channel"
          subtitle="Generated strictly from verified database events & Shopify conversions"
        />
        <div className="h-[280px] w-full p-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--rule)" vertical={false} />
              <XAxis
                dataKey="Channel"
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: "var(--muted)", fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--rule)",
                  borderRadius: "10px",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="RevenueINR" name="Attributed Revenue (₹)" fill="#10b981" radius={[6, 6, 0, 0]} />
              <Bar dataKey="SpendINR" name="Channel Spend (₹)" fill="#e11d74" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </SurfaceCard>

      <SurfaceCard padding="none">
        <SectionHeader title="Channel Attribution Breakdown" />
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-2.5">Channel</th>
                <th className="px-4 py-2.5">Sent</th>
                <th className="px-4 py-2.5">Delivered</th>
                <th className="px-4 py-2.5">Spend (INR)</th>
                <th className="px-4 py-2.5">Attributed Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {overview.channel_breakdown.map((row) => (
                <tr key={row.channel} className="hover:bg-panel/40">
                  <td className="px-4 py-2.5 font-semibold uppercase text-ink">
                    {row.channel}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums text-muted">{row.sent}</td>
                  <td className="px-4 py-2.5 tabular-nums text-muted">{row.delivered}</td>
                  <td className="px-4 py-2.5 tabular-nums text-muted">
                    {formatInr(row.cost_inr)}
                  </td>
                  <td className="px-4 py-2.5 font-medium tabular-nums text-emerald">
                    {formatInr(row.revenue_inr)}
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
