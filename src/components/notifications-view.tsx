"use client";

import React, { useState } from "react";
import { RefreshCw, RotateCcw, Send } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { formatIstDateTime } from "@/lib/timezone";
import type {
  EscalationHistoryItem,
  NotificationQueueItem,
  UserRole,
} from "@/lib/types";

export function NotificationsView({
  initialQueue,
  initialEscalations,
  userRole,
  dryRun,
}: {
  initialQueue: NotificationQueueItem[];
  initialEscalations: EscalationHistoryItem[];
  userRole: UserRole;
  dryRun: boolean;
}) {
  const { pushToast } = useToast();
  const [queue, setQueue] = useState(initialQueue);
  const [escalations] = useState(initialEscalations);
  const [reportType, setReportType] = useState<
    | "morning_management_report"
    | "staff_allocation_report"
    | "staff_pending_reminder"
    | "midday_management_report"
    | "daily_closing_report"
  >("daily_closing_report");
  const [sending, setSending] = useState(false);

  async function refresh() {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const data = (await res.json()) as { queue: NotificationQueueItem[] };
      setQueue(data.queue);
    }
  }

  async function handleManualSend() {
    setSending(true);
    try {
      const res = await fetch("/api/integrations/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ report_type: reportType }),
      });
      const data = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "Send failed");
      pushToast(`Dispatched ${reportType.replace(/_/g, " ")}`, {
        description: `${data.count || 0} message(s) processed`,
        variant: "success",
      });
      await refresh();
    } catch (err) {
      pushToast("Manual dispatch failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSending(false);
    }
  }

  async function handleRetry(id: string) {
    try {
      const res = await fetch(`/api/notifications/${id}/retry`, { method: "POST" });
      if (!res.ok) throw new Error("Retry failed");
      pushToast("Retry executed", { variant: "success" });
      await refresh();
    } catch (err) {
      pushToast("Retry error", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-rule pb-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="editorial-label">
            WhatsApp Queue &amp; Escalations · {dryRun ? "Dry-Run Mode Active" : "Live Cloud API"}
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Notification Center</h1>
        </div>

        {userRole === "team_lead" && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as typeof reportType)}
              className="h-8 border border-rule-strong bg-surface px-2.5 text-[12px]"
            >
              <option value="morning_management_report">Morning Management Report</option>
              <option value="staff_allocation_report">Staff Allocation Report</option>
              <option value="staff_pending_reminder">Staff Pending Reminder</option>
              <option value="midday_management_report">Midday Performance Report</option>
              <option value="daily_closing_report">Daily Closing Report</option>
            </select>
            <button
              type="button"
              disabled={sending}
              onClick={handleManualSend}
              className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? "Sending…" : "Send Report Now"}</span>
            </button>
            <button
              type="button"
              onClick={refresh}
              className="inline-flex h-8 items-center gap-1 border border-rule-strong bg-surface px-2.5 text-[12px]"
              aria-label="Refresh notifications"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Persistent Queue Table */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Persistent Delivery Queue</div>
          <h2 className="text-[14px] font-semibold">
            WhatsApp Dispatch History ({queue.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                <th className="px-3 py-2">Recipient</th>
                <th className="px-3 py-2">Report Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Message Preview</th>
                <th className="px-3 py-2">Timestamp (IST)</th>
                {userRole === "team_lead" && <th className="px-3 py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {queue.map((q) => (
                <tr key={q.id} className="hover:bg-panel/50">
                  <td className="ledger-cell">
                    <div className="font-medium">{q.recipient_name || "Recipient"}</div>
                    <div className="font-mono text-[11px] text-muted">{q.recipient_phone || "—"}</div>
                  </td>
                  <td className="ledger-cell font-mono text-[11px]">
                    {q.report_type.replace(/_/g, " ")}
                  </td>
                  <td className="ledger-cell">
                    <span
                      className={`inline-flex border px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        q.status === "failed"
                          ? "border-crimson/40 bg-crimson-soft text-crimson"
                          : q.status === "dry_run"
                            ? "border-amber/40 bg-amber-soft text-amber"
                            : "border-emerald/40 bg-emerald-soft text-emerald"
                      }`}
                    >
                      {q.status}
                    </span>
                  </td>
                  <td className="ledger-cell max-w-xs">
                    <div className="truncate font-mono text-[11px] text-muted">
                      {q.rendered_text}
                    </div>
                  </td>
                  <td className="ledger-cell font-mono text-[11px] text-muted whitespace-nowrap">
                    {formatIstDateTime(q.sent_at || q.created_at)}
                  </td>
                  {userRole === "team_lead" && (
                    <td className="ledger-cell text-right">
                      {q.status === "failed" && (
                        <button
                          type="button"
                          onClick={() => handleRetry(q.id)}
                          className="inline-flex h-7 items-center gap-1 border border-rule-strong px-2 text-[11px] hover:bg-panel"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {queue.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[13px] text-muted">
                    No notifications queued yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Escalation History */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Automated Escalation Ledger</div>
          <h2 className="text-[14px] font-semibold">
            Triggered Escalation Alerts ({escalations.length})
          </h2>
        </div>
        <div className="divide-y divide-rule">
          {escalations.map((e) => (
            <div key={e.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-[13px] font-medium text-ink">{e.summary}</div>
                <div className="font-mono text-[11px] text-muted">
                  Rule: {e.rule_label || e.rule_id} · Notified: {e.notified_roles.join(", ")}
                </div>
              </div>
              <span className="font-mono text-[11px] text-subtle shrink-0">
                {formatIstDateTime(e.triggered_at)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
