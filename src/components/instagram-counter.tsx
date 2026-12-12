"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  Instagram,
  RefreshCw,
  Settings2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { AnimatedNumber, Button, SurfaceCard } from "@/components/ui/primitives";
import { formatIstDateTime, getIstTimeHHMM } from "@/lib/timezone";
import type { InstagramAccountStats } from "@/lib/types";

export function InstagramCounter({
  initialStats,
  canEdit = false,
  variant = "full",
}: {
  initialStats: InstagramAccountStats;
  canEdit?: boolean;
  variant?: "full" | "compact";
}) {
  const { pushToast } = useToast();
  const [stats, setStats] = useState<InstagramAccountStats>(initialStats);
  const [refreshing, setRefreshing] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);

  const [username, setUsername] = useState(initialStats.username || "");
  const [igUserId, setIgUserId] = useState(initialStats.ig_user_id || "");
  const [accessToken, setAccessToken] = useState("");
  const [baselineFollowers, setBaselineFollowers] = useState(
    initialStats.followers_count !== null ? String(initialStats.followers_count) : ""
  );
  const [autoRefresh, setAutoRefresh] = useState(initialStats.auto_refresh !== false);
  const [saving, setSaving] = useState(false);

  const isConfigured = Boolean(
    stats.username || (stats.ig_user_id && stats.has_access_token) || stats.followers_count !== null
  );

  useEffect(() => {
    if (!stats.auto_refresh || !isConfigured) return;

    async function backgroundRefresh() {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch("/api/integrations/instagram?refresh=1");
        if (!res.ok) return;
        const data = (await res.json()) as { stats?: InstagramAccountStats };
        if (data.stats) setStats(data.stats);
      } catch {
        // Silent background retry on next interval
      }
    }

    const warmup = setTimeout(backgroundRefresh, 3_500);
    const id = setInterval(backgroundRefresh, 60_000);
    return () => {
      clearTimeout(warmup);
      clearInterval(id);
    };
  }, [stats.auto_refresh, isConfigured]);

  async function handleManualRefresh() {
    setRefreshing(true);
    try {
      const endpoint = canEdit
        ? fetch("/api/integrations/instagram", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "refresh" }),
          })
        : fetch("/api/integrations/instagram?refresh=1");
      const res = await endpoint;
      const data = (await res.json()) as { stats?: InstagramAccountStats; error?: string };
      if (!res.ok) throw new Error(data.error || "Instagram refresh failed");
      if (data.stats) {
        setStats(data.stats);
        if (data.stats.last_error) {
          pushToast("Instagram returned a notice", {
            description: data.stats.last_error,
            variant: "info",
          });
        } else {
          pushToast("Instagram follower count updated", { variant: "success" });
        }
      }
    } catch (err) {
      pushToast("Refresh failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setRefreshing(false);
    }
  }

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedCount =
        baselineFollowers.trim() !== "" && !Number.isNaN(Number(baselineFollowers))
          ? Math.max(0, Math.round(Number(baselineFollowers)))
          : null;
      const res = await fetch("/api/integrations/instagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim().replace(/^@+/, ""),
          ig_user_id: igUserId.trim(),
          access_token: accessToken.trim() || undefined,
          followers_count: parsedCount,
          auto_refresh: autoRefresh,
        }),
      });
      const data = (await res.json()) as { stats?: InstagramAccountStats; error?: string };
      if (!res.ok) throw new Error(data.error || "Save failed");
      if (data.stats) {
        setStats(data.stats);
        setUsername(data.stats.username || "");
        setIgUserId(data.stats.ig_user_id || "");
        if (data.stats.followers_count !== null) {
          setBaselineFollowers(String(data.stats.followers_count));
        }
        setAccessToken("");
      }
      setConfigOpen(false);
      pushToast("Instagram counter updated", { variant: "success" });
    } catch (err) {
      pushToast("Save failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  const delta =
    stats.followers_count !== null && stats.previous_followers_count !== null
      ? stats.followers_count - stats.previous_followers_count
      : 0;

  const sourceLabel =
    stats.source === "graph_api"
      ? "Graph API Live"
      : stats.source === "public_profile"
        ? "Public Profile Live"
        : stats.source === "manual"
          ? "Verified Baseline"
          : "Not Connected";

  if (variant === "compact") {
    return (
      <SurfaceCard padding="none">
        <div className="flex items-center justify-between border-b border-rule px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-accent-soft text-accent">
              <Instagram className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-ink">Instagram Followers</div>
              <div className="truncate text-[11px] text-muted">
                {stats.username ? `@${stats.username}` : "Connect handle in Content Studio"}
              </div>
            </div>
          </div>
          <Link href="/content" className="text-[12px] font-medium text-accent hover:underline">
            Studio
          </Link>
        </div>

        <div className="flex items-end justify-between gap-3 p-4">
          <div>
            <div className="text-[28px] font-semibold leading-none tracking-[-0.02em] text-ink tabular-nums">
              {stats.followers_count !== null ? (
                <AnimatedNumber value={stats.followers_count} />
              ) : (
                "—"
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1 rounded-[6px] bg-panel px-1.5 py-0.5 font-medium text-ink-2">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    stats.source === "graph_api" || stats.source === "public_profile"
                      ? "bg-emerald"
                      : stats.source === "manual"
                        ? "bg-amber"
                        : "bg-muted"
                  }`}
                />
                {sourceLabel}
              </span>
              {delta !== 0 && (
                <span
                  className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
                    delta > 0 ? "text-emerald" : "text-crimson"
                  }`}
                >
                  {delta > 0 ? (
                    <TrendingUp className="h-3 w-3" />
                  ) : (
                    <TrendingDown className="h-3 w-3" />
                  )}
                  {delta > 0 ? `+${delta}` : delta}
                </span>
              )}
            </div>
          </div>

          <Button
            size="sm"
            variant="secondary"
            onClick={handleManualRefresh}
            disabled={refreshing || !isConfigured}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-accent" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </SurfaceCard>
    );
  }

  return (
    <>
      <SurfaceCard padding="md" className="border-rule">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            {stats.profile_picture_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={stats.profile_picture_url}
                alt={stats.display_name || "Instagram"}
                className="h-12 w-12 shrink-0 rounded-[12px] border border-rule object-cover"
              />
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[12px] bg-accent-soft text-accent">
                <Instagram className="h-6 w-6" />
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-ink">
                  {stats.username ? `@${stats.username}` : stats.display_name}
                </span>
                <span className="inline-flex items-center gap-1 rounded-[6px] bg-panel px-2 py-0.5 text-[11px] font-medium text-ink-2">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      stats.source === "graph_api" || stats.source === "public_profile"
                        ? "bg-emerald"
                        : stats.source === "manual"
                          ? "bg-amber"
                          : "bg-muted"
                    }`}
                  />
                  {sourceLabel}
                </span>
                {stats.auto_refresh && isConfigured && (
                  <span className="rounded-[6px] bg-emerald-soft px-2 py-0.5 text-[11px] font-medium text-emerald">
                    Auto-refresh 60s
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-baseline gap-4">
                <div className="flex items-baseline gap-2">
                  <span className="text-[28px] font-semibold tracking-[-0.02em] text-ink tabular-nums">
                    {stats.followers_count !== null ? (
                      <AnimatedNumber value={stats.followers_count} />
                    ) : (
                      "—"
                    )}
                  </span>
                  <span className="text-[12px] font-medium text-muted">followers</span>
                  {delta !== 0 && (
                    <span
                      className={`inline-flex items-center gap-0.5 rounded-[6px] px-1.5 py-0.5 text-[11.5px] font-semibold tabular-nums ${
                        delta > 0
                          ? "bg-emerald-soft text-emerald"
                          : "bg-crimson-soft text-crimson"
                      }`}
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </span>
                  )}
                </div>

                {stats.follows_count !== null && (
                  <span className="text-[12.5px] text-muted tabular-nums">
                    <strong className="font-semibold text-ink">
                      {stats.follows_count.toLocaleString("en-IN")}
                    </strong>{" "}
                    following
                  </span>
                )}

                {stats.media_count !== null && (
                  <span className="text-[12.5px] text-muted tabular-nums">
                    <strong className="font-semibold text-ink">
                      {stats.media_count.toLocaleString("en-IN")}
                    </strong>{" "}
                    posts
                  </span>
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] text-muted">
                <span>
                  {stats.last_synced_at
                    ? `Updated ${formatIstDateTime(stats.last_synced_at)}`
                    : "Connect your Instagram Business handle or Meta Graph API token to track growth live."}
                </span>
                {stats.last_error && (
                  <span
                    className="inline-flex items-center gap-1 text-amber"
                    title={stats.last_error}
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate max-w-[340px]">{stats.last_error}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={handleManualRefresh}
              disabled={refreshing || !isConfigured}
              title={
                stats.last_synced_at
                  ? `Last synced ${getIstTimeHHMM(new Date(stats.last_synced_at))} IST`
                  : undefined
              }
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin text-accent" : ""}`} />
              <span>{refreshing ? "Refreshing…" : "Live Refresh"}</span>
            </Button>

            {canEdit && (
              <Button variant="primary" size="sm" onClick={() => setConfigOpen(true)}>
                <Settings2 className="h-3.5 w-3.5" />
                <span>{isConfigured ? "Edit Account" : "Connect Instagram"}</span>
              </Button>
            )}
          </div>
        </div>
      </SurfaceCard>

      <Dialog.Root open={configOpen} onOpenChange={setConfigOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-24px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[20px] border border-rule bg-surface p-5 text-ink shadow-modal animate-kc-pop-in">
            <div className="flex items-center justify-between">
              <Dialog.Title className="flex items-center gap-2 text-[16px] font-semibold">
                <Users className="h-4 w-4 text-accent" />
                Instagram Live Counter Setup
              </Dialog.Title>
              <Dialog.Close className="rounded-[8px] p-1 text-muted hover:bg-panel hover:text-ink">
                <X className="h-4 w-4" />
              </Dialog.Close>
            </div>
            <p className="mt-1 text-[12px] text-muted">
              For guaranteed live sync without rate limits, enter your Meta Instagram Graph Business User ID &amp; Access Token, or start with your public @username.
            </p>

            <form onSubmit={saveConfig} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Instagram Username (@handle)
                </label>
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="k.chinnaduraico"
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    IG Business User ID (Optional)
                  </label>
                  <input
                    value={igUserId}
                    onChange={(e) => setIgUserId(e.target.value)}
                    placeholder="178414..."
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-medium text-ink">
                    Baseline Followers (Optional)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={baselineFollowers}
                    onChange={(e) => setBaselineFollowers(e.target.value)}
                    placeholder="e.g. 24500"
                    className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-medium text-ink">
                  Meta Graph Access Token {stats.has_access_token ? "(Saved)" : "(Optional)"}
                </label>
                <input
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder={stats.has_access_token ? "••••••••••••••••" : "EAAG..."}
                  className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[13px]"
                />
              </div>

              <label className="flex items-center gap-2 rounded-[10px] bg-panel/60 px-3 py-2 text-[12.5px]">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                />
                <span>Auto-refresh follower count every 60 seconds while open</span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setConfigOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? "Connecting…" : "Save & Fetch Live"}
                </Button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
