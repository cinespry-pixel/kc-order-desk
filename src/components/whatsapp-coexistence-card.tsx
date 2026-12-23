"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, Copy, ExternalLink, ShieldCheck, Smartphone } from "lucide-react";
import { useToast } from "@/components/toast-provider";

interface CoexMasked {
  mode: "coexistence" | "cloud_api_only" | "waha_qr";
  phone_number: string;
  meta_app_id: string;
  config_id: string;
  waba_id: string;
  phone_number_id: string;
  has_access_token: boolean;
  access_token_masked: string;
  webhook_verify_token: string;
  status: "not_connected" | "pending_signup" | "connected";
  sync_history_enabled: boolean;
  smb_app_sync_enabled: boolean;
}

export function WhatsAppCoexistenceCard() {
  const { pushToast } = useToast();
  const [cfg, setCfg] = useState<CoexMasked | null>(null);
  const [accessToken, setAccessToken] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/ops/whatsapp-coexistence", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.config) setCfg(d.config);
      })
      .catch(() => {});
  }, []);

  async function save() {
    if (!cfg) return;
    setSaving(true);
    try {
      const res = await fetch("/api/ops/whatsapp-coexistence", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: cfg.mode,
          phone_number: cfg.phone_number,
          meta_app_id: cfg.meta_app_id,
          config_id: cfg.config_id,
          waba_id: cfg.waba_id,
          phone_number_id: cfg.phone_number_id,
          access_token: accessToken || undefined,
          sync_history_enabled: cfg.sync_history_enabled,
          smb_app_sync_enabled: cfg.smb_app_sync_enabled,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Save failed");
      setCfg(d.config);
      setAccessToken("");
      pushToast("WhatsApp Coexistence settings saved", { variant: "success" });
    } catch (err) {
      pushToast("Could not save settings", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text);
    pushToast(`Copied ${label}`, { variant: "info" });
  }

  if (!cfg) return null;

  return (
    <div className="rounded-2xl border border-rule bg-surface p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Smartphone className="h-5 w-5 text-emerald-600" />
            <h3 className="text-base font-bold text-ink">
              WhatsApp Coexistence Connection
            </h3>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                cfg.status === "connected"
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : "bg-amber-50 text-amber-700 border border-amber-200"
              }`}
            >
              <CheckCircle2 className="h-3 w-3" />
              {cfg.status === "connected" ? "Connected" : "Ready to Connect"}
            </span>
          </div>
          <p className="text-xs text-subtle">
            Use your existing <strong>WhatsApp Business App</strong> on mobile ({cfg.phone_number}) simultaneously with <strong>Chatty AI &amp; KC Order Desk automation</strong> (Meta Embedded Signup Coexistence).
          </p>
        </div>
        <a
          href="https://developers.facebook.com/apps"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-panel px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface"
        >
          Meta Developers <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      {/* Mode Selector */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            id: "coexistence" as const,
            title: "Coexistence (App + Automation)",
            desc: "Keep using WhatsApp Business mobile app + AI automation on the same number.",
          },
          {
            id: "waha_qr" as const,
            title: "Chatty WAHA QR Bridge",
            desc: "Link via QR code using self-hosted Chatty Docker WAHA bridge.",
          },
          {
            id: "cloud_api_only" as const,
            title: "Dedicated Cloud Number",
            desc: "Run automation only on a dedicated API-only WhatsApp number.",
          },
        ].map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setCfg({ ...cfg, mode: m.id })}
            className={`rounded-xl border p-3.5 text-left transition ${
              cfg.mode === m.id
                ? "border-[#F80088] bg-accent-soft/60"
                : "border-rule bg-panel/40 hover:bg-panel"
            }`}
          >
            <div className="text-xs font-bold text-ink">{m.title}</div>
            <div className="mt-1 text-[11px] text-subtle">{m.desc}</div>
          </button>
        ))}
      </div>

      {/* Fields */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-subtle">
            WhatsApp Business Number
          </label>
          <input
            value={cfg.phone_number}
            onChange={(e) => setCfg({ ...cfg, phone_number: e.target.value })}
            placeholder="+91 94882 02320"
            className="w-full rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-subtle">
            Meta App ID
          </label>
          <input
            value={cfg.meta_app_id}
            onChange={(e) => setCfg({ ...cfg, meta_app_id: e.target.value })}
            placeholder="e.g. 123456789012345"
            className="w-full rounded-lg border border-rule bg-panel px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-subtle">
            Embedded Signup Config ID
          </label>
          <input
            value={cfg.config_id}
            onChange={(e) => setCfg({ ...cfg, config_id: e.target.value })}
            placeholder="whatsapp_business_app_onboarding"
            className="w-full rounded-lg border border-rule bg-panel px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-subtle">
            WABA ID
          </label>
          <input
            value={cfg.waba_id}
            onChange={(e) => setCfg({ ...cfg, waba_id: e.target.value })}
            placeholder="WhatsApp Business Account ID"
            className="w-full rounded-lg border border-rule bg-panel px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-subtle">
            Phone Number ID
          </label>
          <input
            value={cfg.phone_number_id}
            onChange={(e) => setCfg({ ...cfg, phone_number_id: e.target.value })}
            placeholder="Meta Phone Number ID"
            className="w-full rounded-lg border border-rule bg-panel px-3 py-2 font-mono text-xs text-ink"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-medium text-subtle">
            System User Access Token {cfg.has_access_token ? `(Saved: ${cfg.access_token_masked})` : ""}
          </label>
          <input
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            placeholder={cfg.has_access_token ? "Leave blank to keep saved" : "Paste permanent token"}
            className="w-full rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink"
          />
        </div>
      </div>

      {/* Coexistence Sync Toggles */}
      <div className="flex flex-wrap items-center gap-6 text-xs text-ink">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.sync_history_enabled}
            onChange={(e) => setCfg({ ...cfg, sync_history_enabled: e.target.checked })}
            className="accent-[#F80088]"
          />
          Sync WhatsApp Business App chat history (last 6 months)
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.smb_app_sync_enabled}
            onChange={(e) => setCfg({ ...cfg, smb_app_sync_enabled: e.target.checked })}
            className="accent-[#F80088]"
          />
          Mirror mobile app replies in Live Inbox (`smb_message_echoes`)
        </label>
      </div>

      {/* Webhook Verify Token */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rule bg-panel/60 px-3.5 py-2.5 text-xs">
        <span className="text-subtle">
          Webhook Verify Token:{" "}
          <code className="font-mono font-semibold text-ink">{cfg.webhook_verify_token}</code>
        </span>
        <button
          type="button"
          onClick={() => copy(cfg.webhook_verify_token, "Verify Token")}
          className="inline-flex items-center gap-1 rounded border border-rule bg-surface px-2 py-1 text-[11px] font-medium hover:bg-panel"
        >
          <Copy className="h-3 w-3" /> Copy
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={saving}
          onClick={save}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d80076] disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" />
          {saving ? "Saving..." : "Save Coexistence Settings"}
        </button>
      </div>
    </div>
  );
}
