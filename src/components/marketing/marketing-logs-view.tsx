"use client";

import React, { useMemo, useState } from "react";
import { Code2, RotateCcw, Search, Terminal, X } from "lucide-react";
import type { MarketingApiLog } from "@/lib/marketing/types";
import type { UserRole } from "@/lib/types";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { EmptyMarketingState, StatusPill, formatIstShort } from "./marketing-ui";

export function MarketingLogsView({
  initialLogs,
  userRole,
}: {
  initialLogs: MarketingApiLog[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [logs, setLogs] = useState<MarketingApiLog[]>(initialLogs);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [inspectedLog, setInspectedLog] = useState<MarketingApiLog | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const canRetry = userRole === "team_lead" || userRole === "ecommerce_manager";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (q) {
        const hay = `${l.correlation_id} ${l.provider} ${l.endpoint} ${l.error_message || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, statusFilter, search]);

  async function retryLog(log: MarketingApiLog) {
    if (!canRetry) return;
    setRetryingId(log.id);
    try {
      const res = await fetch("/api/marketing/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retry",
          log_id: log.id,
          provider: log.provider,
          endpoint: log.endpoint,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Retry failed");
      setLogs((prev) => [json.log, ...prev]);
      pushToast(`Queued retry for ${log.provider}`, { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Retry failed", { variant: "error" });
    } finally {
      setRetryingId(null);
    }
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Developer Observability & Redacted Payloads"
        title="Activity & API Logs"
        description="Searchable webhook events, provider HTTP calls, retry controls, and secret-redacted JSON inspector."
      />

      <SurfaceCard padding="none">
        <SectionHeader
          title="Marketing Telemetry & Audit Stream"
          subtitle={`${filtered.length} recorded events (tokens & API keys automatically redacted)`}
          action={
            <div className="flex flex-wrap gap-2">
              <div className="relative w-56">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-muted" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Correlation ID or provider..."
                  className="h-8.5 w-full rounded-[9px] border border-rule bg-panel/60 pl-8 pr-3 text-[12.5px] text-ink"
                />
              </div>
              <select
                aria-label="Filter log status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8.5 rounded-[9px] border border-rule bg-surface px-2.5 text-[12px] text-ink"
              >
                <option value="all">All Statuses</option>
                <option value="ok">OK</option>
                <option value="retrying">Retrying</option>
                <option value="failed">Failed</option>
              </select>
            </div>
          }
        />

        {filtered.length === 0 ? (
          <div className="p-5">
            <EmptyMarketingState
              icon={Terminal}
              title="No matching API logs"
              description="Connection diagnostics, webhook deliveries, campaign launches, and flow traces will appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12.5px]">
              <thead className="border-b border-rule bg-panel/50 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="px-4 py-2.5">Correlation ID</th>
                  <th className="px-4 py-2.5">Provider / Endpoint</th>
                  <th className="px-4 py-2.5">HTTP / Duration</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Time (IST)</th>
                  <th className="px-4 py-2.5">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-panel/40">
                    <td className="px-4 py-2.5 font-mono text-[11.5px] text-muted">
                      {log.correlation_id}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-ink">{log.provider}</p>
                      <p className="text-[11.5px] text-muted">
                        {log.method} {log.endpoint}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 tabular-nums text-muted">
                      {log.status_code || "—"} · {log.duration_ms} ms
                    </td>
                    <td className="px-4 py-2.5">
                      <StatusPill status={log.status} />
                    </td>
                    <td className="px-4 py-2.5 text-muted">
                      {formatIstShort(log.created_at)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-1.5">
                        <Button
                          variant="subtle"
                          size="sm"
                          onClick={() => setInspectedLog(log)}
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          JSON
                        </Button>
                        {log.status === "failed" && canRetry && (
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={retryingId === log.id}
                            onClick={() => retryLog(log)}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Retry
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SurfaceCard>

      {/* Redacted JSON Inspector Modal */}
      {inspectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-[16px] border border-rule bg-surface p-5 shadow-elevated">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">
                  API Payload Inspector · {inspectedLog.provider}
                </h3>
                <p className="font-mono text-[11.5px] text-muted">
                  {inspectedLog.correlation_id}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setInspectedLog(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-4 space-y-3 text-[12px]">
              {inspectedLog.error_message && (
                <div className="rounded-[10px] border border-crimson/30 bg-crimson-soft p-3 text-crimson">
                  {inspectedLog.error_message}
                </div>
              )}
              <div>
                <p className="mb-1 font-semibold text-muted">Request Payload (Redacted)</p>
                <pre className="overflow-x-auto rounded-[10px] border border-rule bg-panel/60 p-3 font-mono text-[11.5px] text-ink">
                  {JSON.stringify(inspectedLog.request_payload, null, 2)}
                </pre>
              </div>
              <div>
                <p className="mb-1 font-semibold text-muted">Response Payload (Redacted)</p>
                <pre className="overflow-x-auto rounded-[10px] border border-rule bg-panel/60 p-3 font-mono text-[11.5px] text-ink">
                  {JSON.stringify(inspectedLog.response_payload, null, 2)}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
