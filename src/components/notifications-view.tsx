"use client";

import React, { useState } from "react";
import { RefreshCw, RotateCcw, Send } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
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
    <PageTransition>
      <PageHeader
        eyebrow={`WhatsApp Queue & Escalations · ${dryRun ? "Dry-Run Mode Active" : "Live Cloud API"}`}
        title="Notification Center"
        actions={
          userRole === "team_lead" && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value as typeof reportType)}
                className="h-9 rounded-[10px] border border-rule-strong bg-surface px-3 text-[12.5px]"
              >
                <option value="morning_management_report">Morning Management Report</option>
                <option value="staff_allocation_report">Staff Allocation Report</option>
                <option value="staff_pending_reminder">Staff Pending Reminder</option>
                <option value="midday_management_report">Midday Performance Report</option>
                <option value="daily_closing_report">Daily Closing Report</option>
              </select>
              <Button variant="primary" disabled={sending} onClick={handleManualSend}>
                <Send className="h-3.5 w-3.5" />
                <span>{sending ? "Sending…" : "Send Report Now"}</span>
              </Button>
              <Button variant="secondary" onClick={refresh} aria-label="Refresh notifications">
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          )
        }
      />

      {/* Delivery Queue */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title={`WhatsApp Dispatch History (${queue.length})`}
          subtitle="Persistent delivery queue"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                <th className="px-4 py-2.5">Recipient</th>
                <th className="px-4 py-2.5">Report Type</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Message Preview</th>
                <th className="px-4 py-2.5">Timestamp (IST)</th>
                {userRole === "team_lead" && <th className="px-4 py-2.5 text-right">Action</th>}
              </tr>
            </thead>
            <tbody>
              {queue.map((q) => (
                <tr key={q.id} className="transition-colors hover:bg-panel/45">
                  <td className="ledger-cell">
                    <div className="font-medium text-ink">{q.recipient_name || "Recipient"}</div>
                    <div className="text-[11.5px] text-muted tabular-nums">
                      {q.recipient_phone || "—"}
                    </div>
                  </td>
                  <td className="ledger-cell capitalize text-ink">
                    {q.report_type.replace(/_/g, " ")}
                  </td>
                  <td className="ledger-cell">
                    <span
                      className={`inline-flex rounded-[8px] px-2 py-0.5 text-[11px] font-medium capitalize ${
                        q.status === "failed"
                          ? "bg-crimson-soft text-crimson"
                          : q.status === "dry_run"
                            ? "bg-amber-soft text-amber"
                            : "bg-emerald-soft text-emerald"
                      }`}
                    >
                      {q.status.replace(/_/g, " ")}
                    </span>
                  </td>
                  <td className="ledger-cell max-w-xs">
                    <div className="truncate text-[12.5px] text-muted">{q.rendered_text}</div>
                  </td>
                  <td className="ledger-cell text-[12px] text-muted tabular-nums whitespace-nowrap">
                    {formatIstDateTime(q.sent_at || q.created_at)}
                  </td>
                  {userRole === "team_lead" && (
                    <td className="ledger-cell text-right">
                      {q.status === "failed" && (
                        <Button size="sm" variant="secondary" onClick={() => handleRetry(q.id)}>
                          <RotateCcw className="h-3 w-3" />
                          Retry
                        </Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {queue.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-[13px] text-muted">
                    No notifications queued yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Escalations */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title={`Triggered Escalation Alerts (${escalations.length})`}
          subtitle="Automated SLA escalation history"
        />
        <div className="divide-y divide-rule">
          {escalations.map((e) => (
            <div
              key={e.id}
              className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="text-[13.5px] font-medium text-ink">{e.summary}</div>
                <div className="text-[12px] text-muted">
                  Rule: {e.rule_label || e.rule_id} · Notified: {e.notified_roles.join(", ")}
                </div>
              </div>
              <span className="shrink-0 text-[12px] tabular-nums text-subtle">
                {formatIstDateTime(e.triggered_at)}
              </span>
            </div>
          ))}
          {escalations.length === 0 && (
            <p className="px-5 py-8 text-center text-[13px] text-muted">
              No SLA escalations triggered yet.
            </p>
          )}
        </div>
      </SurfaceCard>
    </PageTransition>
  );
}
