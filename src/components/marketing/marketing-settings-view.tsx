"use client";

import React, { useState } from "react";
import {
  Activity,
  CheckCircle2,
  PlugZap,
  ShieldAlert,
  Stethoscope,
  Unplug,
  Wrench,
  X,
} from "lucide-react";
import type {
  MarketingGlobalControls,
  MarketingProviderConfig,
} from "@/lib/marketing/types";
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
import { StatusPill, formatIstShort } from "./marketing-ui";

interface DoctorIssue {
  id: string;
  severity: "error" | "warning" | "ok";
  area: string;
  message: string;
  fixHint: string;
}

export function MarketingSettingsView({
  initialProviders,
  initialControls,
  initialDiagnostics,
  userRole,
}: {
  initialProviders: MarketingProviderConfig[];
  initialControls: MarketingGlobalControls;
  initialDiagnostics: DoctorIssue[];
  userRole: UserRole;
}) {
  const { pushToast } = useToast();
  const [providers, setProviders] =
    useState<MarketingProviderConfig[]>(initialProviders);
  const [controls, setControls] =
    useState<MarketingGlobalControls>(initialControls);
  const [diagnostics, setDiagnostics] = useState<DoctorIssue[]>(initialDiagnostics);
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [editingProvider, setEditingProvider] =
    useState<MarketingProviderConfig | null>(null);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [secretValues, setSecretValues] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const canConfigure = userRole === "team_lead";

  function openModal(p: MarketingProviderConfig) {
    const nextFields: Record<string, string> = {};
    const nextSecrets: Record<string, string> = {};
    for (const f of p.required_fields) {
      if (f.secret) {
        nextSecrets[f.key] = "";
      } else {
        nextFields[f.key] = String(p.config[f.key] ?? "");
      }
    }
    setFieldValues(nextFields);
    setSecretValues(nextSecrets);
    setEditingProvider(p);
  }

  async function submitProvider(action: "save" | "test" | "disconnect", target?: MarketingProviderConfig) {
    const provider = target || editingProvider;
    if (!provider || !canConfigure) return;
    setBusyKey(provider.provider_key);
    try {
      const res = await fetch("/api/marketing/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider_key: provider.provider_key,
          action,
          config: target ? provider.config : fieldValues,
          secrets: target ? {} : secretValues,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Provider action failed");
      if (json.provider) {
        setProviders((prev) =>
          prev.map((p) =>
            p.provider_key === provider.provider_key ? json.provider : p
          )
        );
      }
      if (json.diagnostics) setDiagnostics(json.diagnostics);
      if (action === "test") {
        pushToast(
          json.test?.ok
            ? `${provider.display_name} live check succeeded`
            : `${provider.display_name}: ${json.test?.message || "Verification failed"}`,
          { variant: json.test?.ok ? "success" : "error" }
        );
      } else if (action === "disconnect") {
        pushToast(`${provider.display_name} disconnected`, { variant: "info" });
      } else {
        pushToast(`${provider.display_name} saved — click Test Connection to verify live credentials`, {
          variant: "success",
        });
        setEditingProvider(null);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", { variant: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  async function saveGlobalControls(patch: Partial<MarketingGlobalControls>) {
    if (!canConfigure) return;
    setBusyKey("controls");
    try {
      const res = await fetch("/api/marketing/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...controls, ...patch }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update controls");
      setControls(json.controls);
      if (json.diagnostics) setDiagnostics(json.diagnostics);
      pushToast("Global governance controls updated", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Update failed", { variant: "error" });
    } finally {
      setBusyKey(null);
    }
  }

  const visibleProviders = providers.filter(
    (p) => categoryFilter === "all" || p.category === categoryFilter
  );

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Integration Marketplace & Governance"
        title="Integrations & Settings"
        description="Connect verified Meta, Shopify, Email, SMS, AI Voice, LLM, and Webhook providers. Integration Doctor runs real credential & token diagnostics."
      />

      {/* Global Governance & Emergency Controls */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Global Safety, Sandbox & Spend Governance"
          subtitle="Protect customer trust with frequency caps, quiet hours (IST), approval gates, and emergency pause"
        />
        <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-[12px] border border-rule bg-panel/40 p-3.5">
            <p className="text-[12px] font-medium text-muted">Emergency Stop</p>
            <p className="mt-1 text-[12px] text-ink">
              {controls.emergency_stop ? "ACTIVE — Outbound halted" : "Inactive (Normal)"}
            </p>
            {canConfigure && (
              <Button
                variant={controls.emergency_stop ? "primary" : "danger"}
                size="sm"
                className="mt-2.5 w-full"
                disabled={busyKey === "controls"}
                onClick={() =>
                  saveGlobalControls({ emergency_stop: !controls.emergency_stop })
                }
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {controls.emergency_stop ? "Clear Emergency Stop" : "Activate Stop"}
              </Button>
            )}
          </div>

          <div className="rounded-[12px] border border-rule bg-panel/40 p-3.5">
            <p className="text-[12px] font-medium text-muted">Sandbox Testing Mode</p>
            <p className="mt-1 text-[12px] text-ink">
              {controls.sandbox_mode ? "Enabled (Safe Simulation)" : "Production Live"}
            </p>
            {canConfigure && (
              <Button
                variant="secondary"
                size="sm"
                className="mt-2.5 w-full"
                disabled={busyKey === "controls"}
                onClick={() => saveGlobalControls({ sandbox_mode: !controls.sandbox_mode })}
              >
                Switch to {controls.sandbox_mode ? "Live Mode" : "Sandbox Mode"}
              </Button>
            )}
          </div>

          <div className="rounded-[12px] border border-rule bg-panel/40 p-3.5">
            <label className="text-[12px] font-medium text-muted">Daily Spend Cap (INR)</label>
            <input
              type="number"
              disabled={!canConfigure}
              value={controls.daily_spend_limit_inr}
              onChange={(e) =>
                setControls((c) => ({
                  ...c,
                  daily_spend_limit_inr: Number(e.target.value) || 0,
                }))
              }
              onBlur={() =>
                canConfigure &&
                saveGlobalControls({ daily_spend_limit_inr: controls.daily_spend_limit_inr })
              }
              className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
            />
          </div>

          <div className="rounded-[12px] border border-rule bg-panel/40 p-3.5">
            <label className="text-[12px] font-medium text-muted">Attribution Window (Days)</label>
            <input
              type="number"
              min={1}
              max={90}
              disabled={!canConfigure}
              value={controls.attribution_window_days}
              onChange={(e) =>
                setControls((c) => ({
                  ...c,
                  attribution_window_days: Number(e.target.value) || 7,
                }))
              }
              onBlur={() =>
                canConfigure &&
                saveGlobalControls({
                  attribution_window_days: controls.attribution_window_days,
                })
              }
              className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
            />
          </div>
        </div>
      </SurfaceCard>

      {/* Integration Doctor Diagnostics */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Integration Doctor"
          subtitle="Self-diagnostic checks for tokens, permissions, webhook failures, and spend limits"
        />
        <div className="divide-y divide-rule">
          {diagnostics.map((d) => (
            <div key={d.id} className="flex items-start justify-between gap-3 px-5 py-3 text-[12.5px]">
              <div className="flex items-start gap-2.5">
                {d.severity === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald" />
                ) : d.severity === "error" ? (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-crimson" />
                ) : (
                  <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-amber" />
                )}
                <div>
                  <p className="font-semibold text-ink">
                    {d.area}: {d.message}
                  </p>
                  <p className="text-muted">{d.fixHint}</p>
                </div>
              </div>
              <StatusPill
                status={
                  d.severity === "ok"
                    ? "connected"
                    : d.severity === "error"
                      ? "error"
                      : "pending"
                }
                label={d.severity}
              />
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* 19-Adapter Integration Marketplace */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Integration Marketplace"
          subtitle={`${providers.filter((p) => p.status === "connected").length} of ${providers.length} adapters verified live`}
          action={
            <select
              aria-label="Filter provider category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-8.5 rounded-[9px] border border-rule bg-surface px-2.5 text-[12px] text-ink capitalize"
            >
              <option value="all">All Categories</option>
              <option value="messaging">Messaging</option>
              <option value="social">Social Media</option>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
              <option value="voice">AI Voice</option>
              <option value="ai">LLM / AI</option>
              <option value="commerce">Commerce</option>
              <option value="automation">Automation / Webhooks</option>
            </select>
          }
        />

        <div className="grid grid-cols-1 gap-3.5 p-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleProviders.map((p) => (
            <div
              key={p.provider_key}
              className="flex flex-col justify-between rounded-[14px] border border-rule bg-panel/30 p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-muted">
                      {p.category}
                    </span>
                    <h3 className="text-[14px] font-semibold text-ink">{p.display_name}</h3>
                  </div>
                  <StatusPill status={p.status} />
                </div>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                  {p.description}
                </p>
                {p.last_error && (
                  <p className="mt-2 rounded-[8px] border border-crimson/25 bg-crimson-soft/60 px-2.5 py-1.5 text-[11px] text-crimson">
                    {p.last_error}
                  </p>
                )}
                <p className="mt-2 text-[11px] text-subtle">
                  Last tested: {formatIstShort(p.last_tested_at)}
                </p>
              </div>

              {canConfigure && (
                <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-rule pt-3">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openModal(p)}
                  >
                    <Wrench className="h-3 w-3" />
                    Configure
                  </Button>
                  <Button
                    variant="subtle"
                    size="sm"
                    disabled={busyKey === p.provider_key}
                    onClick={() => submitProvider("test", p)}
                  >
                    <Activity className="h-3 w-3" />
                    Test
                  </Button>
                  {p.status !== "unconfigured" && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busyKey === p.provider_key}
                      onClick={() => submitProvider("disconnect", p)}
                    >
                      <Unplug className="h-3 w-3" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* Configure Provider Modal */}
      {editingProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-[16px] border border-rule bg-surface p-5 shadow-elevated">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">
                  Configure {editingProvider.display_name}
                </h3>
                <p className="mt-0.5 text-[12px] text-muted">
                  {editingProvider.docs_note}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setEditingProvider(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="mt-4 space-y-3">
              {editingProvider.required_fields.map((f) => (
                <div key={f.key}>
                  <label className="text-[12px] font-medium text-muted">{f.label}</label>
                  <input
                    type={f.secret ? "password" : "text"}
                    value={f.secret ? secretValues[f.key] ?? "" : fieldValues[f.key] ?? ""}
                    placeholder={
                      f.secret && editingProvider.has_secrets
                        ? "Saved (enter new value to rotate)"
                        : f.placeholder || ""
                    }
                    onChange={(e) => {
                      const val = e.target.value;
                      if (f.secret) {
                        setSecretValues((s) => ({ ...s, [f.key]: val }));
                      } else {
                        setFieldValues((c) => ({ ...c, [f.key]: val }));
                      }
                    }}
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditingProvider(null)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busyKey === editingProvider.provider_key}
                onClick={() => submitProvider("save")}
              >
                <PlugZap className="h-3.5 w-3.5" />
                Save Credentials
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
