"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  History,
  KeyRound,
  Plug,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { ReadOnlyBanner } from "@/components/read-only-banner";
import { useToast } from "@/components/toast-provider";
import { formatIstDateTime } from "@/lib/timezone";
import type { ShopifyStore, SyncLog, UserRole, WebhookEvent } from "@/lib/types";

const REQUIRED_SHOPIFY_SCOPES = [
  "read_orders",
  "read_all_orders",
  "read_products",
  "read_customers",
  "read_assigned_fulfillment_orders",
  "write_assigned_fulfillment_orders",
  "read_merchant_managed_fulfillment_orders",
  "write_merchant_managed_fulfillment_orders",
];

type AuthTab = "client_credentials" | "oauth" | "direct_token";

export function ShopifyIntegrationView({
  initialStore,
  initialSyncLogs,
  initialWebhooks,
  userRole,
  isDevFixture = false,
}: {
  initialStore: ShopifyStore | null;
  initialSyncLogs: SyncLog[];
  initialWebhooks: WebhookEvent[];
  userRole: UserRole;
  isDevFixture?: boolean;
}) {
  const { pushToast } = useToast();
  const [storeName, setStoreName] = useState(
    initialStore?.store_name || "K. Chinnadurai & Co."
  );
  const [shopDomain, setShopDomain] = useState(initialStore?.shop_domain || "");
  const [apiVersion, setApiVersion] = useState(initialStore?.api_version || "2026-01");
  const [authMode, setAuthMode] = useState<AuthTab>(
    initialStore?.auth_mode || "client_credentials"
  );
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [adminToken, setAdminToken] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");

  const [hasAdminToken, setHasAdminToken] = useState(
    Boolean(initialStore?.has_admin_token)
  );
  const [hasClientId, setHasClientId] = useState(Boolean(initialStore?.has_client_id));
  const [hasClientSecret, setHasClientSecret] = useState(
    Boolean(initialStore?.has_client_secret)
  );
  const [syncAllPrevious, setSyncAllPrevious] = useState(true);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(
    initialStore?.last_sync_at || null
  );
  const [lastCursor, setLastCursor] = useState<string | null>(
    initialStore?.last_order_cursor || null
  );
  const [syncLogs, setSyncLogs] = useState(initialSyncLogs);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [appOrigin, setAppOrigin] = useState("https://kc-order-desk.vercel.app");

  const isLead = userRole === "team_lead";

  useEffect(() => {
    setAppOrigin(window.location.origin);
    const params = new URLSearchParams(window.location.search);
    const oauthState = params.get("oauth");
    if (oauthState === "connected") {
      setHasAdminToken(true);
      pushToast("Shopify OAuth App Installed & Connected", {
        description: "Click 'Sync All Previous Orders' or run an incremental sync now.",
        variant: "success",
      });
      window.history.replaceState({}, "", "/integrations/shopify");
    } else if (oauthState === "error") {
      pushToast("Shopify OAuth Failed", {
        description: params.get("reason") || "Could not complete Shopify authorization",
        variant: "error",
      });
      window.history.replaceState({}, "", "/integrations/shopify");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function refresh() {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const data = (await res.json()) as {
        syncLogs: SyncLog[];
        shopifyStore: ShopifyStore | null;
      };
      setSyncLogs(data.syncLogs);
      if (data.shopifyStore) {
        setLastSyncAt(data.shopifyStore.last_sync_at);
        setLastCursor(data.shopifyStore.last_order_cursor);
        setHasAdminToken(Boolean(data.shopifyStore.has_admin_token));
        setHasClientId(Boolean(data.shopifyStore.has_client_id));
        setHasClientSecret(Boolean(data.shopifyStore.has_client_secret));
      }
    }
  }

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      pushToast("Copy failed", { variant: "info" });
    }
  }

  async function saveStoreConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/integrations/shopify/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_name: storeName,
          shop_domain: shopDomain,
          api_version: apiVersion,
          auth_mode: authMode,
          client_id: clientId || undefined,
          client_secret: clientSecret || undefined,
          admin_token: adminToken || undefined,
          webhook_secret: webhookSecret || undefined,
          sync_all_previous: authMode === "oauth" ? false : syncAllPrevious,
        }),
      });
      const data = (await res.json()) as {
        store?: ShopifyStore;
        syncResult?: { upserted: number; mode: string; message: string } | null;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Save failed");

      if (data.store?.has_admin_token) setHasAdminToken(true);
      if (data.store?.has_client_id) setHasClientId(true);
      if (data.store?.has_client_secret) setHasClientSecret(true);
      if (data.store?.shop_domain) setShopDomain(data.store.shop_domain);
      setClientId("");
      setClientSecret("");
      setAdminToken("");
      setWebhookSecret("");

      if (authMode === "oauth") {
        pushToast("App Client Credentials Saved", {
          description: "Now click 'Install via Shopify OAuth' below to authorize your store.",
          variant: "success",
        });
      } else if (data.syncResult) {
        pushToast(
          data.syncResult.mode === "live"
            ? `Saved & synced ${data.syncResult.upserted} previous orders`
            : "Shopify credentials saved",
          {
            description: data.syncResult.message,
            variant: data.syncResult.mode === "live" ? "success" : "info",
          }
        );
      } else {
        pushToast("Shopify credentials saved server-side", { variant: "success" });
      }
      await refresh();
    } catch (err) {
      pushToast("Shopify configuration error", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    try {
      const res = await fetch("/api/integrations/shopify/test", { method: "POST" });
      const data = (await res.json()) as { connected: boolean; message?: string; error?: string };
      pushToast(data.connected ? "Shopify Connected" : "Connection Check", {
        description: data.message || data.error,
        variant: data.connected ? "success" : "info",
      });
      await refresh();
    } finally {
      setTesting(false);
    }
  }

  async function triggerSync(syncType: "initial" | "incremental" | "manual" | "webhook_recovery") {
    setSyncing(true);
    try {
      const res = await fetch("/api/integrations/shopify/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sync_type: syncType }),
      });
      const data = (await res.json()) as { message?: string; mode?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Sync failed");
      pushToast(
        syncType === "initial"
          ? "Full historical sync finished"
          : `Shopify ${syncType} sync finished`,
        {
          description: data.message,
          variant: data.mode === "live" ? "success" : "info",
        }
      );
      await refresh();
    } catch (err) {
      pushToast("Sync failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSyncing(false);
    }
  }

  const scopesString = REQUIRED_SHOPIFY_SCOPES.join(",");
  const redirectUrl = `${appOrigin}/api/integrations/shopify/oauth/callback`;
  const webhookUrl = `${appOrigin}/api/integrations/shopify/webhook`;

  return (
    <div className="space-y-5 animate-kc-fade-up">
      <ReadOnlyBanner userRole={userRole} isDevFixture={isDevFixture} />

      <div className="flex flex-col gap-3 border-b border-rule pb-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="editorial-label">
            Shopify Dev Dashboard App · Client Credentials, OAuth &amp; GraphQL Sync
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Shopify Integration</h1>
        </div>
        {isLead && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={testing}
              onClick={testConnection}
              className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-surface px-3 text-[12px] font-medium transition-colors hover:border-accent hover:bg-panel"
            >
              <Plug className="h-3.5 w-3.5" />
              <span>{testing ? "Testing…" : "Test Connection"}</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => triggerSync("incremental")}
              className="inline-flex h-8 items-center gap-1.5 border border-rule-strong bg-panel px-3 text-[12px] font-medium hover:bg-panel-hover"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
              <span>Incremental Sync</span>
            </button>
            <button
              type="button"
              disabled={syncing}
              onClick={() => triggerSync("initial")}
              className="inline-flex h-8 items-center gap-1.5 bg-accent px-3 text-[12px] font-medium text-accent-ink transition-opacity hover:opacity-95"
            >
              <History className="h-3.5 w-3.5" />
              <span>{syncing ? "Syncing…" : "Sync All Previous Orders"}</span>
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Manual / Shopify Dev App Credentials Form */}
        <form
          onSubmit={saveStoreConfig}
          className="border border-rule bg-surface p-4 space-y-3.5 lg:col-span-6"
        >
          <div className="flex items-center justify-between border-b border-rule pb-2.5">
            <div>
              <div className="editorial-label">Shopify App Setup &amp; Authentication</div>
              <h2 className="text-[14px] font-semibold">Shopify Admin API Credentials</h2>
            </div>
            <span
              className={`font-mono text-[10px] uppercase px-2 py-0.5 border ${
                hasAdminToken
                  ? "border-emerald/40 bg-emerald-soft text-emerald"
                  : hasClientId && hasClientSecret
                    ? "border-steel/40 bg-steel-soft text-steel"
                    : "border-amber/40 bg-amber-soft text-amber"
              }`}
            >
              {hasAdminToken
                ? "Connected Token"
                : hasClientId && hasClientSecret
                  ? "Credentials Saved"
                  : "Not Configured"}
            </span>
          </div>

          {/* Auth Method Selector */}
          <div className="grid grid-cols-3 border border-rule-strong bg-canvas p-0.5">
            {(
              [
                { key: "client_credentials", label: "Dev App (Auto 24h)" },
                { key: "oauth", label: "Dev App (OAuth)" },
                { key: "direct_token", label: "Direct Token" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                disabled={!isLead}
                onClick={() => setAuthMode(tab.key)}
                className={`py-1.5 font-mono text-[10px] uppercase transition-colors ${
                  authMode === tab.key
                    ? "bg-accent text-accent-ink font-semibold"
                    : "text-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="editorial-label block mb-1">Store Display Name *</label>
              <input
                required
                disabled={!isLead}
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 text-[13px] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">MyShopify Domain *</label>
              <input
                required
                disabled={!isLead}
                value={shopDomain}
                onChange={(e) => setShopDomain(e.target.value)}
                placeholder="kchinnadurai.myshopify.com"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
          </div>

          {authMode !== "direct_token" ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="editorial-label block mb-1">
                  App Client ID {hasClientId ? "(Saved — enter to update)" : "*"}
                </label>
                <input
                  required={!hasClientId}
                  disabled={!isLead}
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder={hasClientId ? "••••••••••••••••" : "32-char Client ID"}
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
                />
              </div>
              <div>
                <label className="editorial-label block mb-1">
                  App Client Secret {hasClientSecret ? "(Saved — enter to rotate)" : "*"}
                </label>
                <input
                  type="password"
                  required={!hasClientSecret}
                  disabled={!isLead}
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={hasClientSecret ? "••••••••••••••••" : "shpss_…"}
                  className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="editorial-label block mb-1">
                Admin API Access Token {hasAdminToken ? "(Saved — enter to rotate)" : "*"}
              </label>
              <input
                type="password"
                required={!hasAdminToken}
                disabled={!isLead}
                value={adminToken}
                onChange={(e) => setAdminToken(e.target.value)}
                placeholder={hasAdminToken ? "••••••••••••••••" : "shpat_…"}
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="editorial-label block mb-1">Admin API Version</label>
              <input
                required
                disabled={!isLead}
                value={apiVersion}
                onChange={(e) => setApiVersion(e.target.value)}
                placeholder="2026-01"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
            <div>
              <label className="editorial-label block mb-1">
                Webhook Secret (Optional if Client Secret set)
              </label>
              <input
                type="password"
                disabled={!isLead}
                value={webhookSecret}
                onChange={(e) => setWebhookSecret(e.target.value)}
                placeholder="HMAC secret or uses Client Secret"
                className="h-9 w-full border border-rule-strong bg-canvas px-2.5 font-mono text-[12px] disabled:opacity-60"
              />
            </div>
          </div>

          {isLead && authMode !== "oauth" && (
            <label className="flex items-center gap-2 border border-rule bg-panel px-2.5 py-2 text-[12px]">
              <input
                type="checkbox"
                checked={syncAllPrevious}
                onChange={(e) => setSyncAllPrevious(e.target.checked)}
              />
              <span>
                Automatically sync <strong>all previous orders</strong> from this Shopify website
                right after saving
              </span>
            </label>
          )}

          {isLead && (
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="h-9 bg-accent px-4 text-[12px] font-medium text-accent-ink transition-opacity hover:opacity-95 disabled:opacity-50"
              >
                {saving
                  ? "Connecting…"
                  : authMode === "oauth"
                    ? "Save Credentials (Step 1)"
                    : syncAllPrevious
                      ? "Save & Sync All Previous Orders"
                      : "Save Store Credentials"}
              </button>

              {authMode === "oauth" && (
                <a
                  href={`/api/integrations/shopify/oauth/start${
                    shopDomain ? `?shop=${encodeURIComponent(shopDomain)}` : ""
                  }`}
                  className="inline-flex h-9 items-center gap-1.5 border border-accent bg-accent-soft px-4 text-[12px] font-semibold text-accent hover:bg-accent hover:text-accent-ink transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Install via Shopify OAuth (Step 2)</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
          )}
        </form>

        {/* Copyable Shopify Dev Dashboard Blueprint + Webhook Card */}
        <div className="border border-rule bg-surface p-4 space-y-3 lg:col-span-6">
          <div className="border-b border-rule pb-2.5">
            <div className="editorial-label">Shopify Dev Dashboard (dev.shopify.com)</div>
            <h2 className="text-[14px] font-semibold">App URLs, Scopes &amp; Webhooks</h2>
          </div>

          <div className="space-y-2.5 text-[12px]">
            {[
              { key: "app", label: "App URL", value: appOrigin },
              { key: "redirect", label: "Allowed Redirect URL", value: redirectUrl },
              { key: "webhook", label: "Webhook Endpoint", value: webhookUrl },
              { key: "scopes", label: "Required Access Scopes", value: scopesString },
            ].map((item) => (
              <div key={item.key} className="border border-rule bg-canvas p-2">
                <div className="flex items-center justify-between">
                  <span className="editorial-label">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => copyValue(item.key, item.value)}
                    className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-accent hover:underline"
                  >
                    {copiedField === item.key ? (
                      <>
                        <Check className="h-3 w-3" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-ink">{item.value}</div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-rule pt-2.5 text-[12px]">
            <div className="flex items-center justify-between">
              <span className="text-muted">Signature Check</span>
              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald">
                <ShieldCheck className="h-3.5 w-3.5" /> HMAC-SHA256 Timing-Safe
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Last Synced Cursor</span>
              <span className="font-mono text-[11px] text-ink truncate max-w-[200px]">
                {lastCursor || "Initial full sync pending"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Last Sync Timestamp</span>
              <span className="font-mono text-[11px]">{formatIstDateTime(lastSyncAt)}</span>
            </div>
          </div>

          <div className="border-t border-rule pt-2">
            <div className="editorial-label mb-1">
              Recent Webhook Events ({initialWebhooks.length})
            </div>
            {initialWebhooks.length > 0 ? (
              initialWebhooks.slice(0, 3).map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between py-1 font-mono text-[11px]"
                >
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3 text-emerald" />
                    {w.topic}
                  </span>
                  <span className="text-muted">{formatIstDateTime(w.received_at)}</span>
                </div>
              ))
            ) : (
              <p className="py-1.5 text-[12px] text-muted">
                No webhook events recorded yet.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Sync History */}
      <section className="border border-rule bg-surface">
        <div className="border-b border-rule bg-panel px-4 py-2.5">
          <div className="editorial-label">Synchronization Ledger</div>
          <h2 className="text-[14px] font-semibold">Sync History &amp; Error Logs</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-rule-strong bg-panel font-mono text-[10px] uppercase text-muted">
                <th className="px-3 py-2">Started (IST)</th>
                <th className="px-3 py-2">Sync Type</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Fetched</th>
                <th className="px-3 py-2 text-right">Upserted</th>
                <th className="px-3 py-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {syncLogs.map((s) => (
                <tr key={s.id} className="hover:bg-panel/50">
                  <td className="ledger-cell font-mono text-[11px] text-muted">
                    {formatIstDateTime(s.started_at)}
                  </td>
                  <td className="ledger-cell font-mono text-[11px] uppercase">{s.sync_type}</td>
                  <td className="ledger-cell font-mono text-[11px]">{s.status}</td>
                  <td className="ledger-cell text-right font-mono tabular-nums">
                    {s.orders_fetched}
                  </td>
                  <td className="ledger-cell text-right font-mono tabular-nums">
                    {s.orders_upserted}
                  </td>
                  <td className="ledger-cell font-mono text-[11px] text-muted">
                    {s.error_details ? JSON.stringify(s.error_details) : "OK"}
                  </td>
                </tr>
              ))}
              {syncLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-[12px] text-muted">
                    No sync runs recorded yet. Enter your store credentials and click &ldquo;Save &amp; Sync All Previous Orders&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
