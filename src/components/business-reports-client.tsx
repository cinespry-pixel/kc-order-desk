"use client";

import React, { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";

interface BusinessSummary {
  total_orders: number;
  total_order_value: number;
  payment_pending_count: number;
  payment_pending_amount: number;
  dispatched_shipments: number;
  total_shipping_cost: number;
  avg_shipping_cost: number;
  delivered_count: number;
  returned_count: number;
  failed_shipments_count: number;
  pending_aging: {
    under_24h: number;
    h24_to_48h: number;
    h48_to_72h: number;
    over_72h: number;
  };
}

export function BusinessReportsClient({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [summary, setSummary] = useState<BusinessSummary | null>(null);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (dateFrom) qs.set("dateFrom", dateFrom);
    if (dateTo) qs.set("dateTo", dateTo);
    fetch(`/api/ops/reports/business?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => setSummary(d.summary || null))
      .catch(() => setSummary(null));
  }, [dateFrom, dateTo]);

  const csvUrl = `/api/ops/reports/business?${new URLSearchParams({
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
    format: "csv",
  }).toString()}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-ink">{title}</h2>
          <p className="text-xs text-subtle">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-xs text-ink"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="rounded-lg border border-rule bg-surface px-2.5 py-1.5 text-xs text-ink"
          />
          <a
            href={csvUrl}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </a>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d80076]"
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: "Total Orders", val: summary?.total_orders ?? 0 },
          {
            label: "Order Value",
            val: `₹${Number(summary?.total_order_value ?? 0).toLocaleString("en-IN")}`,
          },
          { label: "India Post Shipments", val: summary?.dispatched_shipments ?? 0 },
          {
            label: "Shipping Expenses",
            val: `₹${Number(summary?.total_shipping_cost ?? 0).toLocaleString("en-IN")}`,
          },
          {
            label: "Avg Shipping Cost",
            val: `₹${Number(summary?.avg_shipping_cost ?? 0).toFixed(2)}`,
          },
          { label: "Payment Pending", val: summary?.payment_pending_count ?? 0 },
          { label: "Returned (RTO)", val: summary?.returned_count ?? 0 },
          { label: "Failed Deliveries", val: summary?.failed_shipments_count ?? 0 },
        ].map((c) => (
          <div key={c.label} className="rounded-xl border border-rule bg-surface p-4">
            <div className="text-xs text-subtle">{c.label}</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums text-ink">{c.val}</div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-rule bg-surface p-5">
        <h3 className="text-sm font-semibold text-ink mb-3">Pending Order Aging</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "< 24 Hours", val: summary?.pending_aging.under_24h ?? 0, tone: "text-emerald-700" },
            { label: "24 – 48 Hours", val: summary?.pending_aging.h24_to_48h ?? 0, tone: "text-amber-700" },
            { label: "48 – 72 Hours", val: summary?.pending_aging.h48_to_72h ?? 0, tone: "text-orange-700" },
            { label: "> 72 Hours", val: summary?.pending_aging.over_72h ?? 0, tone: "text-rose-700" },
          ].map((a) => (
            <div key={a.label} className="rounded-lg border border-rule bg-panel/60 p-4 text-center">
              <div className={`text-2xl font-bold tabular-nums ${a.tone}`}>{a.val}</div>
              <div className="text-xs text-subtle mt-1">{a.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
