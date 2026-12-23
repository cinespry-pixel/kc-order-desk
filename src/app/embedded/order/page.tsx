"use client";

import React, { useEffect, useState } from "react";
import { Truck, Lock, RefreshCw } from "lucide-react";
import {
  EXCEPTION_STATUSES,
  MAIN_PIPELINE_ORDER,
  WORKFLOW_MAP,
  type OpsProcessingStatus,
} from "@/lib/ops-workflow";

/**
 * Embedded Shopify Admin Order Action View.
 * Loaded inside Shopify Admin via App Bridge / Admin Action link (?order_id=...).
 * Shares the EXACT same /api/ops/* and /api/integrations/indiapost/* backend APIs
 * and attributes every action to the authenticated staff member with platform='shopify_admin'.
 */
export default function EmbeddedOrderDispatchPage() {
  const [orderId, setOrderId] = useState("");
  const [status, setStatus] = useState<OpsProcessingStatus>("new_order");
  const [note, setNote] = useState("");
  const [lockMsg, setLockMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const id = sp.get("order_id") || sp.get("id") || "";
    setOrderId(id);
    if (!id) return;

    fetch(`/api/ops/orders/${encodeURIComponent(id)}/lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform: "shopify_admin" }),
    })
      .then(async (r) => {
        if (r.status === 423) {
          const d = await r.json().catch(() => ({}));
          setLockMsg(d.error || "Currently being processed by another staff member.");
        }
      })
      .catch(() => {});

    fetch(`/api/ops/orders/${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ops?.processing_status) setStatus(d.ops.processing_status);
      })
      .catch(() => {});
  }, []);

  async function saveStatus(next: OpsProcessingStatus) {
    if (!orderId) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/ops/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "status",
          status: next,
          note: note || undefined,
          platform: "shopify_admin",
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Update failed");
      setStatus(next);
      setNote("");
      setFeedback(`Updated to ${WORKFLOW_MAP[next].label} (synced with KC Workspace).`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] p-4 text-slate-900">
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-5 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F80088] text-xs font-extrabold text-white">
              KC
            </div>
            <div>
              <h1 className="text-sm font-bold">KC Dispatch (Shopify Admin)</h1>
              <p className="text-[11px] text-slate-500">Order ID: {orderId || "Not provided"}</p>
            </div>
          </div>
          <span className="rounded-full bg-pink-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#F80088]">
            {WORKFLOW_MAP[status]?.label}
          </span>
        </div>

        {lockMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            <Lock className="h-4 w-4 shrink-0" />
            {lockMsg}
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            Internal Processing Status
          </label>
          <select
            value={status}
            disabled={loading || Boolean(lockMsg)}
            onChange={(e) => saveStatus(e.target.value as OpsProcessingStatus)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
          >
            {MAIN_PIPELINE_ORDER.map((s) => (
              <option key={s} value={s}>
                {WORKFLOW_MAP[s].label}
              </option>
            ))}
            {EXCEPTION_STATUSES.map((s) => (
              <option key={s} value={s}>
                {WORKFLOW_MAP[s].label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700">
            Internal Note (optional)
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add note recorded in immutable audit log..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
        </div>

        <div className="flex gap-2">
          <button
            disabled={loading || Boolean(lockMsg)}
            onClick={() => saveStatus(status)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-2 text-xs font-semibold text-white hover:bg-[#d80076] disabled:opacity-50"
          >
            {loading ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : null}
            Save &amp; Sync Status
          </button>
          <a
            href="/integrations/indiapost"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Truck className="h-3.5 w-3.5 text-[#F80088]" /> Book India Post
          </a>
        </div>

        {feedback && (
          <div className="rounded-lg bg-slate-100 px-3 py-2 text-xs text-slate-700">
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
}
