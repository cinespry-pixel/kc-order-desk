"use client";

import React, { useState } from "react";
import { CheckCircle2, ExternalLink, Plug, Send, ShieldCheck } from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import {
  Button,
  PageHeader,
  PageTransition,
  SectionHeader,
  SurfaceCard,
} from "@/components/ui/primitives";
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
    "KC ORDER DESK — MANUAL UPDATE\nOrder desk ready for Sasi, Nithiya & Kumutha."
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
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />

      <PageHeader
        eyebrow={`Meta Cloud API (${apiVersion}) & Manual Dispatch Desk`}
        title="WhatsApp Integration"
        actions={
          isLead && (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" disabled={testingConn} onClick={handleTestConnection}>
                <Plug className="h-3.5 w-3.5" />
                <span>{testingConn ? "Testing…" : "Test Cloud API"}</span>
              </Button>
              <button
                type="button"
                onClick={toggleDryRun}
                className={`inline-flex h-9 items-center gap-2 rounded-[10px] px-3 text-[12px] font-semibold transition-colors ${
                  dryRun
                    ? "bg-amber-soft text-amber border border-amber/30"
                    : "bg-emerald-soft text-emerald border border-emerald/30"
                }`}
              >
                <span>Mode: {dryRun ? "Dry-Run Testing" : "Live Dispatch"}</span>
              </button>
            </div>
          )
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SurfaceCard padding="md" className="lg:col-span-6">
          <form onSubmit={handleSaveManualConfig} className="space-y-4">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <div className="text-[12px] font-medium text-muted">Manual API Configuration</div>
                <h2 className="text-[15px] font-semibold">Meta WhatsApp Cloud API Credentials</h2>
              </div>
              <span
                className={`rounded-[8px] px-2.5 py-1 text-[11px] font-medium ${
                  hasAccessToken
                    ? "bg-emerald-soft text-emerald"
                    : "bg-amber-soft text-amber"
                }`}
              >
                {hasAccessToken ? "Token Stored" : "Not Configured"}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Phone Number ID *
                </label>
                <input
                  required
                  disabled={!isLead}
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  placeholder="e.g. 482910472819201"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Business Account ID (WABA)
                </label>
                <input
                  disabled={!isLead}
                  value={businessAccountId}
                  onChange={(e) => setBusinessAccountId(e.target.value)}
                  placeholder="e.g. 102938475610293"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Permanent Access Token {hasAccessToken ? "(Saved)" : "*"}
                </label>
                <input
                  type="password"
                  disabled={!isLead}
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={hasAccessToken ? "••••••••••••••••" : "EAAG…"}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Graph API Version
                </label>
                <input
                  disabled={!isLead}
                  value={apiVersion}
                  onChange={(e) => setApiVersion(e.target.value)}
                  placeholder="v21.0"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Webhook Verify Token
                </label>
                <input
                  type="password"
                  disabled={!isLead}
                  value={verifyToken}
                  onChange={(e) => setVerifyToken(e.target.value)}
                  placeholder="Custom verify token"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Meta App Secret
                </label>
                <input
                  type="password"
                  disabled={!isLead}
                  value={appSecret}
                  onChange={(e) => setAppSecret(e.target.value)}
                  placeholder="For X-Hub-Signature-256"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px] disabled:opacity-60"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-emerald">
                <ShieldCheck className="h-4 w-4" /> Server-only encrypted storage
              </span>
              {isLead && (
                <Button type="submit" variant="primary" disabled={savingConfig}>
                  {savingConfig ? "Saving…" : "Save WhatsApp Credentials"}
                </Button>
              )}
            </div>
          </form>
        </SurfaceCard>

        <SurfaceCard padding="md" className="lg:col-span-6">
          <form onSubmit={handleSendManual} className="space-y-4">
            <div className="border-b border-rule pb-3">
              <div className="text-[12px] font-medium text-muted">Manual WhatsApp Integration</div>
              <h2 className="text-[15px] font-semibold">Manual Message &amp; Report Composer</h2>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">Target Type</label>
                <select
                  disabled={!isLead}
                  value={targetMode}
                  onChange={(e) => setTargetMode(e.target.value as "recipient" | "custom_phone")}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                >
                  <option value="recipient">Team Recipient (Directory)</option>
                  <option value="custom_phone">Custom WhatsApp Number</option>
                </select>
              </div>

              {targetMode === "recipient" ? (
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">Recipient</label>
                  <select
                    disabled={!isLead}
                    value={selectedRecipientId}
                    onChange={(e) => setSelectedRecipientId(e.target.value)}
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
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
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Phone (E.164)
                  </label>
                  <input
                    required
                    disabled={!isLead}
                    value={customPhone}
                    onChange={(e) => setCustomPhone(e.target.value)}
                    placeholder="+919840012345"
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-[12px] font-medium text-ink">
                Message / Report Type
              </label>
              <select
                disabled={!isLead}
                value={messageMode}
                onChange={(e) => setMessageMode(e.target.value as typeof messageMode)}
                className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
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
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Custom Message Body
                </label>
                <textarea
                  rows={3}
                  required
                  disabled={!isLead}
                  value={manualText}
                  onChange={(e) => setManualText(e.target.value)}
                  className="w-full rounded-[10px] border border-rule-strong bg-canvas p-3 text-[13px] outline-none focus:border-accent"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <a
                href={waMeHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-panel px-3 text-[12.5px] font-medium text-ink hover:bg-panel-hover"
              >
                <span>Open WhatsApp Web (Manual)</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              {isLead && (
                <Button type="submit" variant="primary" disabled={sendingManual}>
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {sendingManual
                      ? "Sending…"
                      : dryRun
                        ? "Send Manual (Dry-Run)"
                        : "Send via Cloud API"}
                  </span>
                </Button>
              )}
            </div>
          </form>
        </SurfaceCard>
      </div>

      {/* Recipients Matrix */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader
          title={`WhatsApp Recipients (${recipients.length})`}
          subtitle="Opt-in & routing preferences"
        />
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule bg-panel/60 text-[12px] font-medium text-muted">
                <th className="px-4 py-2.5">Recipient</th>
                <th className="px-4 py-2.5">Phone (E.164)</th>
                <th className="px-4 py-2.5">Opt-In</th>
                <th className="px-4 py-2.5">Mgmt Reports</th>
                <th className="px-4 py-2.5">Staff Alerts</th>
                <th className="px-4 py-2.5">Escalations</th>
                {isLead && <th className="px-4 py-2.5 text-right">Test</th>}
              </tr>
            </thead>
            <tbody>
              {recipients.map((r) => (
                <tr key={r.id} className="transition-colors hover:bg-panel/45">
                  <td className="ledger-cell">
                    <div className="font-medium text-ink">{r.display_name}</div>
                    <div className="text-[11.5px] text-muted">{r.role_label}</div>
                  </td>
                  <td className="ledger-cell">
                    <input
                      disabled={!isLead}
                      defaultValue={r.phone_e164}
                      onBlur={(e) => {
                        if (e.target.value !== r.phone_e164) {
                          updateRecipient(r.id, { phone_e164: e.target.value }, "Phone updated");
                        }
                      }}
                      className="h-8 w-40 rounded-[8px] border border-rule-strong bg-canvas px-2.5 text-[12.5px] tabular-nums disabled:opacity-60"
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
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={testingId === r.id}
                        onClick={() => sendTest(r.id, r.display_name)}
                      >
                        <Send className="h-3 w-3" />
                        <span>{testingId === r.id ? "Sending…" : "Test"}</span>
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Templates */}
      <SurfaceCard padding="none" className="overflow-hidden">
        <SectionHeader title="Template Mapping & Variables" subtitle="Approved Meta templates" />
        <div className="divide-y divide-rule">
          {templates.map((t) => (
            <div key={t.id} className="grid grid-cols-1 gap-3 p-4 md:grid-cols-12">
              <div className="md:col-span-4">
                <div className="font-mono text-[12.5px] font-semibold text-ink">
                  {t.meta_template_name}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11.5px] text-emerald">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {t.category} · {t.language_code.toUpperCase()} ·{" "}
                    {t.is_approved ? "Approved" : "Pending"}
                  </span>
                </div>
              </div>
              <div className="md:col-span-3 text-[12px] text-muted">
                Vars: {t.variable_mapping.join(", ")}
              </div>
              <pre className="md:col-span-5 whitespace-pre-wrap rounded-[10px] border border-rule bg-canvas p-3 font-sans text-[12px] text-ink">
                {t.body_preview}
              </pre>
            </div>
          ))}
        </div>
      </SurfaceCard>
    </PageTransition>
  );
}
