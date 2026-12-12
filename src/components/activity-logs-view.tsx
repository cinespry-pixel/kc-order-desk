"use client";

import React, { useState } from "react";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  AuditLog,
  EscalationHistoryItem,
  SyncLog,
  WebhookEvent,
} from "@/lib/types";

export function ActivityLogsView({
  auditLogs,
  syncLogs,
  webhookEvents,
  escalationHistory,
}: {
  auditLogs: AuditLog[];
  syncLogs: SyncLog[];
  webhookEvents: WebhookEvent[];
  escalationHistory: EscalationHistoryItem[];
}) {
  const [tab, setTab] = useState<"audit" | "sync" | "webhooks" | "escalations">("audit");

  return (
    <div className="space-y-5">
      <div className="border-b border-rule pb-3">
        <div className="editorial-label">Immutable Operational Trail</div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">Activity &amp; System Logs</h1>
      </div>

      <div className="flex flex-wrap border-b border-rule bg-surface">
        {(
          [
            ["audit", `Audit Trail (${auditLogs.length})`],
            ["sync", `Shopify Syncs (${syncLogs.length})`],
            ["webhooks", `Webhooks (${webhookEvents.length})`],
            ["escalations", `Escalations (${escalationHistory.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`border-b-2 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.06em] ${
              tab === id
                ? "border-accent bg-panel font-semibold text-ink"
                : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "audit" && (
        <div className="overflow-x-auto border border-rule bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Timestamp (IST)</th>
                <th className="px-3 py-2">Actor</th>
                <th className="px-3 py-2">Action</th>
                <th className="px-3 py-2">Entity</th>
                <th className="px-3 py-2">Metadata</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((a) => (
                <tr key={a.id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-mono text-[11px] text-muted whitespace-nowrap">
                    {formatIstDateTime(a.created_at)}
                  </td>
                  <td className="ledger-cell font-medium">{a.actor_name || "System"}</td>
                  <td className="ledger-cell font-mono text-[11px] text-accent">{a.action}</td>
                  <td className="ledger-cell font-mono text-[11px]">{a.entity_type}</td>
                  <td className="ledger-cell font-mono text-[11px] text-muted max-w-sm truncate">
                    {JSON.stringify(a.metadata)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "sync" && (
        <div className="overflow-x-auto border border-rule bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Started (IST)</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Fetched</th>
                <th className="px-3 py-2 text-right">Upserted</th>
                <th className="px-3 py-2">Notes</th>
              </tr>
            </thead>
            <tbody>
              {syncLogs.map((s) => (
                <tr key={s.id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-mono text-[11px] text-muted whitespace-nowrap">
                    {formatIstDateTime(s.started_at)}
                  </td>
                  <td className="ledger-cell font-mono text-[11px] uppercase">{s.sync_type}</td>
                  <td className="ledger-cell font-mono text-[11px]">{s.status}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums">{s.orders_fetched}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums">{s.orders_upserted}</td>
                  <td className="ledger-cell font-mono text-[11px] text-muted">
                    {s.error_details ? JSON.stringify(s.error_details) : "Clean"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "webhooks" && (
        <div className="overflow-x-auto border border-rule bg-surface">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Received (IST)</th>
                <th className="px-3 py-2">Provider</th>
                <th className="px-3 py-2">Topic</th>
                <th className="px-3 py-2">HMAC Valid</th>
                <th className="px-3 py-2">Processed</th>
              </tr>
            </thead>
            <tbody>
              {webhookEvents.map((w) => (
                <tr key={w.id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-mono text-[11px] text-muted whitespace-nowrap">
                    {formatIstDateTime(w.received_at)}
                  </td>
                  <td className="ledger-cell font-mono text-[11px] uppercase">{w.provider}</td>
                  <td className="ledger-cell font-mono text-[11px]">{w.topic}</td>
                  <td className="ledger-cell font-mono text-[11px]">
                    {w.signature_valid ? "Verified" : "Failed"}
                  </td>
                  <td className="ledger-cell font-mono text-[11px]">
                    {w.processed ? "Yes" : "Pending"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "escalations" && (
        <div className="divide-y divide-rule border border-rule bg-surface">
          {escalationHistory.map((e) => (
            <div key={e.id} className="flex items-center justify-between p-3 text-[12px]">
              <div>
                <div className="font-medium">{e.summary}</div>
                <div className="font-mono text-[11px] text-muted">
                  Roles: {e.notified_roles.join(", ")}
                </div>
              </div>
              <span className="font-mono text-[11px] text-subtle">
                {formatIstDateTime(e.triggered_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
