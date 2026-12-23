"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Lock,
  Package,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  Truck,
  Unlock,
  X,
} from "lucide-react";
import { useToast } from "@/components/toast-provider";
import {
  EXCEPTION_STATUSES,
  formatIstTimestamp,
  getNextStage,
  MAIN_PIPELINE_ORDER,
  WORKFLOW_MAP,
  type OpsProcessingStatus,
  type OrderSafetyWarning,
} from "@/lib/ops-workflow";

interface OpsOrderItem {
  id: string;
  product_title: string;
  variant_title: string | null;
  sku: string | null;
  quantity: number;
  unit_price: number;
  image_url: string | null;
}

interface OpsOrderRow {
  id: string;
  shopify_order_number: string;
  shopify_created_at: string;
  ist_date: string;
  customer_name: string;
  customer_phone: string | null;
  total_amount: number;
  paid_amount?: number;
  outstanding_amount?: number;
  payment_gateway_names?: string[];
  breeze_order_id?: string | null;
  shopify_payment_status: string;
  shopify_fulfillment_status: string;
  processing_status: OpsProcessingStatus;
  tracking_number: string | null;
  barcodes: string[];
  last_processed_by_name: string | null;
  last_updated_at: string;
  packed_item_ids: string[];
  customization_verified: boolean;
  has_customization: boolean;
  shopify_fulfill_pending_retry: boolean;
  shopify_fulfill_error: string | null;
  is_overdue: boolean;
  shipping_address?: {
    address1?: string;
    address2?: string;
    city?: string;
    province?: string;
    zip?: string;
  };
  items?: OpsOrderItem[];
  lock: {
    staff_id: string;
    staff_name: string;
    expires_at: string;
    platform: string;
  } | null;
  warnings: OrderSafetyWarning[];
}

interface ActivityLogRow {
  id: string;
  staff_name: string;
  is_system: boolean;
  action: string;
  updated_value: string | null;
  timestamp_ist: string;
  platform: string;
  status: string;
}

function formatInr(n: number) {
  return `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
}

export function OpsOrdersBoard({
  title,
  subtitle,
  defaultStatusFilter = "",
  initialSearch = "",
  currentUserId,
}: {
  title: string;
  subtitle: string;
  defaultStatusFilter?: string;
  initialSearch?: string;
  currentUserId: string;
}) {
  const { pushToast } = useToast();
  const [orders, setOrders] = useState<OpsOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState(defaultStatusFilter);
  const [paymentFilter, setPaymentFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Drawer state
  const [selected, setSelected] = useState<OpsOrderRow | null>(null);
  const [drawerLogs, setDrawerLogs] = useState<ActivityLogRow[]>([]);
  const [lockMessage, setLockMessage] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState("");
  const [mutating, setMutating] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (paymentFilter) qs.set("payment", paymentFilter);
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);
      const res = await fetch(`/api/ops/orders?${qs.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Failed to load orders");
      const data = await res.json();
      setOrders(data.items || []);
      setTotal(data.total || 0);
      setCounts(data.counts || {});
    } catch (err) {
      pushToast("Could not load orders", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, paymentFilter, dateFrom, dateTo, pushToast]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadOrders();
    }, 180);
    return () => clearTimeout(t);
  }, [loadOrders]);

  async function openOrder(row: OpsOrderRow) {
    // Viewing an order NEVER acquires a processing lock (supports read-only MD & browsing).
    setSelected(row);
    setLockMessage(
      row.lock && row.lock.staff_id !== currentUserId
        ? `Currently being processed by ${row.lock.staff_name}.`
        : null
    );
    setDrawerLogs([]);
    setNoteInput("");

    const detailRes = await fetch(`/api/ops/orders/${row.id}`, { cache: "no-store" });
    if (detailRes.ok) {
      const d = await detailRes.json();
      setDrawerLogs(d.logs || []);
      if (d.lock && d.lock.staff_id !== currentUserId) {
        setLockMessage(`Currently being processed by ${d.lock.staff_name}.`);
      }
    }
  }

  async function closeDrawer() {
    if (selected) {
      await fetch(`/api/ops/orders/${selected.id}/lock`, { method: "DELETE" }).catch(() => {});
    }
    setSelected(null);
    setLockMessage(null);
    loadOrders();
  }

  async function updateStatus(newStatus: OpsProcessingStatus) {
    if (!selected) return;
    setMutating(true);
    try {
      const res = await fetch(`/api/ops/orders/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "status",
          status: newStatus,
          order_number: selected.shopify_order_number,
          platform: "kc_workspace",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Status update failed");

      setSelected({
        ...selected,
        processing_status: newStatus,
        last_updated_at: new Date().toISOString(),
      });
      pushToast(`Order ${selected.shopify_order_number} → ${WORKFLOW_MAP[newStatus].label}`, {
        variant: "success",
      });
      const d = await fetch(`/api/ops/orders/${selected.id}`).then((r) => r.json());
      setDrawerLogs(d.logs || []);
    } catch (err) {
      pushToast("Update blocked", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setMutating(false);
    }
  }

  async function toggleItemPacked(itemId: string) {
    if (!selected) return;
    const set = new Set(selected.packed_item_ids || []);
    if (set.has(itemId)) set.delete(itemId);
    else set.add(itemId);
    const next = Array.from(set);
    setSelected({ ...selected, packed_item_ids: next });
    await fetch(`/api/ops/orders/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "packing",
        packed_item_ids: next,
        order_number: selected.shopify_order_number,
      }),
    });
  }

  async function toggleCustomizationVerified() {
    if (!selected) return;
    const next = !selected.customization_verified;
    setSelected({ ...selected, customization_verified: next });
    await fetch(`/api/ops/orders/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "packing",
        customization_verified: next,
        order_number: selected.shopify_order_number,
      }),
    });
  }

  async function submitNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !noteInput.trim()) return;
    setMutating(true);
    try {
      const res = await fetch(`/api/ops/orders/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "note",
          note: noteInput.trim(),
          order_number: selected.shopify_order_number,
        }),
      });
      if (!res.ok) throw new Error("Failed to add note");
      setNoteInput("");
      const d = await fetch(`/api/ops/orders/${selected.id}`).then((r) => r.json());
      setDrawerLogs(d.logs || []);
      pushToast("Internal note saved", { variant: "success" });
    } catch {
      pushToast("Could not add note", { variant: "error" });
    } finally {
      setMutating(false);
    }
  }

  async function retryShopifyFulfillment() {
    if (!selected || !selected.tracking_number) return;
    setMutating(true);
    try {
      const res = await fetch(`/api/ops/orders/${selected.id}/fulfill-retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barcode_no: selected.tracking_number,
          order_number: selected.shopify_order_number,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Retry failed");
      pushToast("Shopify fulfillment updated!", {
        description: `Tracking ${selected.tracking_number} pushed (no re-booking).`,
        variant: "success",
      });
      setSelected({ ...selected, shopify_fulfill_pending_retry: false });
      loadOrders();
    } catch (err) {
      pushToast("Retry failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setMutating(false);
    }
  }

  const nextStage = selected ? getNextStage(selected.processing_status) : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-ink">{title}</h2>
          <p className="text-xs text-subtle">{subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={loadOrders}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-panel"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <Link
            href="/integrations/indiapost"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#d80076]"
          >
            <Truck className="h-3.5 w-3.5" />
            Book Shipment
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-rule bg-surface p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div className="relative lg:col-span-2">
          <ScanLine className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search or scan order #, customer, phone, barcode..."
            className="w-full rounded-lg border border-rule bg-panel py-2 pl-9 pr-3 text-xs text-ink placeholder:text-subtle focus:border-[#F80088] focus:bg-surface focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-rule bg-surface px-3 py-2 text-xs text-ink"
        >
          <option value="">All Processing Stages ({counts.all || 0})</option>
          <option value="unfulfilled">Unfulfilled ({counts.unfulfilled || 0})</option>
          <option value="overdue">Overdue SLA ({counts.overdue || 0})</option>
          {MAIN_PIPELINE_ORDER.map((s) => (
            <option key={s} value={s}>
              {WORKFLOW_MAP[s].label} ({counts[s] || 0})
            </option>
          ))}
          {EXCEPTION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {WORKFLOW_MAP[s].label} ({counts[s] || 0})
            </option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="rounded-lg border border-rule bg-surface px-3 py-2 text-xs text-ink"
        >
          <option value="">All Payments</option>
          <option value="paid">Paid</option>
          <option value="pending">Pending</option>
          <option value="partially_paid">Partially Paid / COD</option>
          <option value="refunded">Refunded</option>
        </select>
        <div className="flex gap-2">
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="w-full rounded-lg border border-rule bg-surface px-2 py-2 text-xs text-ink"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="w-full rounded-lg border border-rule bg-surface px-2 py-2 text-xs text-ink"
          />
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-rule bg-surface">
        <div className="flex items-center justify-between border-b border-rule px-4 py-2.5 text-xs text-subtle">
          <span>
            Showing <strong className="text-ink">{orders.length}</strong> of{" "}
            <strong className="text-ink">{total}</strong> orders
          </span>
          <span className="flex items-center gap-1">
            <Search className="h-3 w-3" /> Click any row to process
          </span>
        </div>

        {loading && orders.length === 0 ? (
          <div className="space-y-2 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-12 animate-pulse rounded-lg bg-panel" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Package className="mx-auto h-9 w-9 text-subtle opacity-50" />
            <div className="mt-3 text-sm font-semibold text-ink">No matching orders</div>
            <p className="mt-1 text-xs text-subtle">
              Adjust your filters or connect/sync Shopify under Administration → Shopify Integration.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-rule bg-panel/60 text-[11px] font-semibold text-subtle">
                  <th className="px-4 py-2.5">Order ID</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Products</th>
                  <th className="px-4 py-2.5">Payment</th>
                  <th className="px-4 py-2.5">Processing Stage</th>
                  <th className="px-4 py-2.5">Fulfillment</th>
                  <th className="px-4 py-2.5 text-right">Amount</th>
                  <th className="px-4 py-2.5">Tracking</th>
                  <th className="px-4 py-2.5">Last By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {orders.map((o) => {
                  const meta = WORKFLOW_MAP[o.processing_status] || WORKFLOW_MAP.new_order;
                  const lockedByOther = o.lock && o.lock.staff_id !== currentUserId;
                  return (
                    <tr
                      key={o.id}
                      onClick={() => openOrder(o)}
                      className="cursor-pointer transition hover:bg-panel/60"
                    >
                      <td className="px-4 py-3 font-semibold text-ink whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span>{o.shopify_order_number}</span>
                          {lockedByOther && (
                            <span title={`Currently being processed by ${o.lock?.staff_name}`}>
                              <Lock className="h-3.5 w-3.5 text-amber-600" />
                            </span>
                          )}
                          {o.warnings.some((w) => w.severity === "error") && (
                            <AlertTriangle className="h-3.5 w-3.5 text-rose-500" />
                          )}
                        </div>
                        <div className="text-[10.5px] font-normal text-subtle">{o.ist_date}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{o.customer_name}</div>
                        <div className="text-[11px] text-subtle">
                          {o.customer_phone ? (
                            <span className="font-mono text-muted">{o.customer_phone} · </span>
                          ) : null}
                          {o.shipping_address?.city || "—"} {o.shipping_address?.zip || ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 max-w-[200px]">
                        <div className="truncate text-ink">
                          {o.items?.[0]?.product_title || "—"}
                        </div>
                        {(o.items?.length || 0) > 1 && (
                          <div className="text-[10.5px] text-subtle">
                            +{(o.items?.length || 1) - 1} more item(s)
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full border border-rule bg-panel px-2 py-0.5 text-[11px] font-medium capitalize text-muted">
                          {o.shopify_payment_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeLight} ${meta.badgeDark}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${meta.dotColor}`} />
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-panel px-2 py-0.5 text-[11px] capitalize text-muted">
                          {o.shopify_fulfillment_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                        <div>{formatInr(o.total_amount)}</div>
                        {o.shopify_payment_status === "partially_paid" &&
                          typeof o.outstanding_amount === "number" &&
                          o.outstanding_amount > 0 && (
                            <div className="text-[10.5px] font-semibold text-amber-700">
                              COD {formatInr(o.outstanding_amount)}
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted">
                        {o.tracking_number || "—"}
                      </td>
                      <td className="px-4 py-3 text-[11px] text-subtle">
                        {o.last_processed_by_name || "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Order Preview Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="fixed inset-0 bg-scrim" onClick={closeDrawer} />
          <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-rule bg-surface shadow-modal">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-rule px-5 py-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-ink">
                    Order {selected.shopify_order_number}
                  </h3>
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-[#F80088]">
                    {WORKFLOW_MAP[selected.processing_status]?.label}
                  </span>
                </div>
                <p className="text-xs text-subtle">
                  {selected.customer_name} · {formatInr(selected.total_amount)} ·{" "}
                  {selected.shopify_payment_status === "partially_paid" &&
                  typeof selected.outstanding_amount === "number"
                    ? `Paid ${formatInr(selected.paid_amount ?? selected.total_amount - selected.outstanding_amount)} · Collect COD ${formatInr(selected.outstanding_amount)}`
                    : selected.shopify_payment_status}
                </p>
              </div>
              <button
                onClick={closeDrawer}
                className="rounded-lg p-1.5 text-subtle hover:bg-panel hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Lock Warning Banner */}
            {lockMessage && (
              <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-5 py-2.5 text-xs font-semibold text-amber-800">
                <Lock className="h-4 w-4 shrink-0" />
                {lockMessage}
              </div>
            )}

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Safety Warnings */}
              {selected.warnings.length > 0 && (
                <div className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900 dark:bg-rose-950/30">
                  {selected.warnings.map((w) => (
                    <div
                      key={w.code}
                      className="flex items-start gap-2 text-rose-800 dark:text-rose-200"
                    >
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{w.message}</span>
                    </div>
                  ))}
                  {selected.shopify_fulfill_pending_retry && selected.tracking_number && (
                    <button
                      onClick={retryShopifyFulfillment}
                      disabled={mutating}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Retry Shopify Fulfillment Only (No Re-booking)
                    </button>
                  )}
                </div>
              )}

              {/* Workflow Progression */}
              <div className="rounded-xl border border-rule p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink">Processing Stage</span>
                  {!lockMessage && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700">
                      <Unlock className="h-3 w-3" /> Lock active (15 min)
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {nextStage && (
                    <button
                      disabled={mutating || Boolean(lockMessage)}
                      onClick={() => updateStatus(nextStage)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F80088] px-3 py-2 text-xs font-semibold text-white hover:bg-[#d80076] disabled:opacity-50"
                    >
                      Move to {WORKFLOW_MAP[nextStage].label}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <select
                    disabled={mutating || Boolean(lockMessage)}
                    value={selected.processing_status}
                    onChange={(e) => updateStatus(e.target.value as OpsProcessingStatus)}
                    className="rounded-lg border border-rule bg-surface px-2.5 py-2 text-xs text-ink"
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
              </div>

              {/* Shipping Address */}
              <div className="rounded-xl border border-rule p-4">
                <div className="font-semibold text-ink mb-1.5">Shipping Details</div>
                <div className="text-muted leading-relaxed">
                  {selected.customer_name}
                  <br />
                  {selected.shipping_address?.address1 || "Missing street address"}
                  {selected.shipping_address?.address2
                    ? `, ${selected.shipping_address.address2}`
                    : ""}
                  <br />
                  {selected.shipping_address?.city || "—"},{" "}
                  {selected.shipping_address?.province || "—"} –{" "}
                  <strong className="text-ink">{selected.shipping_address?.zip || "—"}</strong>
                  <br />
                  Phone: {selected.customer_phone || "—"}
                </div>
                <Link
                  href={`/integrations/indiapost?orderId=${encodeURIComponent(selected.id)}`}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-rule bg-panel px-3 py-1.5 text-xs font-semibold text-ink hover:border-[#F80088]"
                >
                  <Truck className="h-3.5 w-3.5 text-[#F80088]" />
                  Open India Post Dispatch
                </Link>
              </div>

              {/* Packing Verification Checklist */}
              <div className="rounded-xl border border-rule p-4 space-y-2.5">
                <div className="font-semibold text-ink">Packing Verification</div>
                {(selected.items || []).map((it) => {
                  const checked = selected.packed_item_ids.includes(it.id);
                  return (
                    <label
                      key={it.id}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-rule p-2.5 hover:bg-panel"
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItemPacked(it.id)}
                          className="rounded border-rule accent-[#F80088]"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink">
                            {it.product_title}
                          </span>
                          <span className="text-[11px] text-subtle">
                            {it.variant_title || "Standard"} · Qty {it.quantity}
                          </span>
                        </span>
                      </span>
                      {checked && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
                    </label>
                  );
                })}
                <label className="flex cursor-pointer items-center gap-2 rounded-lg bg-panel p-2.5 font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={selected.customization_verified}
                    onChange={toggleCustomizationVerified}
                    className="rounded accent-[#F80088]"
                  />
                  Customization / pre-pleating / stitching / gift wrap verified
                </label>
              </div>

              {/* Internal Notes */}
              <form onSubmit={submitNote} className="rounded-xl border border-rule p-4 space-y-2">
                <div className="font-semibold text-ink">Add Internal Note</div>
                <div className="flex gap-2">
                  <input
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Write a note for the dispatch team..."
                    className="w-full rounded-lg border border-rule bg-panel px-3 py-2 text-xs text-ink"
                  />
                  <button
                    type="submit"
                    disabled={mutating || !noteInput.trim()}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#F80088] px-3 py-2 text-xs font-semibold text-white hover:bg-[#d80076] disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>

              {/* Immutable Activity History */}
              <div className="rounded-xl border border-rule p-4 space-y-3">
                <div className="font-semibold text-ink">Immutable Staff Activity History</div>
                {drawerLogs.length === 0 ? (
                  <p className="text-subtle">No actions recorded on this order yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {drawerLogs.map((l) => (
                      <div key={l.id} className="border-l-2 border-[#F80088]/40 pl-3">
                        <div className="font-medium text-ink">
                          {l.staff_name} — {l.action}
                        </div>
                        {l.updated_value && (
                          <div className="text-muted">{l.updated_value}</div>
                        )}
                        <div className="text-[10.5px] text-subtle">
                          {l.timestamp_ist || formatIstTimestamp(new Date())} · {l.platform}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
