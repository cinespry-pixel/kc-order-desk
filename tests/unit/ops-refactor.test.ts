import { describe, expect, it } from "vitest";
import { computeUnifiedOpsMetrics } from "@/lib/ops-metrics";
import {
  acquireOrderLock,
  checkAndReserveIdempotencyKey,
  releaseOrderLock,
} from "@/lib/ops-store";
import { canMutateOrderStatus } from "@/lib/rbac";
import { prepareShipmentDraft } from "@/lib/shipment-prep";
import type { Order } from "@/lib/types";

function makeOrder(overrides: Partial<Order> = {}): Order {
  return {
    id: `ord-${Math.random().toString(36).slice(2, 8)}`,
    shopify_store_id: "store-1",
    shopify_order_id: "123456",
    shopify_order_number: "#2598",
    shopify_created_at: new Date().toISOString(),
    business_date: "2026-12-23",
    customer_name: "Priya Lakshmi",
    customer_email: "priya@example.com",
    customer_phone: "+91 9876543210",
    shipping_address: {
      address1: "14 Anna Salai",
      address2: "Teynampet",
      city: "Chennai",
      province: "Tamil Nadu",
      zip: "600018",
      country: "India",
    },
    shipping_method: "Standard",
    tracking_number: null,
    tracking_company: null,
    tracking_url: null,
    currency: "INR",
    total_amount: 4500,
    shopify_payment_status: "paid",
    shopify_fulfillment_status: "unfulfilled",
    internal_status: "unassigned",
    is_cancelled: false,
    cancelled_at: null,
    cancel_reason: null,
    priority: "normal",
    assigned_staff_id: null,
    assigned_staff_name: null,
    assigned_at: null,
    due_at: new Date(Date.now() + 86400000).toISOString(),
    completed_at: null,
    last_status_updated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    items: [
      {
        id: "li-1",
        order_id: "ord-1",
        shopify_line_item_id: "1",
        product_title: "Kancheepuram Soft Silk Saree",
        variant_title: "Maroon",
        sku: "KC-SILK-01",
        quantity: 1,
        fulfilled_quantity: 0,
        unit_price: 4500,
        image_url: null,
      },
    ],
    ...overrides,
  } as Order;
}

describe("KC Order Desk Refactor Invariants", () => {
  it("autofills normalized recipient PIN, city, state and 10-digit phone", () => {
    const draft = prepareShipmentDraft(makeOrder(), null, { actualWeightConfirmed: true });
    expect(draft.pincode).toBe("600018");
    expect(draft.city).toBe("Chennai");
    expect(draft.state).toBe("Tamil Nadu");
    expect(draft.recipient_phone).toBe("9876543210");
    expect(draft.address_valid).toBe(true);
    expect(draft.pincode_valid).toBe(true);
    expect(draft.phone_valid).toBe(true);
    expect(draft.ready_for_booking).toBe(true);
  });

  it("never marks unconfirmed preset weight as ready for booking", () => {
    const draft = prepareShipmentDraft(makeOrder(), null, { actualWeightConfirmed: false });
    expect(draft.actual_weight_confirmed).toBe(false);
    expect(draft.exceptions).toContain("missing_actual_weight");
    expect(draft.ready_for_booking).toBe(false);
  });

  it("flags missing phone number without inventing one", () => {
    const draft = prepareShipmentDraft(makeOrder({ customer_phone: null }));
    expect(draft.recipient_phone).toBeNull();
    expect(draft.phone_valid).toBe(false);
    expect(draft.exceptions).toContain("missing_phone");
  });

  it("never defaults uncertain partial COD balance to 0", () => {
    const order = makeOrder({
      shopify_payment_status: "partially_paid",
      shipping_method: "Partial COD",
    });
    const draft = prepareShipmentDraft(order);
    expect(draft.payment_classification).toBe("approved_partial_cod");
    expect(draft.cod_amount).toBeNull();
    expect(draft.cod_needs_confirmation).toBe(true);
    expect(draft.exceptions).toContain("uncertain_cod_amount");
    expect(draft.ready_for_booking).toBe(false);
  });

  it("distinguishes pending non-COD online payment from COD", () => {
    const order = makeOrder({
      shopify_payment_status: "pending",
      shipping_method: "Standard Prepaid",
    });
    const draft = prepareShipmentDraft(order);
    expect(draft.payment_classification).toBe("pending_online_payment");
    expect(draft.cod_eligible).toBe(false);
    expect(draft.exceptions).toContain("pending_non_cod_payment");
  });

  it("prevents concurrent staff processing via temporary locks", () => {
    const orderId = `lock-test-${Date.now()}`;
    const lock1 = acquireOrderLock({
      order_id: orderId,
      staff_id: "staff-nithiya",
      staff_name: "Nithiya",
      platform: "kc_workspace",
    });
    expect(lock1.ok).toBe(true);

    const lock2 = acquireOrderLock({
      order_id: orderId,
      staff_id: "staff-sasi",
      staff_name: "Sasi",
      platform: "kc_workspace",
    });
    expect(lock2.ok).toBe(false);
    expect(lock2.message).toBe("Currently being processed by Nithiya.");

    expect(releaseOrderLock(orderId, "staff-nithiya")).toBe(true);
  });

  it("prevents duplicate India Post booking via server-side idempotency key", () => {
    const orderId = `idem-test-${Date.now()}`;
    expect(checkAndReserveIdempotencyKey(orderId, "key-001")).toBe(true);
    expect(checkAndReserveIdempotencyKey(orderId, "key-001")).toBe(false);
  });

  it("enforces genuinely read-only Managing Director permissions", () => {
    expect(canMutateOrderStatus("managing_director")).toBe(false);
    expect(canMutateOrderStatus("staff")).toBe(true);
    expect(canMutateOrderStatus("team_lead")).toBe(true);
  });

  it("computes consistent unified metrics across dashboard, sidebar and reports", () => {
    const orders = [
      makeOrder({ id: "m1", shopify_payment_status: "paid", shopify_fulfillment_status: "unfulfilled" }),
      makeOrder({ id: "m2", shopify_payment_status: "pending", shopify_fulfillment_status: "unfulfilled" }),
      makeOrder({ id: "m3", shopify_payment_status: "partially_paid", shopify_fulfillment_status: "unfulfilled" }),
      makeOrder({ id: "m4", shopify_payment_status: "paid", shopify_fulfillment_status: "fulfilled" }),
      makeOrder({ id: "m5", shopify_payment_status: "pending", is_cancelled: true }),
    ];
    const metrics = computeUnifiedOpsMetrics({ orders, states: {}, shipments: [] });
    expect(metrics.total_orders).toBe(5);
    expect(metrics.unfulfilled_orders).toBe(3); // excludes fulfilled & cancelled
    expect(metrics.payment_pending).toBe(2); // m2 + m3 (excludes cancelled m5)
    expect(metrics.partial_cod_pending).toBe(1); // m3
  });
});
