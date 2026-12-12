"use client";

import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  MessageSquarePlus,
  Package,
  Truck,
  X,
} from "lucide-react";
import {
  FulfillmentStatusBadge,
  InternalStatusBadge,
  PaymentStatusBadge,
  PriorityTag,
} from "@/components/status-badge";
import { useToast } from "@/components/toast-provider";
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
  { value: "unassigned", label: "Unassigned" },
  { value: "assigned", label: "Assigned" },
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
  userId,
  staffMembers,
  pendingReasons,
  onOrderUpdated,
}: {
  orderId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userRole: UserRole;
  userId: string;
  staffMembers: StaffMember[];
  pendingReasons: PendingReason[];
  onOrderUpdated: () => void;
}) {
  const { pushToast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [history, setHistory] = useState<OrderStatusHistory[]>([]);
  const [notes, setNotes] = useState<InternalNote[]>([]);
  const [loading, setLoading] = useState(false);

  const [nextStatus, setNextStatus] = useState<InternalOrderStatus>("assigned");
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
      loadDetail(orderId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, orderId]);

  const canMutate =
    order &&
    (userRole === "team_lead" ||
      (userRole === "staff" && order.assigned_staff_id === userId));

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

  async function handleAssignStaff(staffId: string) {
    if (!order || userRole !== "team_lead" || !staffId) return;
    try {
      const res = await fetch("/api/orders/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_ids: [order.id],
          action: "assign",
          staff_id: staffId,
        }),
      });
      if (!res.ok) throw new Error("Assignment failed");
      pushToast(`Assigned ${order.shopify_order_number}`, { variant: "success" });
      await loadDetail(order.id);
      onOrderUpdated();
    } catch (err) {
      pushToast("Assignment failed", {
        description: err instanceof Error ? err.message : undefined,
        variant: "error",
      });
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

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40" />
        <Dialog.Content className="fixed bottom-0 right-0 top-0 z-50 flex w-full max-w-2xl flex-col border-l border-rule-strong bg-surface text-ink">
          <div className="flex items-center justify-between border-b border-rule px-4 py-3">
            <div>
              <Dialog.Title className="font-mono text-[15px] font-semibold">
                {order ? `${order.shopify_order_number} · ${order.customer_name}` : "Order Ledger"}
              </Dialog.Title>
              <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                {order
                  ? `Created ${formatIstDateTime(order.shopify_created_at)} · Pending ${formatPendingDuration(order.shopify_created_at)}`
                  : "Loading…"}
              </p>
            </div>
            <Dialog.Close
              className="inline-flex h-8 w-8 items-center justify-center border border-rule text-muted hover:bg-panel hover:text-ink"
              aria-label="Close order drawer"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-5">
            {loading || !order ? (
              <div className="py-12 text-center font-mono text-[12px] text-muted">
                Loading order record…
              </div>
            ) : (
              <>
                {/* Separated Status Matrix */}
                <div className="grid grid-cols-2 gap-3 border border-rule bg-panel p-3 sm:grid-cols-4">
                  <div>
                    <div className="editorial-label mb-1">Internal Desk</div>
                    <InternalStatusBadge status={order.internal_status} />
                  </div>
                  <div>
                    <div className="editorial-label mb-1">Shopify Payment</div>
                    <PaymentStatusBadge status={order.shopify_payment_status} />
                  </div>
                  <div>
                    <div className="editorial-label mb-1">Shopify Fulfill</div>
                    <FulfillmentStatusBadge status={order.shopify_fulfillment_status} />
                  </div>
                  <div>
                    <div className="editorial-label mb-1">Priority / Value</div>
                    <div className="flex items-center gap-2">
                      <PriorityTag priority={order.priority} />
                      <span className="font-mono text-[12px] font-semibold tabular-nums">
                        {order.currency} {order.total_amount.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Line Items with Image Previews */}
                <div>
                  <div className="editorial-label mb-2">
                    Order Line Items ({order.items.length})
                  </div>
                  <div className="divide-y divide-rule border border-rule">
                    {order.items.map((item) => (
                      <div key={item.id} className="flex items-center gap-3 p-2.5">
                        {item.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.image_url}
                            alt={item.product_title}
                            className="h-11 w-11 shrink-0 border border-rule object-cover"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center border border-rule bg-panel text-muted">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-medium text-ink truncate">
                            {item.product_title}
                          </div>
                          <div className="font-mono text-[11px] text-muted">
                            {item.variant_title || "Standard"} · SKU {item.sku || "N/A"}
                          </div>
                        </div>
                        <div className="text-right font-mono text-[12px] tabular-nums shrink-0">
                          <div>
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
                <div className="grid grid-cols-1 gap-3 border border-rule p-3 sm:grid-cols-2">
                  <div>
                    <div className="editorial-label mb-1">Customer Contact</div>
                    <div className="text-[13px] font-medium">{order.customer_name}</div>
                    <div className="font-mono text-[11px] text-muted">
                      {order.customer_phone || "No phone"}
                    </div>
                    <div className="font-mono text-[11px] text-muted">
                      {order.customer_email || "No email"}
                    </div>
                  </div>
                  <div>
                    <div className="editorial-label mb-1">Shipping &amp; Tracking</div>
                    <div className="text-[12px] text-ink">
                      {[
                        order.shipping_address.address1,
                        order.shipping_address.city,
                        order.shipping_address.province,
                        order.shipping_address.zip,
                      ]
                        .filter(Boolean)
                        .join(", ") || "Address pending"}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-muted">
                      {order.shipping_method || "Standard Shipping"}
                      {order.tracking_number ? ` · ${order.tracking_company}: ${order.tracking_number}` : ""}
                    </div>
                    {order.tracking_url && (
                      <a
                        href={order.tracking_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] text-accent hover:underline"
                      >
                        Track Shipment <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Assignment & Operational Status Update */}
                {canMutate ? (
                  <form
                    onSubmit={handleSaveStatus}
                    className="space-y-3 border border-rule-strong bg-panel p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-2">
                      <span className="editorial-label">Operational Workflow Controls</span>
                      {userRole === "team_lead" && (
                        <div className="flex items-center gap-2">
                          <label className="font-mono text-[10px] uppercase text-muted">
                            Assignee:
                          </label>
                          <select
                            value={order.assigned_staff_id || ""}
                            onChange={(e) => handleAssignStaff(e.target.value)}
                            aria-label="Assign staff member"
                            className="h-7 border border-rule-strong bg-surface px-2 text-[12px]"
                          >
                            <option value="">Unassigned</option>
                            {staffMembers.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.profile?.full_name || s.staff_code}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="editorial-label block mb-1">Internal Status</label>
                        <select
                          value={nextStatus}
                          onChange={(e) => setNextStatus(e.target.value as InternalOrderStatus)}
                          className="h-9 w-full border border-rule-strong bg-surface px-2.5 text-[13px]"
                        >
                          {WORKFLOW_STEPS.map((st) => (
                            <option key={st.value} value={st.value}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {userRole === "team_lead" && (
                        <div>
                          <label className="editorial-label block mb-1">Priority</label>
                          <select
                            value={priority}
                            onChange={(e) => setPriority(e.target.value as OrderPriority)}
                            className="h-9 w-full border border-rule-strong bg-surface px-2.5 text-[13px]"
                          >
                            <option value="low">Low</option>
                            <option value="normal">Normal</option>
                            <option value="high">High</option>
                            <option value="urgent">Urgent</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {nextStatus === "on_hold" && (
                      <div className="space-y-2 border border-crimson/40 bg-crimson-soft p-2.5">
                        <div>
                          <label className="editorial-label block mb-1 text-crimson">
                            Mandatory Hold Reason *
                          </label>
                          <select
                            required
                            value={holdReason}
                            onChange={(e) => setHoldReason(e.target.value as HoldReasonCode)}
                            className="h-8 w-full border border-crimson/50 bg-surface px-2 text-[12px]"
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
                          <label className="editorial-label block mb-1">
                            Hold Details {holdReason === "other_reason" ? "(Required)" : "(Optional)"}
                          </label>
                          <input
                            value={holdNotes}
                            onChange={(e) => setHoldNotes(e.target.value)}
                            placeholder="Explain stock/customer/courier detail…"
                            className="h-8 w-full border border-rule-strong bg-surface px-2 text-[12px]"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <input
                        value={statusNote}
                        onChange={(e) => setStatusNote(e.target.value)}
                        placeholder="Optional status transition note…"
                        className="h-8 flex-1 border border-rule-strong bg-surface px-2.5 text-[12px]"
                      />
                      <button
                        type="submit"
                        disabled={savingStatus}
                        className="h-8 bg-accent px-4 text-[12px] font-medium text-accent-ink hover:opacity-95 disabled:opacity-50"
                      >
                        {savingStatus ? "Saving…" : "Update Status"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="border border-rule bg-panel px-3 py-2 text-[12px] text-muted">
                    Read-only view ({userRole.replace("_", " ")}). Operational edits disabled.
                  </div>
                )}

                {/* Explicit Shopify Fulfillment Gate (Team Lead only, never auto on complete) */}
                {userRole === "team_lead" &&
                  order.shopify_fulfillment_status !== "fulfilled" &&
                  !order.is_cancelled && (
                    <div className="border border-rule-strong bg-surface p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="editorial-label">Shopify Dispatch Gate</div>
                          <p className="mt-0.5 text-[12px] text-muted">
                            Internal completion never auto-fulfills Shopify. Confirm physical dispatch
                            to push tracking to Shopify.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setFulfillOpen((v) => !v)}
                          className="inline-flex h-8 items-center gap-1.5 border border-emerald bg-emerald-soft px-3 text-[12px] font-medium text-emerald"
                        >
                          <Truck className="h-3.5 w-3.5" />
                          <span>Confirm Dispatch &amp; Fulfill</span>
                        </button>
                      </div>

                      {fulfillOpen && (
                        <form onSubmit={handleExplicitFulfillment} className="mt-3 space-y-2.5 border-t border-rule pt-3">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            <input
                              required
                              value={trackingCompany}
                              onChange={(e) => setTrackingCompany(e.target.value)}
                              placeholder="Courier (e.g. BlueDart)"
                              className="h-8 border border-rule-strong bg-canvas px-2.5 text-[12px]"
                            />
                            <input
                              required
                              value={trackingNumber}
                              onChange={(e) => setTrackingNumber(e.target.value)}
                              placeholder="AWB / Tracking Number"
                              className="h-8 border border-rule-strong bg-canvas px-2.5 font-mono text-[12px]"
                            />
                          </div>
                          <input
                            value={trackingUrl}
                            onChange={(e) => setTrackingUrl(e.target.value)}
                            placeholder="Tracking URL (optional)"
                            className="h-8 w-full border border-rule-strong bg-canvas px-2.5 text-[12px]"
                          />
                          <label className="flex items-center gap-2 text-[12px]">
                            <input
                              type="checkbox"
                              checked={dispatchConfirmed}
                              onChange={(e) => setDispatchConfirmed(e.target.checked)}
                            />
                            <span>
                              I confirm physical parcel handover to courier for{" "}
                              <strong>{order.shopify_order_number}</strong>
                            </span>
                          </label>
                          <button
                            type="submit"
                            disabled={fulfilling || !dispatchConfirmed}
                            className="inline-flex h-8 items-center gap-1.5 bg-emerald px-3 text-[12px] font-medium text-white disabled:opacity-50"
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
                  <div className="editorial-label mb-2">Internal Notes ({notes.length})</div>
                  {canMutate && (
                    <form onSubmit={handleAddNote} className="mb-3 flex gap-2">
                      <input
                        value={noteInput}
                        onChange={(e) => setNoteInput(e.target.value)}
                        placeholder="Add internal operational note…"
                        className="h-8 flex-1 border border-rule-strong bg-canvas px-2.5 text-[12px]"
                      />
                      <button
                        type="submit"
                        disabled={savingNote || !noteInput.trim()}
                        className="inline-flex h-8 items-center gap-1 border border-rule-strong bg-panel px-3 text-[12px] font-medium hover:bg-panel-hover disabled:opacity-50"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        <span>Post</span>
                      </button>
                    </form>
                  )}
                  <div className="space-y-2">
                    {notes.map((n) => (
                      <div key={n.id} className="border border-rule bg-canvas p-2.5">
                        <div className="flex items-center justify-between text-[11px] text-muted">
                          <span className="font-semibold text-ink">{n.author_name || "Staff"}</span>
                          <span className="font-mono">{formatIstDateTime(n.created_at)}</span>
                        </div>
                        <p className="mt-1 text-[12px] text-ink">{n.body}</p>
                      </div>
                    ))}
                    {notes.length === 0 && (
                      <p className="text-[12px] text-muted">No internal notes recorded yet.</p>
                    )}
                  </div>
                </div>

                {/* Order Activity Timeline */}
                <div>
                  <div className="editorial-label mb-2">
                    Status Transition Timeline ({history.length})
                  </div>
                  <div className="divide-y divide-rule border border-rule">
                    {history.map((h) => (
                      <div key={h.id} className="flex items-start justify-between gap-3 p-2.5 text-[12px]">
                        <div>
                          <div className="font-medium text-ink">
                            {(h.previous_status || "new").replace(/_/g, " ")} →{" "}
                            <span className="text-accent">
                              {h.new_status.replace(/_/g, " ")}
                            </span>
                          </div>
                          <div className="text-[11px] text-muted">
                            By {h.changed_by_name || "System"}
                            {h.hold_reason_code ? ` · Hold: ${h.hold_reason_code}` : ""}
                            {h.notes ? ` · ${h.notes}` : ""}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] text-subtle shrink-0">
                          <Clock className="h-3 w-3" />
                          {formatIstDateTime(h.changed_at)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
