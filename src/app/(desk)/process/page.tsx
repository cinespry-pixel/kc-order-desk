"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  Package,
  SkipForward,
  Truck,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import { WORKFLOW_MAP, type OpsProcessingStatus } from "@/lib/ops-workflow";

interface ProcessOrderItem {
  id: string;
  product_title: string;
  variant_title: string | null;
  sku: string | null;
  quantity: number;
  image_url: string | null;
}

interface ProcessOrder {
  id: string;
  shopify_order_number: string;
  customer_name: string;
  customer_phone: string | null;
  total_amount: number;
  shopify_payment_status: string;
  shopify_fulfillment_status: string;
  processing_status: OpsProcessingStatus;
  tracking_number: string | null;
  packed_item_ids: string[];
  customization_verified: boolean;
  shipping_address?: {
    address1?: string;
    address2?: string;
    city?: string;
    province?: string;
    zip?: string;
  };
  items?: ProcessOrderItem[];
  warnings: Array<{ code: string; severity: string; message: string }>;
  lock: { staff_id: string; staff_name: string } | null;
}

export default function ProcessOrdersPage() {
  const { pushToast } = useToast();
  const [queue, setQueue] = useState<ProcessOrder[]>([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ops/orders?status=unfulfilled&pageSize=100", {
        cache: "no-store",
      });
      const d = await res.json();
      setQueue(d.items || []);
      setIdx(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  const current = queue[idx] || null;

  const getPrimaryAction = (
    o: ProcessOrder
  ): { label: string; nextStatus?: OpsProcessingStatus; href?: string; tone: string } => {
    const hasCritical = o.warnings.some((w) => w.severity === "error");
    if (hasCritical && o.processing_status === "new_order") {
      return { label: "Resolve Issue", href: "/orders/attention", tone: "bg-rose-600 hover:bg-rose-700" };
    }
    switch (o.processing_status) {
      case "new_order":
      case "verification":
        return { label: "Verify Order", nextStatus: "ready_to_pack", tone: "bg-[#F80088] hover:bg-[#d80076]" };
      case "ready_to_pack":
      case "packing":
        return { label: "Complete Packing", nextStatus: "ready_to_dispatch", tone: "bg-violet-600 hover:bg-violet-700" };
      case "packed":
      case "ready_to_dispatch":
        return { label: "Book & Print Label", href: `/integrations/indiapost`, tone: "bg-[#F80088] hover:bg-[#d80076]" };
      case "indiapost_booked":
        return { label: "Confirm Dispatch", href: "/shipments/dispatch-station", tone: "bg-emerald-600 hover:bg-emerald-700" };
      default:
        return { label: "Verify Order", nextStatus: "ready_to_pack", tone: "bg-[#F80088] hover:bg-[#d80076]" };
    }
  };

  async function runPrimaryAction() {
    if (!current) return;
    const action = getPrimaryAction(current);
    if (!action.nextStatus) return;

    setBusy(true);
    try {
      // Acquire lock intentionally only when starting processing action
      const lockRes = await fetch(`/api/ops/orders/${current.id}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ platform: "kc_workspace" }),
      });
      if (lockRes.status === 423) {
        const ld = await lockRes.json().catch(() => ({}));
        throw new Error(ld.error || "Locked by another staff member.");
      }

      const res = await fetch(`/api/ops/orders/${current.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "status",
          status: action.nextStatus,
          order_number: current.shopify_order_number,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Action failed");

      await fetch(`/api/ops/orders/${current.id}`, { method: "GET" }).catch(() => {});
      await fetch(`/api/ops/orders/${current.id}/lock`, { method: "DELETE" }).catch(() => {});

      pushToast(`${current.shopify_order_number} → ${WORKFLOW_MAP[action.nextStatus].label}`, {
        variant: "success",
      });

      // Auto-advance to next eligible order
      setQueue((prev) =>
        prev.map((o, i) => (i === idx ? { ...o, processing_status: action.nextStatus! } : o))
      );
      if (idx < queue.length - 1) setIdx((i) => i + 1);
    } catch (err) {
      pushToast("Action blocked", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  // Keyboard shortcuts: ArrowLeft / K = Prev, ArrowRight / J = Next
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowRight" || e.key === "j") setIdx((i) => Math.min(queue.length - 1, i + 1));
      if (e.key === "ArrowLeft" || e.key === "k") setIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [queue.length]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="h-12 animate-pulse rounded-xl bg-panel" />
        <div className="h-80 animate-pulse rounded-2xl bg-panel" />
      </div>
    );
  }

  if (!current) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-rule bg-surface p-12 text-center space-y-3">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
        <h2 className="text-lg font-bold text-ink">All caught up!</h2>
        <p className="text-xs text-subtle">
          No eligible unfulfilled orders are waiting in the fast processing queue.
        </p>
        <Link
          href="/orders"
          className="inline-flex rounded-lg bg-[#F80088] px-4 py-2 text-xs font-semibold text-white"
        >
          View All Orders
        </Link>
      </div>
    );
  }

  const action = getPrimaryAction(current);
  const meta = WORKFLOW_MAP[current.processing_status] || WORKFLOW_MAP.new_order;

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Queue Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-ink">Fast Processing Mode</h2>
          <p className="text-xs text-subtle">
            Order {idx + 1} of {queue.length} · Use ← / → (or J / K) to switch orders
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={idx === 0}
            onClick={() => setIdx((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Previous
          </button>
          <button
            disabled={idx >= queue.length - 1}
            onClick={() => setIdx((i) => Math.min(queue.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-40"
          >
            <SkipForward className="h-3.5 w-3.5" /> Skip
          </button>
          <button
            disabled={idx >= queue.length - 1}
            onClick={() => setIdx((i) => Math.min(queue.length - 1, i + 1))}
            className="inline-flex items-center gap-1 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-40"
          >
            Next <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Card */}
      <div className="rounded-2xl border border-rule bg-surface p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-2xl font-bold text-ink">
                {current.shopify_order_number}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${meta.badgeLight} ${meta.badgeDark}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotColor}`} />
                {meta.label}
              </span>
            </div>
            <div className="mt-1 text-sm text-muted">
              {current.customer_name} · ₹{Number(current.total_amount || 0).toLocaleString("en-IN")} ·{" "}
              <span className="capitalize font-medium">{current.shopify_payment_status}</span>
            </div>
          </div>
          {current.lock && (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800">
              <Lock className="h-3.5 w-3.5" />
              Currently being processed by {current.lock.staff_name}.
            </div>
          )}
        </div>

        {/* Warnings */}
        {current.warnings.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-800">
            {current.warnings.map((w) => (
              <div key={w.code} className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{w.message}</span>
              </div>
            ))}
          </div>
        )}

        {/* Products & Shipping */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle">
              Ordered Products
            </h3>
            {(current.items || []).map((it) => (
              <div
                key={it.id}
                className="flex items-center gap-3 rounded-xl border border-rule bg-panel/40 p-3"
              >
                {it.image_url ? (
                  <img
                    src={it.image_url}
                    alt={it.product_title}
                    className="h-16 w-16 rounded-lg object-cover border border-rule"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-panel text-subtle">
                    <Package className="h-6 w-6" />
                  </div>
                )}
                <div className="min-w-0 text-xs">
                  <div className="font-semibold text-ink">{it.product_title}</div>
                  <div className="text-muted mt-0.5">
                    {it.variant_title || "Standard"} · Qty <strong>{it.quantity}</strong>
                  </div>
                  {it.sku && <div className="text-subtle font-mono">{it.sku}</div>}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-subtle">
              Shipping Address
            </h3>
            <div className="rounded-xl border border-rule bg-panel/40 p-4 text-sm text-ink leading-relaxed">
              <div className="font-semibold">{current.customer_name}</div>
              <div>{current.shipping_address?.address1 || "Missing street address"}</div>
              {current.shipping_address?.address2 && <div>{current.shipping_address.address2}</div>}
              <div>
                {current.shipping_address?.city || "—"}, {current.shipping_address?.province || "—"} –{" "}
                <strong>{current.shipping_address?.zip || "—"}</strong>
              </div>
              <div className="mt-2 text-xs text-muted">
                Phone: {current.customer_phone || "Missing"}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Primary Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-4">
          <Link
            href={`/orders?search=${encodeURIComponent(current.shopify_order_number)}`}
            className="text-xs font-semibold text-muted hover:text-ink underline"
          >
            Open full order table
          </Link>
          {action.href ? (
            <Link
              href={action.href}
              className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white transition ${action.tone}`}
            >
              <Truck className="h-4 w-4" />
              {action.label}
            </Link>
          ) : (
            <button
              disabled={busy}
              onClick={runPrimaryAction}
              className={`inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-white transition disabled:opacity-50 ${action.tone}`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {busy ? "Processing..." : action.label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
