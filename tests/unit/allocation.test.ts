import { describe, expect, it } from "vitest";
import { computeBalancedAllocations } from "@/lib/operations/allocation";
import type { Order, StaffMember } from "@/lib/types";

function makeStaff(id: string, code: string, target = 10, available = true): StaffMember {
  return {
    id,
    staff_code: code,
    daily_target: target,
    is_available: available,
    auto_allocate_enabled: true,
    max_concurrent_orders: 50,
    shift_start_ist: "09:00:00",
    shift_end_ist: "18:30:00",
    profile: {
      id,
      role_id: "staff",
      full_name: `Staff ${code}`,
      email: `${code.toLowerCase()}@kchinnadurai.in`,
      phone_e164: "+919840010000",
      avatar_initials: code.slice(0, 2),
      is_active: true,
      theme_preference: "light",
      last_seen_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  };
}

function makeOrder(
  id: string,
  num: string,
  createdAt: string,
  overrides: Partial<Order> = {}
): Order {
  return {
    id,
    shopify_store_id: "store-1",
    shopify_order_id: `gid://shopify/Order/${id}`,
    shopify_order_number: num,
    shopify_created_at: createdAt,
    business_date: "2026-12-12",
    customer_name: "Test Customer",
    customer_email: null,
    customer_phone: null,
    shipping_address: {},
    shipping_method: null,
    tracking_number: null,
    tracking_company: null,
    tracking_url: null,
    currency: "INR",
    total_amount: 1000,
    shopify_payment_status: "paid",
    shopify_fulfillment_status: "unfulfilled",
    internal_status: "unassigned",
    is_cancelled: false,
    cancelled_at: null,
    cancel_reason: null,
    priority: "normal",
    assigned_staff_id: null,
    assigned_at: null,
    last_status_updated_at: createdAt,
    completed_at: null,
    hold_reason_code: null,
    hold_reason_notes: null,
    carried_forward_count: 0,
    due_at: createdAt,
    dispatch_confirmed_by: null,
    dispatch_confirmed_at: null,
    version: 1,
    created_at: createdAt,
    updated_at: createdAt,
    items: [],
    ...overrides,
  };
}

describe("computeBalancedAllocations", () => {
  it("assigns oldest eligible unassigned orders first and balances across available staff", () => {
    const staff = [
      makeStaff("s1", "STF-01", 10, true),
      makeStaff("s2", "STF-02", 10, true),
      makeStaff("s3", "STF-03", 10, false), // unavailable
    ];

    const orders = [
      // Existing incomplete assignment on s1 must be preserved and counted in s1 load
      makeOrder("o0", "#KC-1000", "2026-12-11T08:00:00Z", {
        internal_status: "processing",
        assigned_staff_id: "s1",
      }),
      // Newer unassigned order
      makeOrder("o2", "#KC-1002", "2026-12-12T10:00:00Z"),
      // Older unassigned partially fulfilled order (should be picked before o2)
      makeOrder("o1", "#KC-1001", "2026-12-12T07:00:00Z", {
        shopify_fulfillment_status: "partial",
      }),
      // Cancelled & fulfilled orders must be excluded
      makeOrder("o3", "#KC-1003", "2026-12-12T06:00:00Z", { is_cancelled: true }),
      makeOrder("o4", "#KC-1004", "2026-12-12T06:30:00Z", {
        shopify_fulfillment_status: "fulfilled",
      }),
    ];

    const decisions = computeBalancedAllocations(orders, staff);
    expect(decisions).toHaveLength(2);
    // Oldest eligible (#KC-1001) goes to s2 first because s1 already has 1 open order
    expect(decisions[0]).toMatchObject({ orderNumber: "#KC-1001", staffId: "s2" });
    // Next (#KC-1002) balances back to s1 (both now have 1)
    expect(decisions[1]).toMatchObject({ orderNumber: "#KC-1002", staffId: "s1" });
    // Unavailable s3 receives none
    expect(decisions.some((d) => d.staffId === "s3")).toBe(false);
  });

  it("never produces duplicate assignments for the same order", () => {
    const staff = [makeStaff("s1", "STF-01"), makeStaff("s2", "STF-02")];
    const orders = [
      makeOrder("o1", "#KC-2001", "2026-12-12T05:00:00Z"),
      makeOrder("o2", "#KC-2002", "2026-12-12T06:00:00Z"),
      makeOrder("o3", "#KC-2003", "2026-12-12T07:00:00Z"),
    ];

    const decisions = computeBalancedAllocations(orders, staff);
    const uniqueOrders = new Set(decisions.map((d) => d.orderId));
    expect(uniqueOrders.size).toBe(decisions.length);
  });
});
