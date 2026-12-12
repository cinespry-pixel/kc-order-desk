"use client";

import React, { useState } from "react";
import { motion } from "motion/react";
import { PageHeader, PageTransition, SurfaceCard } from "@/components/ui/primitives";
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
    <PageTransition>
      <PageHeader
        eyebrow="Immutable Operational Trail"
        title="Activity & System Logs"
        description="Review user actions, Shopify synchronizations, verified webhooks, and SLA escalations."
      />

      <SurfaceCard padding="none" className="overflow-hidden">
        <div className="flex flex-wrap border-b border-rule px-3">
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
              className={`relative px-4 py-3 text-[13px] font-medium transition-colors ${
                tab === id ? "text-accent font-semibold" : "text-muted hover:text-ink"
              }`}
            >
              {label}
              {tab === id && (
                <motion.span
                  layoutId="kc-activity-tab"
                  transition={{ type: "spring", stiffness: 450, damping: 34 }}
                  className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-accent"
                />
              )}
            </button>
          ))}
        </div>

        {tab === "audit" && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                  <th className="px-4 py-2.5">Timestamp (IST)</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                  <th className="px-4 py-2.5">Metadata</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((a) => (
                  <tr key={a.id} className="transition-colors hover:bg-panel/45">
                    <td className="ledger-cell text-[12px] text-muted tabular-nums whitespace-nowrap">
                      {formatIstDateTime(a.created_at)}
                    </td>
                    <td className="ledger-cell font-medium text-ink">
                      {a.actor_name || "System"}
                    </td>
                    <td className="ledger-cell font-medium capitalize text-accent">
                      {a.action.replace(/_/g, " ")}
                    </td>
                    <td className="ledger-cell text-ink">{a.entity_type}</td>
                    <td className="ledger-cell max-w-sm truncate font-mono text-[11.5px] text-muted">
                      {JSON.stringify(a.metadata)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "sync" && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                  <th className="px-4 py-2.5">Started (IST)</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Fetched</th>
                  <th className="px-4 py-2.5 text-right">Upserted</th>
                  <th className="px-4 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody>
                {syncLogs.map((s) => (
                  <tr key={s.id} className="transition-colors hover:bg-panel/45">
                    <td className="ledger-cell text-[12px] text-muted tabular-nums whitespace-nowrap">
                      {formatIstDateTime(s.started_at)}
                    </td>
                    <td className="ledger-cell capitalize">{s.sync_type}</td>
                    <td className="ledger-cell capitalize">{s.status}</td>
                    <td className="ledger-cell text-right tabular-nums">{s.orders_fetched}</td>
                    <td className="ledger-cell text-right tabular-nums">{s.orders_upserted}</td>
                    <td className="ledger-cell text-[12px] text-muted">
                      {s.error_details ? JSON.stringify(s.error_details) : "Clean"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "webhooks" && (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                  <th className="px-4 py-2.5">Received (IST)</th>
                  <th className="px-4 py-2.5">Provider</th>
                  <th className="px-4 py-2.5">Topic</th>
                  <th className="px-4 py-2.5">HMAC Valid</th>
                  <th className="px-4 py-2.5">Processed</th>
                </tr>
              </thead>
              <tbody>
                {webhookEvents.map((w) => (
                  <tr key={w.id} className="transition-colors hover:bg-panel/45">
                    <td className="ledger-cell text-[12px] text-muted tabular-nums whitespace-nowrap">
                      {formatIstDateTime(w.received_at)}
                    </td>
                    <td className="ledger-cell capitalize">{w.provider}</td>
                    <td className="ledger-cell font-mono text-[12px]">{w.topic}</td>
                    <td className="ledger-cell">{w.signature_valid ? "Verified" : "Failed"}</td>
                    <td className="ledger-cell">{w.processed ? "Yes" : "Pending"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === "escalations" && (
          <div className="divide-y divide-rule">
            {escalationHistory.map((e) => (
              <div key={e.id} className="flex items-center justify-between px-5 py-3.5 text-[13px]">
                <div>
                  <div className="font-medium text-ink">{e.summary}</div>
                  <div className="text-[12px] text-muted">Roles: {e.notified_roles.join(", ")}</div>
                </div>
                <span className="text-[12px] tabular-nums text-subtle">
                  {formatIstDateTime(e.triggered_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </PageTransition>
  );
}
