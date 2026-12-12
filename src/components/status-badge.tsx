import React from "react";
import type {
  InternalOrderStatus,
  OrderPriority,
  ShopifyFulfillmentStatus,
  ShopifyPaymentStatus,
} from "@/lib/types";

const INTERNAL_LABELS: Record<InternalOrderStatus, { label: string; cls: string }> = {
  unassigned: { label: "Unassigned", cls: "border-rule-strong bg-panel text-muted" },
  assigned: { label: "Assigned", cls: "border-steel/40 bg-steel-soft text-steel" },
  processing: { label: "Processing", cls: "border-steel/40 bg-steel-soft text-steel" },
  packing: { label: "Packing", cls: "border-amber/40 bg-amber-soft text-amber" },
  ready_to_dispatch: { label: "Ready to Dispatch", cls: "border-accent/40 bg-accent-soft text-accent" },
  completed: { label: "Completed", cls: "border-emerald/40 bg-emerald-soft text-emerald" },
  on_hold: { label: "On Hold", cls: "border-crimson/40 bg-crimson-soft text-crimson" },
};

const PAYMENT_LABELS: Record<ShopifyPaymentStatus, { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "border-emerald/30 bg-emerald-soft text-emerald" },
  authorized: { label: "Authorized", cls: "border-steel/30 bg-steel-soft text-steel" },
  pending: { label: "Pending", cls: "border-amber/40 bg-amber-soft text-amber" },
  partially_paid: { label: "Partial Pay", cls: "border-amber/40 bg-amber-soft text-amber" },
  refunded: { label: "Refunded", cls: "border-rule-strong bg-panel text-muted" },
  partially_refunded: { label: "Part Refund", cls: "border-rule-strong bg-panel text-muted" },
  voided: { label: "Voided", cls: "border-rule-strong bg-panel text-muted" },
  expired: { label: "Expired", cls: "border-crimson/30 bg-crimson-soft text-crimson" },
};

const FULFILLMENT_LABELS: Record<ShopifyFulfillmentStatus, { label: string; cls: string }> = {
  unfulfilled: { label: "Unfulfilled", cls: "border-amber/40 bg-amber-soft text-amber" },
  partial: { label: "Partial", cls: "border-steel/40 bg-steel-soft text-steel" },
  fulfilled: { label: "Fulfilled", cls: "border-emerald/40 bg-emerald-soft text-emerald" },
  restocked: { label: "Restocked", cls: "border-rule-strong bg-panel text-muted" },
  on_hold: { label: "Shopify Hold", cls: "border-crimson/40 bg-crimson-soft text-crimson" },
  scheduled: { label: "Scheduled", cls: "border-steel/40 bg-steel-soft text-steel" },
};

const PRIORITY_LABELS: Record<OrderPriority, { label: string; cls: string }> = {
  low: { label: "LOW", cls: "text-subtle" },
  normal: { label: "NORMAL", cls: "text-muted" },
  high: { label: "HIGH", cls: "text-amber font-semibold" },
  urgent: { label: "URGENT", cls: "text-crimson font-semibold" },
};

export function InternalStatusBadge({ status }: { status: InternalOrderStatus }) {
  const cfg = INTERNAL_LABELS[status];
  return (
    <span
      className={`inline-flex items-center border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: ShopifyPaymentStatus }) {
  const cfg = PAYMENT_LABELS[status];
  return (
    <span
      className={`inline-flex items-center border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function FulfillmentStatusBadge({ status }: { status: ShopifyFulfillmentStatus }) {
  const cfg = FULFILLMENT_LABELS[status];
  return (
    <span
      className={`inline-flex items-center border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function PriorityTag({ priority }: { priority: OrderPriority }) {
  const cfg = PRIORITY_LABELS[priority];
  return (
    <span className={`font-mono text-[10px] tracking-[0.08em] ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
