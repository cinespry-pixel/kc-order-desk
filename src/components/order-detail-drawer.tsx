"use client";

import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquarePlus,
  Package,
  Trash2,
  Truck,
  Users,
  X,
} from "lucide-react";
import {
  FulfillmentStatusBadge,
  InternalStatusBadge,
  PaymentStatusBadge,
  PriorityTag,
} from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
import { Button } from "@/components/ui/primitives";
import { formatIstDateTime, formatPendingDuration } from "@/lib/timezone";
import type {
  HoldReasonCode,
  InternalNote,
  InternalOrderStatus,
  Order,
  OrderPriority,
  OrderStatusHistory,
  PendingReason,
  StaffMember,
  UserRole,
} from "@/lib/types";

const WORKFLOW_STEPS: Array<{ value: InternalOrderStatus; label: string }> = [
  { value: "unassigned", label: "New Order" },
  { value: "processing", label: "Processing" },
  { value: "packing", label: "Packing" },
  { value: "ready_to_dispatch", label: "Ready to Dispatch" },
  { value: "completed", label: "Completed" },
  { value: "on_hold", label: "On Hold" },
];

export function OrderDetailDrawer({
  orderId,
  open,
  onOpenChange,
  userRole,
  pendingReasons,
  onOrderUpdated,
}: {
  orderId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRole: UserRole;
  userId?: string;
  staffMembers?: StaffMember[];
  pendingReasons: PendingReason[];
  onOrderUpdated: () => void;
}) {
  const { pushToast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<OrderStatusHistory[]>([]);
  const [notes, setNotes] = useState<InternalNote[]>([]);
  const [loading, setLoading] = useState(false);

  const [nextStatus, setNextStatus] = useState<InternalOrderStatus>("processing");
  const [holdReason, setHoldReason] = useState<HoldReasonCode | "">("");
  const [holdNotes, setHoldNotes] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [priority, setPriority] = useState<OrderPriority>("normal");
  const [savingStatus, setSavingStatus] = useState(false);

  const [noteInput, setNoteInput] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const [fulfillOpen, setFulfillOpen] = useState(false);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingCompany, setTrackingCompany] = useState("BlueDart");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [dispatchConfirmed, setDispatchConfirmed] = useState(false);
  const [fulfilling, setFulfilling] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function loadDetail(id: string) {
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${id}`);
      if (!res.ok) throw new Error("Failed to load order");
      const data = (await res.json()) as {
        order: Order;
        history: OrderStatusHistory[];
        notes: InternalNote[];
      };
      setOrder(data.order);
      setHistory(data.history);
      setNotes(data.notes);
      setNextStatus(data.order.internal_status);
      setHoldReason(data.order.hold_reason_code || "");
      setHoldNotes(data.order.hold_reason_notes || "");
      setPriority(data.order.priority);
    } catch (err) {
      pushToast("Could not load order details", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open && orderId) {
      setConfirmDeleteOpen(false);
      loadDetail(orderId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId]);

  const canMutate = order && (userRole === "team_lead" || userRole === "staff");

  async function handleSaveStatus(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    setSavingStatus(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_status: nextStatus,
          hold_reason_code: nextStatus === "on_hold" ? holdReason || null : null,
          hold_reason_notes: nextStatus === "on_hold" ? holdNotes || null : null,
          notes: statusNote || null,
          priority: userRole === "team_lead" ? priority : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Update failed");
      pushToast(`Order ${order.shopify_order_number} updated`, { variant: "success" });
      setStatusNote("");
      await loadDetail(order.id);
      onOrderUpdated();
    } catch (err) {
      pushToast("Status update rejected", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSavingStatus(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!order || !noteInput.trim()) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: noteInput }),
      });
      if (!res.ok) throw new Error("Failed to add note");
      setNoteInput("");
      await loadDetail(order.id);
      pushToast("Internal note logged", { variant: "success" });
    } catch (err) {
      pushToast("Failed to save note", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setSavingNote(false);
    }
  }

  async function handleExplicitFulfillment(e: React.FormEvent) {
    e.preventDefault();
    if (!order) return;
    setFulfilling(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/fulfill`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dispatch_confirmed: dispatchConfirmed,
          tracking_number: trackingNumber,
          tracking_company: trackingCompany,
          tracking_url: trackingUrl,
          notify_customer: true,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || "Fulfillment failed");
      pushToast(`Shopify fulfillment recorded for ${order.shopify_order_number}`, {
        variant: "success",
      });
      setFulfillOpen(false);
      await loadDetail(order.id);
      onOrderUpdated();
    } catch (err) {
      pushToast("Shopify fulfillment blocked", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setFulfilling(false);
    }
  }

  async function handleDeleteOrder() {
    if (!order) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, { method: "DELETE" });
      const data = (await res.json()) as { order_number?: string; error?: string };
      if (!res.ok) throw new Error(data.error || "Delete failed");
      pushToast(`Deleted order ${data.order_number || order.shopify_order_number}`, {
        variant: "info",
      });
      setConfirmDeleteOpen(false);
      onOpenChange(false);
      onOrderUpdated();
    } catch (err) {
      pushToast("Could not delete order", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 kc-scrim" />
        <Dialog.Content className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-2xl flex-col rounded-l-[20px] border-l border-rule bg-surface text-ink shadow-modal animate-kc-drawer-in">
          <div className="flex items-center justify-between border-b border-rule px-5 py-4">
            <div>
              <Dialog.Title className="text-[16px] font-semibold tracking-[-0.01em]">
                {order
                  ? `${order.shopify_order_number} · ${order.customer_name}`
                  : "Order Details"}
              </Dialog.Title>
              <p className="mt-0.5 text-[12px] text-muted tabular-nums">
                {order
                  ? `Created ${formatIstDateTime(order.shopify_created_at)} · Pending ${formatPendingDuration(order.shopify_created_at)}`
                  : "Loading order…"}
              </p>
            </div>
            <Dialog.Close
              className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-panel hover:text-ink"
              aria-label="Close order drawer"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {loading || !order ? (
              <div className="py-12 text-center text-[13px] text-muted">
                Loading order details…
              </div>
            ) : (
              <>
                {/* Status Matrix */}
                <div className="grid grid-cols-2 gap-3 rounded-[14px] bg-panel p-4 sm:grid-cols-4">
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-muted">Desk Stage</div>
                    <InternalStatusBadge status={order.internal_status} />
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-muted">Shopify Pay</div>
                    <PaymentStatusBadge status={order.shopify_payment_status} />
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-muted">Shopify Fulfill</div>
                    <FulfillmentStatusBadge status={order.shopify_fulfillment_status} />
                  </div>
                  <div>
                    <div className="mb-1.5 text-[11px] font-medium text-muted">Priority / Value</div>
                    <div className="flex items-center gap-2">
                      <PriorityTag priority={order.priority} />
                      <span className="text-[13px] font-semibold tabular-nums">
                        {order.currency} {order.total_amount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Line Items */}
                <div>
                  <div className="mb-2 text-[12px] font-semibold text-ink">
                    Line Items ({order.items.length})
                  </div>
                  <div className="divide-y divide-rule overflow-hidden rounded-[12px] border border-rule">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-3 p-3">
                        {item.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image_url}
                            alt={item.product_title}
                            className="h-12 w-12 shrink-0 rounded-[10px] border border-rule object-cover"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[10px] bg-panel text-muted">
                            <Package className="h-5 w-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-ink">
                            {item.product_title}
                          </div>
                          <div className="text-[12px] text-muted">
                            {item.variant_title || "Standard"} · SKU {item.sku || "N/A"}
                          </div>
                        </div>
                        <div className="shrink-0 text-right text-[12px] tabular-nums">
                          <div className="font-medium text-ink">
                            Qty {item.quantity} ({item.fulfilled_quantity} fulf.)
                          </div>
                          <div className="text-muted">
                            {order.currency} {item.unit_price.toLocaleString("en-IN")}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Customer & Shipping */}
                <div className="grid grid-cols-1 gap-4 rounded-[12px] border border-rule p-4 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-muted">Customer Contact</div>
                    <div className="text-[13px] font-semibold text-ink">{order.customer_name}</div>
                    <div className="mt-0.5 text-[12px] text-muted tabular-nums">
                      {order.customer_phone || "No phone"}
                    </div>
                    <div className="text-[12px] text-muted">{order.customer_email || "No email"}</div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-muted">
                      Shipping &amp; Tracking
                    </div>
                    <div className="text-[12.5px] text-ink">
                      {[
                        order.shipping_address.address1,
                        order.shipping_address.city,
                        order.shipping_address.province,
                        order.shipping_address.zip,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Address pending"}
                    </div>
                    <div className="mt-1 text-[12px] text-muted">
                      {order.shipping_method || "Standard Shipping"}
                      {order.tracking_number
                        ? ` · ${order.tracking_company}: ${order.tracking_number}`
                        : ""}
                    </div>
                    {order.tracking_url && (
                      <a
                        href={order.tracking_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                      >
                        Track Shipment <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Shared Order Desk Workflow */}
                {canMutate ? (
                  <form
                    onSubmit={handleSaveStatus}
                    className="space-y-3.5 rounded-[14px] border border-rule bg-panel/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-ink">
                        Shared Order Desk Workflow
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-[8px] bg-surface px-2.5 py-1 text-[11px] font-medium text-muted">
                        <Users className="h-3 w-3 text-accent" />
                        Sasi · Nithiya · Kumutha
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {WORKFLOW_STEPS.map((st) => (
                        <button
                          key={st.value}
                          type="button"
                          onClick={() => setNextStatus(st.value)}
                          className={`rounded-[8px] px-3 py-1.5 text-[12px] font-medium transition-all duration-150 ${
                            nextStatus === st.value
                              ? "bg-accent text-accent-ink shadow-sm"
                              : "bg-surface text-ink border border-rule hover:border-accent/40"
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>

                    {userRole === "team_lead" && (
                      <div>
                        <label className="mb-1 block text-[12px] font-medium text-muted">
                          Priority
                        </label>
                        <select
                          value={priority}
                          onChange={(e) => setPriority(e.target.value as OrderPriority)}
                          className="h-9 w-full rounded-[10px] border border-rule-strong bg-surface px-3 text-[13px] outline-none focus:border-accent sm:w-48"
                        >
                          <option value="low">Low</option>
                          <option value="normal">Normal</option>
                          <option value="high">High</option>
                          <option value="urgent">Urgent</option>
                        </select>
                      </div>
                    )}

                    {nextStatus === "on_hold" && (
                      <div className="space-y-2.5 rounded-[12px] border border-crimson/25 bg-crimson-soft p-3">
                        <div>
                          <label className="mb-1 block text-[12px] font-semibold text-crimson">
                            Mandatory Hold Reason *
                          </label>
                          <select
                            required
                            value={holdReason}
                            onChange={(e) => setHoldReason(e.target.value as HoldReasonCode)}
                            className="h-9 w-full rounded-[10px] border border-crimson/35 bg-surface px-3 text-[12.5px]"
                          >
                            <option value="">Select hold reason…</option>
                            {pendingReasons.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1 block text-[12px] font-medium text-ink">
                            Hold Details {holdReason === "other_reason" ? "(Required)" : "(Optional)"}
                          </label>
                          <input
                            value={holdNotes}
                            onChange={(e) => setHoldNotes(e.target.value)}
                            placeholder="Explain stock, customer, or courier detail…"
                            className="h-9 w-full rounded-[10px] border border-rule-strong bg-surface px-3 text-[12.5px]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Optional status transition note…"
                        className="h-9 flex-1 rounded-[10px] border border-rule-strong bg-surface px-3 text-[12.5px] outline-none focus:border-accent"
                      />
                      <Button type="submit" variant="primary" disabled={savingStatus}>
                        {savingStatus ? "Saving…" : "Update Status"}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="rounded-[12px] bg-panel px-4 py-3 text-[12.5px] text-muted">
                    Read-only view ({userRole.replace("_", " ")}). Operational edits disabled.
                  </div>
                )}

                {/* Shopify Dispatch Gate */}
                {userRole === "team_lead" &&
                  order.shopify_fulfillment_status !== "fulfilled" &&
                  !order.is_cancelled && (
                    <div className="rounded-[14px] border border-rule p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-semibold text-ink">
                            Shopify Dispatch Confirmation
                          </div>
                          <p className="mt-0.5 text-[12px] text-muted">
                            Internal completion never auto-fulfills Shopify. Confirm parcel dispatch to push tracking.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFulfillOpen((v) => !v)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-emerald-soft px-3 text-[12px] font-semibold text-emerald"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>Confirm Dispatch &amp; Fulfill</span>
                        </button>
                      </div>

                      {fulfillOpen && (
                        <form
                          onSubmit={handleExplicitFulfillment}
                          className="mt-3 space-y-3 border-t border-rule pt-3"
                        >
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              required
                              value={trackingCompany}
                              onChange={(e) => setTrackingCompany(e.target.value)}
                              placeholder="Courier (e.g. BlueDart)"
                              className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                            />
                            <input
                              required
                              value={trackingNumber}
                              onChange={(e) => setTrackingNumber(e.target.value)}
                              placeholder="AWB / Tracking Number"
                              className="h-9 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                            />
                          </div>
                          <input
                            value={trackingUrl}
                            onChange={(e) => setTrackingUrl(e.target.value)}
                            placeholder="Tracking URL (optional)"
                            className="h-9 w-full rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px]"
                          />
                          <label className="flex items-center gap-2 text-[12px]">
                            <input
                              type="checkbox"
                              checked={dispatchConfirmed}
                              onChange={(e) => setDispatchConfirmed(e.target.checked)}
                            />
                            <span>
                              Confirm physical parcel handover to courier for{" "}
                              <strong>{order.shopify_order_number}</strong>
                            </span>
                          </label>
                          <button
                            type="submit"
                            disabled={fulfilling || !dispatchConfirmed}
                            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-emerald px-4 text-[12px] font-medium text-white disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{fulfilling ? "Fulfilling…" : "Execute Shopify Fulfillment"}</span>
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                {/* Internal Notes */}
                <div>
                  <div className="mb-2 text-[12px] font-semibold text-ink">
                    Internal Notes ({notes.length})
                  </div>
                  {canMutate && (
                    <form onSubmit={handleAddNote} className="mb-3 flex gap-2">
                      <input
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add internal operational note…"
                        className="h-9 flex-1 rounded-[10px] border border-rule-strong bg-canvas px-3 text-[12.5px] outline-none focus:border-accent"
                      />
                      <Button
                        type="submit"
                        size="sm"
                        variant="secondary"
                        disabled={savingNote || !noteInput.trim()}
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        Post
                      </Button>
                    </form>
                  )}
                  <div className="space-y-2">
                    {notes.map((n) => (
                      <div key={n.id} className="rounded-[12px] bg-panel/60 p-3">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span className="font-semibold text-ink">{n.author_name || "Staff"}</span>
                          <span className="tabular-nums">{formatIstDateTime(n.created_at)}</span>
                        </div>
                        <p className="mt-1 text-[12.5px] text-ink">{n.body}</p>
                      </div>
                    ))}
                    {notes.length === 0 && (
                      <p className="text-[12.5px] text-muted">No internal notes recorded yet.</p>
                    )}
                  </div>
                </div>

                {/* Activity Timeline */}
                <div>
                  <div className="mb-2 text-[12px] font-semibold text-ink">
                    Status Timeline ({history.length})
                  </div>
                  <div className="divide-y divide-rule overflow-hidden rounded-[12px] border border-rule">
                    {history.map((h) => (
                      <div key={h.id} className="flex items-start justify-between gap-3 p-3 text-[12.5px]">
                        <div>
                          <div className="font-medium capitalize text-ink">
                            {(h.previous_status || "new").replace(/_/g, " ")} →{" "}
                            <span className="text-accent font-semibold">
                              {h.new_status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-muted">
                            By {h.changed_by_name || "System"}
                            {h.hold_reason_code ? ` · Hold: ${h.hold_reason_code}` : ""}
                            {h.notes ? ` · ${h.notes}` : ""}
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[11px] tabular-nums text-subtle">
                          <Clock className="h-3 w-3" />
                          {formatIstDateTime(h.changed_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Team Lead Order Removal */}
                {userRole === "team_lead" && (
                  <div className="rounded-[14px] border border-crimson/25 bg-crimson-soft/45 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[13px] font-semibold text-crimson">
                          Delete Order Record
                        </div>
                        <p className="mt-0.5 text-[12px] text-muted">
                          Permanently remove {order.shopify_order_number} and its local logs from KC Order Desk.
                        </p>
                      </div>
                      {!confirmDeleteOpen ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => setConfirmDeleteOpen(true)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Order</span>
                        </Button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={deleting}
                            onClick={() => setConfirmDeleteOpen(false)}
                          >
                            Cancel
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={deleting}
                            onClick={handleDeleteOrder}
                          >
                            {deleting ? "Deleting…" : "Confirm Permanent Delete"}
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
