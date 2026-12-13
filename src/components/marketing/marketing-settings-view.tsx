"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  PlugZap,
  Plus,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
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
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [newBranch, setNewBranch] = useState("");

  const [editingProvider, setEditingProvider] =
    useState<MarketingProviderConfig | null>(null);
  const [connectionMode, setConnectionMode] = useState<"api" | "manual">("api");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [secretValues, setSecretValues] = useState<Record<string, string>>({});
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>({});
  const [manualLabel, setManualLabel] = useState("");
  const [manualEndpoint, setManualEndpoint] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const canConfigure =
    userRole === "team_lead" || userRole === "ecommerce_manager";

  const stats = useMemo(() => {
    const apiConnected = providers.filter((p) => p.status === "connected").length;
    const manualConfigured = providers.filter(
      (p) => p.config?.connection_mode === "manual" && p.status !== "unconfigured"
    ).length;
    const apiConfiguredPending = providers.filter(
      (p) => p.status === "configured" && p.config?.connection_mode !== "manual"
    ).length;
    const errors = providers.filter((p) => p.status === "error").length;
    return {
      apiConnected,
      manualConfigured,
      apiConfiguredPending,
      errors,
      activeTotal: apiConnected + manualConfigured + apiConfiguredPending,
    };
  }, [providers]);

  const visibleProviders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return providers.filter((p) => {
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (statusFilter === "connected" && p.status !== "connected") return false;
      if (
        statusFilter === "manual" &&
        !(p.config?.connection_mode === "manual" && p.status !== "unconfigured")
      ) {
        return false;
      }
      if (statusFilter === "unconfigured" && p.status !== "unconfigured") return false;
      if (q) {
        const hay = `${p.display_name} ${p.category} ${p.description} ${p.provider_key}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [providers, categoryFilter, statusFilter, searchQuery]);

  function getWebhookUrl(providerKey: string): string {
    if (typeof window !== "undefined") {
      return `${window.location.origin}/api/marketing/webhooks/${providerKey}`;
    }
    return `/api/marketing/webhooks/${providerKey}`;
  }

  async function copyText(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`Copied ${label} to clipboard`, { variant: "success" });
    } catch {
      pushToast(text, { variant: "info" });
    }
  }

  function openModal(p: MarketingProviderConfig, preferredMode?: "api" | "manual") {
    const nextFields: Record<string, string> = {};
    const nextSecrets: Record<string, string> = {};
    for (const f of p.required_fields) {
      if (f.secret) {
        nextSecrets[f.key] = "";
      } else {
        nextFields[f.key] = String(p.config[f.key] ?? f.defaultValue ?? "");
      }
    }
    const existingMode =
      preferredMode ||
      (p.config?.connection_mode === "manual" ? "manual" : "api");
    setConnectionMode(existingMode);
    setFieldValues(nextFields);
    setSecretValues(nextSecrets);
    setRevealedSecrets({});
    setManualLabel(String(p.config?.manual_account_label ?? ""));
    setManualEndpoint(String(p.config?.manual_endpoint_url ?? ""));
    setManualNotes(String(p.config?.manual_notes ?? ""));
    setEditingProvider(p);
  }

  async function submitProvider(
    action: "save" | "test" | "disconnect",
    target?: MarketingProviderConfig,
    saveAndTest = false
  ) {
    const provider = target || editingProvider;
    if (!provider || !canConfigure) return;
    setBusyKey(provider.provider_key);

    const payloadConfig: Record<string, string | boolean | number> = target
      ? provider.config
      : {
          ...fieldValues,
          connection_mode: connectionMode,
          manual_account_label: manualLabel.trim(),
          manual_endpoint_url: manualEndpoint.trim(),
          manual_notes: manualNotes.trim(),
        };

    const payloadSecrets = target ? {} : secretValues;

    try {
      const res = await fetch("/api/marketing/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider_key: provider.provider_key,
          action,
          config: payloadConfig,
          secrets: payloadSecrets,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Provider action failed");

      if (Array.isArray(json.providers)) {
        setProviders(json.providers);
      } else if (json.provider) {
        setProviders((prev) =>
          prev.map((p) =>
            p.provider_key === provider.provider_key ? json.provider : p
          )
        );
      }
      if (json.diagnostics) setDiagnostics(json.diagnostics);

      if (saveAndTest && action === "save") {
        const testRes = await fetch("/api/marketing/providers", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            provider_key: provider.provider_key,
            action: "test",
            config: payloadConfig,
            secrets: {},
          }),
        });
        const testJson = await testRes.json();
        if (Array.isArray(testJson.providers)) {
          setProviders(testJson.providers);
        }
        if (testJson.diagnostics) setDiagnostics(testJson.diagnostics);
        pushToast(
          testJson.message ||
            (testJson.ok
              ? `${provider.display_name} verified`
              : "Verification failed"),
          { variant: testJson.ok ? "success" : "error" }
        );
        if (testJson.ok) setEditingProvider(null);
      } else if (action === "test") {
        pushToast(
          json.message ||
            (json.ok
              ? `${provider.display_name} verified`
              : "Verification failed"),
          { variant: json.ok ? "success" : "error" }
        );
      } else if (action === "disconnect") {
        pushToast(json.message || `${provider.display_name} disconnected`, {
          variant: "info",
        });
      } else {
        pushToast(
          json.message ||
            `${provider.display_name} saved (${connectionMode === "manual" ? "Manual Mode" : "API Mode"})`,
          { variant: "success" }
        );
        setEditingProvider(null);
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Action failed", {
        variant: "error",
      });
    } finally {
      setBusyKey(null);
    }
  }

  async function saveGlobalControls(patch?: Partial<MarketingGlobalControls>) {
    if (!canConfigure) return;
    setBusyKey("controls");
    const nextPayload = patch ? { ...controls, ...patch } : controls;
    try {
      const res = await fetch("/api/marketing/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPayload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update controls");
      setControls(json.controls);
      if (json.diagnostics) setDiagnostics(json.diagnostics);
      pushToast("Marketing governance settings saved", { variant: "success" });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Update failed", {
        variant: "error",
      });
    } finally {
      setBusyKey(null);
    }
  }

  function addBranch() {
    const trimmed = newBranch.trim();
    if (!trimmed || controls.branches.includes(trimmed)) return;
    const updatedBranches = [...controls.branches, trimmed];
    setControls((c) => ({ ...c, branches: updatedBranches }));
    setNewBranch("");
  }

  function removeBranch(branchName: string) {
    if (controls.branches.length <= 1) {
      pushToast("Keep at least one active KC branch", { variant: "info" });
      return;
    }
    setControls((c) => ({
      ...c,
      branches: c.branches.filter((b) => b !== branchName),
    }));
  }

  return (
    <PageTransition>
      <ReadOnlyBanner userRole={userRole} />

      <PageHeader
        eyebrow="Marketing Tools · Integration Marketplace, Manual Setup & Governance"
        title="Integrations & Settings"
        description="Configure all 19 marketing & AI integrations using either official live API credentials or Manual Fallback configuration."
      />

      {/* Quick Telemetry Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SurfaceCard padding="sm">
          <p className="text-[11.5px] font-medium text-muted">API Verified</p>
          <p className="mt-1 text-[20px] font-semibold text-emerald tabular-nums">
            {stats.apiConnected}
          </p>
        </SurfaceCard>
        <SurfaceCard padding="sm">
          <p className="text-[11.5px] font-medium text-muted">Manual Configured</p>
          <p className="mt-1 text-[20px] font-semibold text-amber tabular-nums">
            {stats.manualConfigured}
          </p>
        </SurfaceCard>
        <SurfaceCard padding="sm">
          <p className="text-[11.5px] font-medium text-muted">Total Active</p>
          <p className="mt-1 text-[20px] font-semibold text-ink tabular-nums">
            {stats.activeTotal} / {providers.length}
          </p>
        </SurfaceCard>
        <SurfaceCard padding="sm">
          <p className="text-[11.5px] font-medium text-muted">Needs Attention</p>
          <p className="mt-1 text-[20px] font-semibold text-crimson tabular-nums">
            {stats.errors}
          </p>
        </SurfaceCard>
      </div>

      {/* Complete Global Governance & Operations Settings */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Global Safety, Compliance & Operations Settings"
          subtitle="Manage spend caps, Customer Fatigue Shield, IST quiet hours, approval workflows, and KC branches"
          action={
            canConfigure ? (
              <Button
                variant="primary"
                size="sm"
                disabled={busyKey === "controls"}
                onClick={() => saveGlobalControls()}
              >
                <Save className="h-3.5 w-3.5" />
                Save Governance Settings
              </Button>
            ) : null
          }
        />

        <div className="space-y-5 p-5">
          {/* Row 1: Primary Dispatch & Safety Toggles */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            <div className="flex flex-col justify-between rounded-[12px] border border-rule bg-panel/40 p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-ink">
                  Emergency Stop Kill-Switch
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {controls.emergency_stop
                    ? "ACTIVE — All outbound marketing broadcasts halted"
                    : "Normal operations — campaigns obey schedules & caps"}
                </p>
              </div>
              {canConfigure && (
                <Button
                  variant={controls.emergency_stop ? "primary" : "danger"}
                  size="sm"
                  className="mt-3 w-full"
                  disabled={busyKey === "controls"}
                  onClick={() =>
                    saveGlobalControls({
                      emergency_stop: !controls.emergency_stop,
                    })
                  }
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  {controls.emergency_stop
                    ? "Clear Emergency Stop"
                    : "Activate Emergency Stop"}
                </Button>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-[12px] border border-rule bg-panel/40 p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-ink">
                  Sandbox vs Production Mode
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  {controls.sandbox_mode
                    ? "Sandbox Dry-Run active — no external billing or real sends"
                    : "Live Production — real API dispatch enabled"}
                </p>
              </div>
              {canConfigure && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3 w-full"
                  disabled={busyKey === "controls"}
                  onClick={() =>
                    saveGlobalControls({ sandbox_mode: !controls.sandbox_mode })
                  }
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Switch to {controls.sandbox_mode ? "Live Mode" : "Sandbox Mode"}
                </Button>
              )}
            </div>

            <div className="flex flex-col justify-between rounded-[12px] border border-rule bg-panel/40 p-3.5">
              <div>
                <p className="text-[12px] font-semibold text-ink">
                  Campaign Approval Workflow
                </p>
                <p className="mt-0.5 text-[11.5px] text-muted">
                  Require Team Lead / Manager approval before bulk sends
                </p>
              </div>
              <label className="mt-3 flex items-center gap-2 text-[12.5px] font-medium text-ink">
                <input
                  type="checkbox"
                  disabled={!canConfigure}
                  checked={controls.require_campaign_approval}
                  onChange={(e) =>
                    setControls((c) => ({
                      ...c,
                      require_campaign_approval: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-accent"
                />
                Require explicit approval
              </label>
            </div>
          </div>

          {/* Row 2: Caps, Attribution & IST Quiet Hours */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-[12px] border border-rule bg-panel/30 p-3">
              <label className="block text-[11.5px] font-medium text-muted">
                Daily Spend Cap (INR)
              </label>
              <input
                type="number"
                min={0}
                disabled={!canConfigure}
                value={controls.daily_spend_limit_inr}
                onChange={(e) =>
                  setControls((c) => ({
                    ...c,
                    daily_spend_limit_inr: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>

            <div className="rounded-[12px] border border-rule bg-panel/30 p-3">
              <label className="block text-[11.5px] font-medium text-muted">
                Fatigue Cap (Hours)
              </label>
              <input
                type="number"
                min={0}
                max={720}
                disabled={!canConfigure}
                value={controls.default_frequency_cap_hours}
                onChange={(e) =>
                  setControls((c) => ({
                    ...c,
                    default_frequency_cap_hours: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>

            <div className="rounded-[12px] border border-rule bg-panel/30 p-3">
              <label className="block text-[11.5px] font-medium text-muted">
                Attribution Window (Days)
              </label>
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
                className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>

            <div className="rounded-[12px] border border-rule bg-panel/30 p-3">
              <label className="block text-[11.5px] font-medium text-muted">
                IST Quiet Hours Start
              </label>
              <input
                type="time"
                disabled={!canConfigure}
                value={controls.quiet_hours_start}
                onChange={(e) =>
                  setControls((c) => ({
                    ...c,
                    quiet_hours_start: e.target.value,
                  }))
                }
                className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>

            <div className="rounded-[12px] border border-rule bg-panel/30 p-3">
              <label className="block text-[11.5px] font-medium text-muted">
                IST Quiet Hours End
              </label>
              <input
                type="time"
                disabled={!canConfigure}
                value={controls.quiet_hours_end}
                onChange={(e) =>
                  setControls((c) => ({
                    ...c,
                    quiet_hours_end: e.target.value,
                  }))
                }
                className="mt-1.5 h-8.5 w-full rounded-[8px] border border-rule bg-surface px-2.5 text-[13px] text-ink tabular-nums"
              />
            </div>
          </div>

          {/* Row 3: KC Branches Management */}
          <div className="rounded-[12px] border border-rule bg-panel/30 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[12px] font-semibold text-ink">
                  KC Store & Showroom Branches
                </p>
                <p className="text-[11.5px] text-muted">
                  Used across Campaign filters, Social calendars, CRM contacts, and Revenue Reports
                </p>
              </div>
              {canConfigure && (
                <div className="flex items-center gap-2">
                  <input
                    value={newBranch}
                    onChange={(e) => setNewBranch(e.target.value)}
                    placeholder="Add showroom / branch..."
                    className="h-8 rounded-[8px] border border-rule bg-surface px-2.5 text-[12px] text-ink outline-none focus:border-accent"
                  />
                  <Button variant="secondary" size="sm" onClick={addBranch}>
                    <Plus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </div>
              )}
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {controls.branches.map((b) => (
                <span
                  key={b}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-rule bg-surface px-2.5 py-1 text-[12px] font-medium text-ink"
                >
                  {b}
                  {canConfigure && (
                    <button
                      type="button"
                      aria-label={`Remove ${b}`}
                      onClick={() => removeBranch(b)}
                      className="text-muted hover:text-crimson"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </SurfaceCard>

      {/* Integration Doctor Diagnostics */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Integration Doctor"
          subtitle="Self-diagnostic checks for tokens, manual fallbacks, permissions, webhook failures, and spend limits"
        />
        <div className="divide-y divide-rule">
          {diagnostics.map((d) => (
            <div
              key={d.id}
              className="flex items-start justify-between gap-3 px-5 py-3 text-[12.5px]"
            >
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

      {/* 19-Adapter Integration Marketplace (API + Manual Mode for ALL) */}
      <SurfaceCard padding="none">
        <SectionHeader
          title="Integration Marketplace"
          subtitle={`${stats.activeTotal} of ${providers.length} integrations active · Supports API/OAuth & Manual Configuration for every provider`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search providers..."
                  className="h-8.5 w-full rounded-[9px] border border-rule bg-surface pl-8 pr-2.5 text-[12px] text-ink outline-none focus:border-accent"
                />
              </div>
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
              <select
                aria-label="Filter provider status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8.5 rounded-[9px] border border-rule bg-surface px-2.5 text-[12px] text-ink"
              >
                <option value="all">All Statuses</option>
                <option value="connected">API Connected</option>
                <option value="manual">Manual Mode</option>
                <option value="unconfigured">Unconfigured</option>
              </select>
            </div>
          }
        />

        <div className="grid grid-cols-1 gap-3.5 p-5 md:grid-cols-2 lg:grid-cols-3">
          {visibleProviders.map((p) => {
            const isManual = p.config?.connection_mode === "manual";
            const summaryLabel =
              String(p.config?.manual_account_label || "") ||
              p.required_fields
                .filter((f) => !f.secret && p.config?.[f.key])
                .map((f) => String(p.config[f.key]))
                .join(" · ");

            return (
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
                      <h3 className="text-[14px] font-semibold text-ink">
                        {p.display_name}
                      </h3>
                    </div>
                    <StatusPill
                      status={p.status}
                      label={
                        isManual && p.status !== "unconfigured"
                          ? "Manual Mode"
                          : p.status.replace(/_/g, " ")
                      }
                    />
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                    {p.description}
                  </p>
                  {summaryLabel && (
                    <p className="mt-2 truncate rounded-[8px] border border-rule bg-surface px-2.5 py-1 text-[11.5px] font-medium text-ink">
                      Active: {summaryLabel}
                    </p>
                  )}
                  {p.last_error && (
                    <p className="mt-2 rounded-[8px] border border-crimson/25 bg-crimson-soft/60 px-2.5 py-1.5 text-[11px] text-crimson">
                      {p.last_error}
                    </p>
                  )}
                  <p className="mt-2 text-[11px] text-subtle">
                    Last verified: {formatIstShort(p.last_tested_at)}
                  </p>
                </div>

                {canConfigure && (
                  <div className="mt-3.5 flex flex-wrap gap-1.5 border-t border-rule pt-3">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openModal(p, "api")}
                    >
                      <KeyRound className="h-3 w-3" />
                      Configure
                    </Button>
                    <Button
                      variant="subtle"
                      size="sm"
                      onClick={() => openModal(p, "manual")}
                    >
                      <Wrench className="h-3 w-3" />
                      Manual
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
                    <Button
                      variant="ghost"
                      size="sm"
                      title="Copy Webhook URL"
                      onClick={() =>
                        copyText(
                          getWebhookUrl(p.provider_key),
                          `${p.display_name} Webhook URL`
                        )
                      }
                    >
                      <Link2 className="h-3 w-3" />
                    </Button>
                    {p.status !== "unconfigured" && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Disconnect"
                        disabled={busyKey === p.provider_key}
                        onClick={() => submitProvider("disconnect", p)}
                      >
                        <Unplug className="h-3 w-3 text-crimson" />
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Configure Provider Modal (Supports API Mode & Manual Mode on ALL 19 Integrations) */}
      {editingProvider && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[18px] border border-rule bg-surface p-5 shadow-elevated">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-ink">
                  Configure {editingProvider.display_name}
                </h3>
                <p className="mt-0.5 text-[12px] text-muted">
                  {editingProvider.docs_note}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditingProvider(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Connection Mode Toggle */}
            <div className="mt-4 grid grid-cols-2 gap-2 rounded-[11px] border border-rule bg-panel/60 p-1">
              <button
                type="button"
                onClick={() => setConnectionMode("api")}
                className={`flex items-center justify-center gap-1.5 rounded-[8px] py-2 text-[12.5px] font-semibold transition-colors ${
                  connectionMode === "api"
                    ? "bg-surface text-ink shadow-sm"
                    : "text-muted hover:text-ink"
                }`}
              >
                <KeyRound className="h-3.5 w-3.5 text-accent" />
                API / OAuth Credentials
              </button>
              <button
                type="button"
                onClick={() => setConnectionMode("manual")}
                className={`flex items-center justify-center gap-1.5 rounded-[8px] py-2 text-[12.5px] font-semibold transition-colors ${
                  connectionMode === "manual"
                    ? "bg-surface text-ink shadow-sm"
                    : "text-muted hover:text-ink"
                }`}
              >
                <Wrench className="h-3.5 w-3.5 text-amber" />
                Manual Configuration
              </button>
            </div>

            {/* Webhook Callback URL */}
            <div className="mt-3.5 rounded-[10px] border border-rule bg-panel/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                  Webhook Callback Endpoint
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    copyText(
                      getWebhookUrl(editingProvider.provider_key),
                      "Webhook URL"
                    )
                  }
                >
                  <Copy className="h-3 w-3" />
                  Copy URL
                </Button>
              </div>
              <p className="mt-1 truncate font-mono text-[11.5px] text-ink">
                {getWebhookUrl(editingProvider.provider_key)}
              </p>
            </div>

            {/* Manual Fields */}
            {connectionMode === "manual" && (
              <div className="mt-4 space-y-3 rounded-[12px] border border-amber/30 bg-amber-soft/25 p-3.5">
                <p className="text-[12px] text-muted">
                  Manual Mode lets you link account identifiers, agency relays, or backup handles immediately while awaiting external API/OAuth approval.
                </p>
                <div>
                  <label className="text-[12px] font-medium text-ink">
                    Manual Account / Sender Label *
                  </label>
                  <input
                    value={manualLabel}
                    onChange={(e) => setManualLabel(e.target.value)}
                    placeholder="e.g. @k.chinnaduraico, +9198400..., care@kchinnadurai.in"
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-surface px-3 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-[12px] font-medium text-ink">
                    Custom Relay / Webhook URL (Optional)
                  </label>
                  <input
                    value={manualEndpoint}
                    onChange={(e) => setManualEndpoint(e.target.value)}
                    placeholder="https://relay.kchinnadurai.in/..."
                    className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-surface px-3 text-[13px] text-ink outline-none focus:border-accent"
                  />
                </div>
                <div>
                  <label className="text-[12px] font-medium text-ink">
                    Manual Operations / Fallback Notes
                  </label>
                  <textarea
                    rows={2}
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="e.g. Manual operator dispatch schedule or DLT agency contact"
                    className="mt-1 w-full rounded-[9px] border border-rule bg-surface p-2.5 text-[12.5px] text-ink outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}

            {/* Provider Specific Fields — Account Identifiers & Credentials */}
            <div className="mt-4 space-y-4">
              {(() => {
                const publicFields = editingProvider.required_fields.filter((f) => !f.secret);
                const secretFields =
                  connectionMode === "manual"
                    ? []
                    : editingProvider.required_fields.filter((f) => f.secret);

                return (
                  <>
                    {publicFields.length > 0 && (
                      <div className="space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                          Account & Endpoint Identifiers
                        </p>
                        {publicFields.map((f) => (
                          <div key={f.key}>
                            <label className="text-[12px] font-medium text-ink">
                              {f.label}
                              {!f.optional && connectionMode === "api" && (
                                <span className="ml-0.5 text-crimson">*</span>
                              )}
                              {(f.optional || connectionMode === "manual") && (
                                <span className="ml-1.5 text-[11px] font-normal text-muted">
                                  (Optional)
                                </span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={fieldValues[f.key] ?? ""}
                              placeholder={f.placeholder || ""}
                              onChange={(e) =>
                                setFieldValues((c) => ({ ...c, [f.key]: e.target.value }))
                              }
                              className="mt-1 h-9 w-full rounded-[9px] border border-rule bg-panel/60 px-3 text-[13px] text-ink outline-none focus:border-accent"
                            />
                            {f.helpText && (
                              <p className="mt-1 text-[11px] text-muted">{f.helpText}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {secretFields.length > 0 && (
                      <div className="space-y-2.5 rounded-[12px] border border-rule bg-panel/30 p-3.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                          API Secrets & Tokens (Encrypted Server-Side)
                        </p>
                        {secretFields.map((f) => {
                          const isShown = Boolean(revealedSecrets[f.key]);
                          return (
                            <div key={f.key}>
                              <label className="text-[12px] font-medium text-ink">
                                {f.label}
                                {!f.optional && <span className="ml-0.5 text-crimson">*</span>}
                                {f.optional && (
                                  <span className="ml-1.5 text-[11px] font-normal text-muted">
                                    (Optional)
                                  </span>
                                )}
                              </label>
                              <div className="relative mt-1">
                                <input
                                  type={isShown ? "text" : "password"}
                                  value={secretValues[f.key] ?? ""}
                                  placeholder={
                                    editingProvider.has_secrets
                                      ? "Saved securely — paste new token to update"
                                      : f.placeholder || ""
                                  }
                                  onChange={(e) =>
                                    setSecretValues((s) => ({
                                      ...s,
                                      [f.key]: e.target.value,
                                    }))
                                  }
                                  className="h-9 w-full rounded-[9px] border border-rule bg-surface pl-3 pr-9 text-[13px] text-ink outline-none focus:border-accent"
                                />
                                <button
                                  type="button"
                                  aria-label={isShown ? `Hide ${f.label}` : `Show ${f.label}`}
                                  onClick={() =>
                                    setRevealedSecrets((r) => ({
                                      ...r,
                                      [f.key]: !r[f.key],
                                    }))
                                  }
                                  className="absolute right-2.5 top-2 text-muted hover:text-ink"
                                >
                                  {isShown ? (
                                    <EyeOff className="h-4 w-4" />
                                  ) : (
                                    <Eye className="h-4 w-4" />
                                  )}
                                </button>
                              </div>
                              {f.helpText && (
                                <p className="mt-1 text-[11px] text-muted">{f.helpText}</p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-rule pt-4">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setEditingProvider(null)}
              >
                Cancel
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={busyKey === editingProvider.provider_key}
                onClick={() => submitProvider("save", undefined, false)}
              >
                <PlugZap className="h-3.5 w-3.5" />
                Save Only
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={busyKey === editingProvider.provider_key}
                onClick={() => submitProvider("save", undefined, true)}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Save & Verify
              </Button>
            </div>
          </div>
        </div>
      )}
    </PageTransition>
  );
}
