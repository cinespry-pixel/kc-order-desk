"use client";

import React, { useEffect, useState } from "react";
import { Activity, CheckCircle2, Lock, RefreshCw, XCircle } from "lucide-react";

interface HealthSnapshot {
  timestamp: string;
  shopify: {
    connected: boolean;
    shop_domain: string | null;
    api_version: string | null;
    last_sync_at: string | null;
    last_health_status: string;
  };
  indiapost: {
    configured: boolean;
    environment: string;
    base_url: string;
    custom_id: string | null;
    contract_id: string | null;
    source_office_id: string | null;
    total_shipments_booked: number;
  };
  operations: {
    active_locks_count: number;
    failed_shopify_retries_count: number;
    staff_accounts_count: number;
    active_staff_count: number;
  };
}

export default function SystemHealthPage() {
  const [data, setData] = useState<HealthSnapshot | null>(null);

  async function load() {
    const res = await fetch("/api/ops/health", { cache: "no-store" });
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-ink">System Health</h2>
          <p className="text-xs text-subtle">
            Real-time status for Shopify sync, India Post API, locks, and retry queue
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-xl border border-rule bg-surface p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Shopify Admin API</span>
            {data?.shopify.connected ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <XCircle className="h-5 w-5 text-amber-500" />
            )}
          </div>
          <div className="text-xs text-muted space-y-1">
            <div>Domain: {data?.shopify.shop_domain || "Not configured"}</div>
            <div>API Version: {data?.shopify.api_version || "—"}</div>
            <div>Last Sync: {data?.shopify.last_sync_at || "Never"}</div>
          </div>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">India Post API</span>
            {data?.indiapost.configured ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <XCircle className="h-5 w-5 text-amber-500" />
            )}
          </div>
          <div className="text-xs text-muted space-y-1">
            <div>Env: {data?.indiapost.environment || "—"}</div>
            <div>Customer ID: {data?.indiapost.custom_id || "—"}</div>
            <div>Contract ID: {data?.indiapost.contract_id || "—"}</div>
            <div>Booked Shipments: {data?.indiapost.total_shipments_booked ?? 0}</div>
          </div>
        </div>

        <div className="rounded-xl border border-rule bg-surface p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-ink">Operations &amp; Locks</span>
            <Activity className="h-5 w-5 text-[#F80088]" />
          </div>
          <div className="text-xs text-muted space-y-1">
            <div className="flex items-center gap-1">
              <Lock className="h-3 w-3" /> Active Order Locks:{" "}
              <strong>{data?.operations.active_locks_count ?? 0}</strong>
            </div>
            <div>
              Failed Shopify Retries:{" "}
              <strong>{data?.operations.failed_shopify_retries_count ?? 0}</strong>
            </div>
            <div>
              Active Staff Accounts:{" "}
              <strong>
                {data?.operations.active_staff_count ?? 0} /{" "}
                {data?.operations.staff_accounts_count ?? 0}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
