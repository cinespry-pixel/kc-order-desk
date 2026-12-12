import React from "react";
import type {
  InternalOrderStatus,
  OrderPriority,
  ShopifyFulfillmentStatus,
  ShopifyPaymentStatus,
} from "@/lib/types";

const INTERNAL_LABELS: Record<InternalOrderStatus, { label: string; dot: string; cls: string }> = {
  unassigned: { label: "New Order", dot: "bg-subtle", cls: "bg-panel text-ink" },
  assigned: { label: "In Queue", dot: "bg-steel", cls: "bg-steel-soft text-steel" },
  processing: { label: "Processing", dot: "bg-steel", cls: "bg-steel-soft text-steel" },
  packing: { label: "Packing", dot: "bg-amber", cls: "bg-amber-soft text-amber" },
  ready_to_dispatch: { label: "Ready to Dispatch", dot: "bg-accent", cls: "bg-accent-soft text-accent" },
  completed: { label: "Completed", dot: "bg-emerald", cls: "bg-emerald-soft text-emerald" },
  on_hold: { label: "On Hold", dot: "bg-crimson", cls: "bg-crimson-soft text-crimson" },
};

const PAYMENT_LABELS: Record<ShopifyPaymentStatus, { label: string; cls: string }> = {
  paid: { label: "Paid", cls: "bg-emerald-soft text-emerald" },
  authorized: { label: "Authorized", cls: "bg-steel-soft text-steel" },
  pending: { label: "Pending", cls: "bg-amber-soft text-amber" },
  partially_paid: { label: "Partial Pay", cls: "bg-amber-soft text-amber" },
  refunded: { label: "Refunded", cls: "bg-panel text-muted" },
  partially_refunded: { label: "Part Refund", cls: "bg-panel text-muted" },
  voided: { label: "Voided", cls: "bg-panel text-muted" },
  expired: { label: "Expired", cls: "bg-crimson-soft text-crimson" },
};

const FULFILLMENT_LABELS: Record<ShopifyFulfillmentStatus, { label: string; cls: string }> = {
  unfulfilled: { label: "Unfulfilled", cls: "bg-amber-soft text-amber" },
  partial: { label: "Partial", cls: "bg-steel-soft text-steel" },
  fulfilled: { label: "Fulfilled", cls: "bg-emerald-soft text-emerald" },
  restocked: { label: "Restocked", cls: "bg-panel text-muted" },
  on_hold: { label: "Shopify Hold", cls: "bg-crimson-soft text-crimson" },
  scheduled: { label: "Scheduled", cls: "bg-steel-soft text-steel" },
};

const PRIORITY_LABELS: Record<OrderPriority, { label: string; cls: string }> = {
  low: { label: "Low", cls: "bg-panel text-subtle" },
  normal: { label: "Normal", cls: "bg-panel text-muted" },
  high: { label: "High", cls: "bg-amber-soft text-amber font-semibold" },
  urgent: { label: "Urgent", cls: "bg-crimson-soft text-crimson font-semibold" },
};

export function InternalStatusBadge({ status }: { status: InternalOrderStatus }) {
  const cfg = INTERNAL_LABELS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[8px] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: ShopifyPaymentStatus }) {
  const cfg = PAYMENT_LABELS[status];
  return (
    <span
      className={`inline-flex items-center rounded-[8px] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function FulfillmentStatusBadge({ status }: { status: ShopifyFulfillmentStatus }) {
  const cfg = FULFILLMENT_LABELS[status];
  return (
    <span
      className={`inline-flex items-center rounded-[8px] px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function PriorityTag({ priority }: { priority: OrderPriority }) {
  const cfg = PRIORITY_LABELS[priority];
  return (
    <span
      className={`inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}
