"use client";

import React, { useState } from "react";
import { CheckCircle2, ExternalLink, Plug, Send, ShieldCheck } from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import type {
  ApplicationSettings,
  NotificationRecipient,
  NotificationTemplate,
  UserRole,
} from "@/lib/types";

export function WhatsAppIntegrationView({
  initialRecipients,
  templates,
  initialWhatsappConfig,
  userRole,
  isDevFixture = false,
}: {
  initialRecipients: NotificationRecipient[];
  templates: NotificationTemplate[];
  initialWhatsappConfig: ApplicationSettings["whatsapp_config"];
  userRole: UserRole;
  isDevFixture?: boolean;
}) {
  const { pushToast } = useToast();
  const [recipients, setRecipients] = useState(initialRecipients);
  const [dryRun, setDryRun] = useState(initialWhatsappConfig.dry_run);

  // Manual Cloud API credentials state (write-only for secrets)
  const [phoneNumberId, setPhoneNumberId] = useState(
    initialWhatsappConfig.phone_number_id || ""
  );
  const [businessAccountId, setBusinessAccountId] = useState(
    initialWhatsappConfig.business_account_id || ""
  );
  const [apiVersion, setApiVersion] = useState(
    initialWhatsappConfig.api_version || "v21.0"
  );
  const [accessToken, setAccessToken] = useState("");
  const [verifyToken, setVerifyToken] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [hasAccessToken, setHasAccessToken] = useState(
    Boolean(initialWhatsappConfig.has_access_token)
  );
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingConn, setTestingConn] = useState(false);

  // Manual Message & Report Composer state
  const [targetMode, setTargetMode] = useState<"recipient" | "custom_phone">("recipient");
  const [selectedRecipientId, setSelectedRecipientId] = useState(
    initialRecipients[0]?.id || ""
  );
  const [customPhone, setCustomPhone] = useState("+91");
  const [messageMode, setMessageMode] = useState<
    | "manual_message"
    | "morning_management_report"
    | "midday_management_report"
    | "daily_closing_report"
    | "staff_allocation_report"
    | "test_message"
  >("manual_message");
  const [manualText, setManualText] = useState(
    "KC ORDER DESK — MANUAL UPDATE\nAll pending orders are being processed by Sasi, Nithya & Kumutha."
  );
  const [sendingManual, setSendingManual] = useState(false);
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

  async function handleSaveManualConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavingConfig(true);
    try {
      const res = await fetch("/api/integrations/whatsapp/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone_number_id: phoneNumberId,
          business_account_id: businessAccountId,
          api_version: apiVersion,
          access_token: accessToken || undefined,
          verify_token: verifyToken || undefined,
          app_secret: appSecret || undefined,
          dry_run: dryRun,
        }),
      });
      const data = (await res.json()) as {
        config?: ApplicationSettings["whatsapp_config"];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to save WhatsApp config");
      if (data.config?.has_access_token) setHasAccessToken(true);
      setAccessToken("");
      setVerifyToken("");
      setAppSecret("");
      pushToast("WhatsApp Cloud API credentials saved server-side", {
        variant: "success",
      });
    } catch (err) {
      pushToast("Save failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSavingConfig(false);
    }
  }

  async function handleTestConnection() {
    setTestingConn(true);
    try {
      const res = await fetch("/api/integrations/whatsapp/test", { method: "POST" });
      const data = (await res.json()) as { connected: boolean; message: string };
      pushToast(data.connected ? "WhatsApp Cloud API Connected" : "Connection Check", {
        description: data.message,
        variant: data.connected ? "success" : "info",
      });
    } finally {
      setTestingConn(false);
    }
  }

  async function handleSendManual(e: React.FormEvent) {
    e.preventDefault();
    setSendingManual(true);
    try {
      const payload =
        targetMode === "custom_phone"
          ? {
              custom_phone_e164: customPhone,
              report_type: messageMode,
              custom_message: messageMode === "manual_message" ? manualText : undefined,
              dry_run: dryRun,
            }
          : {
              recipient_id: selectedRecipientId,
              report_type: messageMode,
              custom_message: messageMode === "manual_message" ? manualText : undefined,
              dry_run: dryRun,
            };

      const res = await fetch("/api/integrations/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { count?: number; error?: string };
      if (!res.ok) throw new Error(data.error || "Manual dispatch failed");
      pushToast(
        dryRun
          ? `Manual message logged in Dry-Run (${data.count || 1} queued)`
          : `WhatsApp message dispatched (${data.count || 1})`,
        { variant: "success" }
      );
    } catch (err) {
      pushToast("Dispatch error", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSendingManual(false);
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

  const activePhoneForWaMe =
    targetMode === "custom_phone"
      ? customPhone.replace(/[^0-9]/g, "")
      : (recipients.find((r) => r.id === selectedRecipientId)?.phone_e164 || "").replace(
          /[^0-9]/g,
          ""
        );
  const waMeHref = activePhoneForWaMe
    ? `https://wa.me/${activePhoneForWaMe}?text=${encodeURIComponent(manualText)}`
    : "#";

  return (
    <div className="space-y-5">
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />
      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Meta Cloud API ({apiVersion}) &amp; Manual Dispatch Desk
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">WhatsApp Integration</h1>
        </div>

        {isLead && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={testingConn}
              onClick={handleTestConnection}
              className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-3 text-[12px] font-medium hover:bg-panel"
            >
              <Plug className="h-3.5 w-3.5" />
              <span>{testingConn ? "Testing…" : "Test Cloud API"}</span>
            </button>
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
          </div>
        )}
      </div>

      {/* Manual WhatsApp Cloud API Setup + Manual Message Composer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Manual Cloud API Credentials Form */}
        <form
          onSubmit={handleSaveManualConfig}
          className="border border-rule bg-surface p-4 space-y-3 lg:col-span-6"
        >
          <div className="flex items-center justify-between border-b border-rule pb-2">
            <div>
              <div className="editorial-label">Manual API Configuration</div>
              <h2 className="text-[14px] font-semibold">Meta WhatsApp Cloud API Credentials</h2>
            </div>
            <span
              className={`font-mono text-[10px] uppercase px-1.5 py-0.5 border ${
                hasAccessToken
                  ? "border-emerald/40 bg-emerald-soft text-emerald"
                  : "border-amber/40 bg-amber-soft text-amber"
              }`}
            >
              {hasAccessToken ? "Token Stored" : "Not Configured"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="editorial-label block mb-1">Phone Number ID *</label>
              <input
                required
                disabled={!isLead}
                value={phoneNumberId}
                onChange={(e) => setPhoneNumberId(e.target.value)}
                placeholder="e.g. 482910472819201"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">Business Account ID (WABA)</label>
              <input
                disabled={!isLead}
                value={businessAccountId}
                onChange={(e) => setBusinessAccountId(e.target.value)}
                placeholder="e.g. 102938475610293"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="editorial-label block mb-1">
                Permanent Access Token {hasAccessToken ? "(Saved — enter to rotate)" : "*"}
              </label>
              <input
                type="password"
                disabled={!isLead}
                value={accessToken}
                onChange={(e) => setAccessToken(e.target.value)}
                placeholder={hasAccessToken ? "••••••••••••••••" : "EAAG…"}
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">Graph API Version</label>
              <input
                disabled={!isLead}
                value={apiVersion}
                onChange={(e) => setApiVersion(e.target.value)}
                placeholder="v21.0"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="editorial-label block mb-1">Webhook Verify Token</label>
              <input
                type="password"
                disabled={!isLead}
                value={verifyToken}
                onChange={(e) => setVerifyToken(e.target.value)}
                placeholder="Custom verify token"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">Meta App Secret</label>
              <input
                type="password"
                disabled={!isLead}
                value={appSecret}
                onChange={(e) => setAppSecret(e.target.value)}
                placeholder="For X-Hub-Signature-256"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald">
              <ShieldCheck className="h-3.5 w-3.5" /> Server-only encrypted storage
            </span>
            {isLead && (
              <button
                type="submit"
                disabled={savingConfig}
                className="h-8 bg-ink px-4 text-[12px] font-medium text-surface disabled:opacity-50"
              >
                {savingConfig ? "Saving…" : "Save WhatsApp Credentials"}
              </button>
            )}
          </div>
        </form>

        {/* Manual Message & Report Composer */}
        <form
          onSubmit={handleSendManual}
          className="border border-rule bg-surface p-4 space-y-3 lg:col-span-6"
        >
          <div className="border-b border-rule pb-2">
            <div className="editorial-label">Manual WhatsApp Integration</div>
            <h2 className="text-[14px] font-semibold">
              Manual Message &amp; Report Composer
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="editorial-label block mb-1">Target Type</label>
              <select
                disabled={!isLead}
                value={targetMode}
                onChange={(e) => setTargetMode(e.target.value as "recipient" | "custom_phone")}
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[12px]"
              >
                <option value="recipient">Team Recipient (Directory)</option>
                <option value="custom_phone">Custom WhatsApp Number</option>
              </select>
            </div>

            {targetMode === "recipient" ? (
              <div>
                <label className="editorial-label block mb-1">Recipient</label>
                <select
                  disabled={!isLead}
                  value={selectedRecipientId}
                  onChange={(e) => setSelectedRecipientId(e.target.value)}
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[12px]"
                >
                  {recipients.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.display_name} ({r.role_label}) · {r.phone_e164}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="editorial-label block mb-1">Phone (E.164)</label>
                <input
                  required
                  disabled={!isLead}
                  value={customPhone}
                  onChange={(e) => setCustomPhone(e.target.value)}
                  placeholder="+919840012345"
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="editorial-label block mb-1">Message / Report Type</label>
            <select
              disabled={!isLead}
              value={messageMode}
              onChange={(e) => setMessageMode(e.target.value as typeof messageMode)}
              className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[12px]"
            >
              <option value="manual_message">Custom Manual Message</option>
              <option value="daily_closing_report">Dynamic Daily Closing Report</option>
              <option value="morning_management_report">Dynamic Morning Report</option>
              <option value="midday_management_report">Dynamic Midday Report</option>
              <option value="staff_allocation_report">Staff Summary Report</option>
              <option value="test_message">Connectivity Test Message</option>
            </select>
          </div>

          {messageMode === "manual_message" && (
            <div>
              <label className="editorial-label block mb-1">Custom Message Body</label>
              <textarea
                rows={3}
                required
                disabled={!isLead}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                className="w-full border border-rule-strong bg-canvas p-2.5 font-mono text-[12px] outline-none focus:border-accent"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <a
              href={waMeHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-panel px-3 text-[12px] font-medium hover:bg-panel-hover"
            >
              <span>Open WhatsApp Web (Manual)</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>

            {isLead && (
              <button
                type="submit"
                disabled={sendingManual}
                className="inline-flex h-8 items-center gap-1.5 bg-accent px-4 text-[12px] font-medium text-accent-ink disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>
                  {sendingManual
                    ? "Sending…"
                    : dryRun
                      ? "Send Manual (Dry-Run)"
                      : "Send via Cloud API"}
                </span>
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Configurable Recipients (MD, Team Lead, Sasi, Nithya, Kumutha) */}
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
