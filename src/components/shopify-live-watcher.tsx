"use client";

import React, { useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { getIstTimeHHMM } from "@/lib/timezone";

export function ShopifyLiveWatcher({
  onOrdersChanged,
  intervalMs = 45_000,
  showBadge = true,
}: {
  onOrdersChanged?: (upsertedCount: number) => void;
  intervalMs?: number;
  showBadge?: boolean;
}) {
  const [status, setStatus] = useState<
    "idle" | "live" | "syncing" | "paused" | "unconfigured"
  >("idle");
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const callbackRef = useRef(onOrdersChanged);
  callbackRef.current = onOrdersChanged;

  useEffect(() => {
    let cancelled = false;

    async function runCheck() {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;

      setStatus((prev) => (prev === "unconfigured" ? prev : "syncing"));
      try {
        const res = await fetch("/api/integrations/shopify/live-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!res.ok || cancelled) {
          setStatus((prev) => (prev === "syncing" ? "idle" : prev));
          return;
        }
        const data = (await res.json()) as {
          triggered: boolean;
          skippedReason?: string;
          upserted: number;
          last_sync_at: string | null;
          auto_live_sync: boolean;
        };

        if (cancelled) return;
        if (data.last_sync_at) setLastSyncAt(data.last_sync_at);

        if (data.skippedReason === "unconfigured") {
          setStatus("unconfigured");
        } else if (!data.auto_live_sync || data.skippedReason === "auto_live_sync_disabled") {
          setStatus("paused");
        } else {
          setStatus("live");
        }

        if (data.triggered && data.upserted > 0) {
          callbackRef.current?.(data.upserted);
        }
      } catch {
        if (!cancelled) setStatus("idle");
      }
    }

    const warmupTimer = setTimeout(runCheck, 2_500);
    const interval = setInterval(runCheck, Math.max(15_000, intervalMs));

    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      ? supabase
          .channel("kc-shopify-live-orders")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "orders" },
            () => {
              if (!cancelled) {
                setLastSyncAt(new Date().toISOString());
                setStatus("live");
                callbackRef.current?.(0);
              }
            }
          )
          .subscribe()
      : null;

    return () => {
      cancelled = true;
      clearTimeout(warmupTimer);
      clearInterval(interval);
      if (supabase && channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [intervalMs]);

  if (!showBadge || status === "unconfigured") return null;

  const isSyncing = status === "syncing";
  const isPaused = status === "paused";

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[8px] border border-rule bg-surface px-2.5 py-1 text-[11px] font-medium text-muted"
      title={
        lastSyncAt
          ? `Shopify Auto Live Sync · Last synced ${getIstTimeHHMM(new Date(lastSyncAt))} IST`
          : "Shopify Auto Live Sync active"
      }
    >
      {isSyncing ? (
        <RefreshCw className="h-3 w-3 animate-spin text-accent" />
      ) : (
        <span
          className={`h-1.5 w-1.5 rounded-full ${
            isPaused
              ? "bg-muted"
              : status === "live"
                ? "bg-emerald"
                : "bg-accent"
          }`}
        />
      )}
      <span className="text-ink-2">
        {isPaused ? "Auto Sync Paused" : isSyncing ? "Syncing Shopify…" : "Live Sync"}
      </span>
      {lastSyncAt && !isSyncing && (
        <span className="hidden text-muted sm:inline tabular-nums">
          · {getIstTimeHHMM(new Date(lastSyncAt))}
        </span>
      )}
    </span>
  );
}
