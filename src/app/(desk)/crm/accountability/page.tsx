"use client";

import React, { useEffect, useState } from "react";
import { Download, Printer } from "lucide-react";

interface Row {
  staff_name: string;
  conversations_handled: number;
  unique_enquiries_resolved: number;
  avg_first_response_sec: number | null;
  follow_ups_completed: number;
  total_actions: number;
}

export default function CrmAccountabilityPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [aiActions, setAiActions] = useState(0);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  useEffect(() => {
    const qs = new URLSearchParams();
    if (dateFrom) qs.set("dateFrom", dateFrom);
    if (dateTo) qs.set("dateTo", dateTo);
    fetch(`/api/crm/accountability?${qs.toString()}`)
      .then((r) => r.json())
      .then((d) => {
        setRows(d.rows || []);
        setAiActions(d.ai_actions_count || 0);
      })
      .catch(() => {});
  }, [dateFrom, dateTo]);

  const csvUrl = `/api/crm/accountability?${new URLSearchParams({
    ...(dateFrom ? { dateFrom } : {}),
    ...(dateTo ? { dateTo } : {}),
    format: "csv",
  }).toString()}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-xl font-bold text-ink">CRM Team Accountability</h2>
          <p className="text-xs text-subtle">
            Individual support &amp; response-time tracking for Iswarya, Nithiya, Sasi &amp; Kumutha (AI actions separated: <strong>{aiActions}</strong>)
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-1.5 text-xs font-semibold text-white"
          >
            <Printer className="h-3.5 w-3.5" /> Print
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-rule bg-surface">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-rule bg-panel/60 text-subtle">
              <th className="px-4 py-2.5">Staff Member</th>
              <th className="px-4 py-2.5 text-right">Conversations Handled</th>
              <th className="px-4 py-2.5 text-right">Unique Resolved</th>
              <th className="px-4 py-2.5 text-right">Avg First Response</th>
              <th className="px-4 py-2.5 text-right">Follow-ups</th>
              <th className="px-4 py-2.5 text-right">Total Human Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {rows.map((r) => (
              <tr key={r.staff_name}>
                <td className="px-4 py-3 font-semibold text-ink">{r.staff_name}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.conversations_handled}</td>
                <td className="px-4 py-3 text-right tabular-nums">{r.unique_enquiries_resolved}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {r.avg_first_response_sec != null ? `${r.avg_first_response_sec}s` : "—"}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">{r.follow_ups_completed}</td>
                <td className="px-4 py-3 text-right font-bold tabular-nums text-ink">
                  {r.total_actions}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
