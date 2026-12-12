"use client";

import React, { useState } from "react";
import { CheckCircle2, Send, ShieldCheck } from "lucide-react";
import { useToast } from "@/components/toast-provider";
import type {
  NotificationRecipient,
  NotificationTemplate,
  UserRole,
} from "@/lib/types";

export function WhatsAppIntegrationView({
  initialRecipients,
  templates,
  initialDryRun,
  apiVersion,
  userRole,
}: {
  initialRecipients: NotificationRecipient[];
  templates: NotificationTemplate[];
  initialDryRun: boolean;
  apiVersion: string;
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [recipients, setRecipients] = useState(initialRecipients);
  const [dryRun, setDryRun] = useState(initialDryRun);
  const [testingId, setTestingId] = useState<string | null>(null);

  const isLead = userRole === "team_lead";

  async function toggleDryRun() {
    const next = !dryRun;
    setDryRun(next);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        section: "whatsapp_config",
        payload: { dry_run: next },
      }),
    });
    if (res.ok) {
      pushToast(`WhatsApp mode switched to ${next ? "Dry-Run" : "Live Cloud API"}`, {
        variant: "info",
      });
    }
  }

  async function updateRecipient(
    id: string,
    patch: Partial<NotificationRecipient>,
    label: string
  ) {
    const res = await fetch("/api/integrations/whatsapp/recipients", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      const data = (await res.json()) as { recipient: NotificationRecipient };
      setRecipients((prev) => prev.map((r) => (r.id === id ? data.recipient : r)));
      pushToast(label, { variant: "success" });
    }
  }

  async function sendTest(recipientId: string, name: string) {
    setTestingId(recipientId);
    try {
      const res = await fetch("/api/integrations/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient_id: recipientId,
          report_type: "test_message",
          dry_run: dryRun,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Test failed");
      pushToast(`Test message ${dryRun ? "logged (dry-run)" : "sent"} to ${name}`, {
        variant: "success",
      });
    } catch (err) {
      pushToast("Test failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setTestingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Meta Cloud API ({apiVersion}) · Webhook Callback Verified
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">WhatsApp Integration</h1>
        </div>

        {isLead && (
          <button
            type="button"
            onClick={toggleDryRun}
            className={`inline-flex h-8 items-center gap-2 border px-3 font-mono text-[11px] uppercase ${
              dryRun
                ? "border-amber bg-amber-soft text-amber"
                : "border-emerald bg-emerald-soft text-emerald"
            }`}
          >
            <span>Mode: {dryRun ? "Dry-Run Testing" : "Live Dispatch"}</span>
          </button>
        )}
      </div>

      {/* API Security & Webhook Info */}
      <div className="grid grid-cols-1 gap-4 border border-rule bg-surface p-4 sm:grid-cols-3">
        <div>
          <div className="editorial-label">Webhook Endpoint</div>
          <code className="mt-1 block font-mono text-[11px] text-ink">
            /api/integrations/whatsapp/webhook
          </code>
        </div>
        <div>
          <div className="editorial-label">Verification</div>
          <span className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-emerald">
            <ShieldCheck className="h-3.5 w-3.5" /> X-Hub-Signature-256 + Verify Token
          </span>
        </div>
        <div>
          <div className="editorial-label">Credential Policy</div>
          <span className="mt-1 block text-[12px] text-muted">
            Access token (`WHATSAPP_ACCESS_TOKEN`) stays server-only.
          </span>
        </div>
      </div>

      {/* Configurable Recipients (MD, Team Lead, 3 Staff) */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Opt-In &amp; Routing Matrix</div>
          <h2 className="text-[14px] font-semibold">
            WhatsApp Recipients ({recipients.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Recipient</th>
                <th className="px-3 py-2">Phone (E.164)</th>
                <th className="px-3 py-2">Opt-In</th>
                <th className="px-3 py-2">Mgmt Reports</th>
                <th className="px-3 py-2">Staff Alerts</th>
                <th className="px-3 py-2">Escalations</th>
                {isLead && <th className="px-3 py-2 text-right">Test</th>}
              </tr>
            </thead>
            <tbody>
              {recipients.map((r) => (
                <tr key={r.id} className="hover:bg-panel/50">
                  <td className="ledger-cell">
                    <div className="font-medium">{r.display_name}</div>
                    <div className="font-mono text-[10px] uppercase text-muted">{r.role_label}</div>
                  </td>
                  <td className="ledger-cell font-mono text-[12px]">
                    <input
                      disabled={!isLead}
                      defaultValue={r.phone_e164}
                      onBlur={(e) => {
                        if (e.target.value !== r.phone_e164) {
                          updateRecipient(r.id, { phone_e164: e.target.value }, "Phone updated");
                        }
                      }}
                      className="h-7 w-36 border border-rule-strong bg-canvas px-2 font-mono text-[12px] disabled:opacity-60"
                    />
                  </td>
                  <td className="ledger-cell">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={r.opted_in}
                      onChange={(e) =>
                        updateRecipient(r.id, { opted_in: e.target.checked }, "Opt-in updated")
                      }
                    />
                  </td>
                  <td className="ledger-cell">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={r.receives_management_reports}
                      onChange={(e) =>
                        updateRecipient(
                          r.id,
                          { receives_management_reports: e.target.checked },
                          "Management report preference updated"
                        )
                      }
                    />
                  </td>
                  <td className="ledger-cell">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={r.receives_staff_reminders}
                      onChange={(e) =>
                        updateRecipient(
                          r.id,
                          { receives_staff_reminders: e.target.checked },
                          "Staff alert preference updated"
                        )
                      }
                    />
                  </td>
                  <td className="ledger-cell">
                    <input
                      type="checkbox"
                      disabled={!isLead}
                      checked={r.receives_escalations}
                      onChange={(e) =>
                        updateRecipient(
                          r.id,
                          { receives_escalations: e.target.checked },
                          "Escalation preference updated"
                        )
                      }
                    />
                  </td>
                  {isLead && (
                    <td className="ledger-cell text-right">
                      <button
                        type="button"
                        disabled={testingId === r.id}
                        onClick={() => sendTest(r.id, r.display_name)}
                        className="inline-flex h-7 items-center gap-1 border border-rule-strong bg-canvas px-2.5 text-[11px] hover:bg-panel"
                      >
                        <Send className="h-3 w-3" />
                        <span>{testingId === r.id ? "Sending…" : "Test"}</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Approved Meta Template Mapping */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Meta Business Templates</div>
          <h2 className="text-[14px] font-semibold">Template Mapping &amp; Variables</h2>
        </div>
        <div className="divide-y divide-rule">
          {templates.map((t) => (
            <div key={t.id} className="p-3.5 grid grid-cols-1 gap-2 md:grid-cols-12">
              <div className="md:col-span-4">
                <div className="font-mono text-[12px] font-semibold text-ink">
                  {t.meta_template_name}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-emerald">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>
                    {t.category} · {t.language_code.toUpperCase()} ·{" "}
                    {t.is_approved ? "Approved" : "Pending"}
                  </span>
                </div>
              </div>
              <div className="md:col-span-3 font-mono text-[11px] text-muted">
                Vars: {t.variable_mapping.join(", ")}
              </div>
              <pre className="md:col-span-5 whitespace-pre-wrap border border-rule bg-canvas p-2 font-mono text-[10px] text-ink">
                {t.body_preview}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
