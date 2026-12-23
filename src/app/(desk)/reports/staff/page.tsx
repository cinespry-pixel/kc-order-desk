"use client";

import React, { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";

interface StaffPerfRow {
  staff_id: string;
  staff_name: string;
  title: string;
  orders_verified: number;
  orders_packed: number;
  shipments_booked: number;
  orders_dispatched: number;
  issues_resolved: number;
  failed_operations: number;
  total_unique_orders: number;
  total_actions: number;
}

export default function StaffPerformancePage() {
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [rows, setRows] = useState<StaffPerfRow[]>([]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (dateFrom) qs.set("dateFrom", dateFrom);
    if (dateTo) qs.set("dateTo", dateTo);
    fetch(`/api/ops/reports/staff?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => setRows(d.rows || []))
      .catch(() => setRows([]));
  }, [dateFrom, dateTo]);

  const maxOrders = Math.max(1, ...rows.map((r) => r.total_unique_orders));
  const csvUrl = `/api/ops/reports/staff?${new URLSearchParams({
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
    format: "csv",
  }).toString()}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-ink">Staff Performance</h2>
          <p className="text-xs text-subtle">
            Unique orders processed per stage — avoids double-counting multiple edits
          </p>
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

      {/* Comparison Bars */}
      <div className="rounded-xl border border-rule bg-surface p-5 space-y-3">
        <h3 className="text-sm font-semibold text-ink">Staff Comparison (Unique Orders)</h3>
        {rows.map((r) => (
          <div key={r.staff_id} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="font-semibold text-ink">{r.staff_name}</span>
              <span className="text-subtle">{r.total_unique_orders} orders</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-panel">
              <div
                className="h-full rounded-full bg-[#F80088]"
                style={{ width: `${Math.round((r.total_unique_orders / maxOrders) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Breakdown Table */}
      <div className="overflow-hidden rounded-xl border border-rule bg-surface">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-rule bg-panel/60 text-subtle">
                <th className="px-4 py-2.5">Staff Member</th>
                <th className="px-4 py-2.5 text-right">Verified</th>
                <th className="px-4 py-2.5 text-right">Packed</th>
                <th className="px-4 py-2.5 text-right">Booked</th>
                <th className="px-4 py-2.5 text-right">Dispatched</th>
                <th className="px-4 py-2.5 text-right">Issues Fixed</th>
                <th className="px-4 py-2.5 text-right">Failed</th>
                <th className="px-4 py-2.5 text-right">Unique Orders</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-rule">
              {rows.map((r) => (
                <tr key={r.staff_id}>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-ink">{r.staff_name}</div>
                    <div className="text-[11px] text-subtle">{r.title}</div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.orders_verified}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.orders_packed}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.shipments_booked}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.orders_dispatched}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{r.issues_resolved}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-rose-600">
                    {r.failed_operations}
                  </td>
                  <td className="px-4 py-3 text-right font-bold tabular-nums text-ink">
                    {r.total_unique_orders}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
