import { describe, expect, it } from "vitest";
import {
  canAssignOrders,
  canFulfillShopifyOrder,
  canMutateOrderStatus,
  canViewAllOrders,
} from "@/lib/rbac";
import {
  fulfillShopifyOrderSchema,
  updateOrderStatusSchema,
} from "@/lib/validation";

describe("RBAC permissions & Zod validation", () => {
  it("enforces MD read-only, Team Lead full access, and Staff assigned-only mutation", () => {
    expect(canViewAllOrders("managing_director")).toBe(true);
    expect(canAssignOrders("managing_director")).toBe(false);
    expect(canFulfillShopifyOrder("managing_director")).toBe(false);
    expect(
      canMutateOrderStatus("managing_director", { assigned_staff_id: "u1" }, "u1")
    ).toBe(false);

    expect(canAssignOrders("team_lead")).toBe(true);
    expect(canFulfillShopifyOrder("team_lead")).toBe(true);
    expect(canMutateOrderStatus("team_lead", { assigned_staff_id: "u2" }, "lead1")).toBe(
      true
    );

    expect(canViewAllOrders("staff")).toBe(false);
    expect(canFulfillShopifyOrder("staff")).toBe(false);
    expect(canMutateOrderStatus("staff", { assigned_staff_id: "s1" }, "s1")).toBe(true);
    expect(canMutateOrderStatus("staff", { assigned_staff_id: "s2" }, "s1")).toBe(false);
  });

  it("enforces mandatory hold reason when placing an order on hold", () => {
    const missingReason = updateOrderStatusSchema.safeParse({
      new_status: "on_hold",
    });
    expect(missingReason.success).toBe(false);

    const otherWithoutNotes = updateOrderStatusSchema.safeParse({
      new_status: "on_hold",
      hold_reason_code: "other_reason",
      hold_reason_notes: "",
    });
    expect(otherWithoutNotes.success).toBe(false);

    const validHold = updateOrderStatusSchema.safeParse({
      new_status: "on_hold",
      hold_reason_code: "stock_unavailable",
    });
    expect(validHold.success).toBe(true);
  });

  it("requires explicit confirmed dispatch before Shopify fulfillment", () => {
    const unconfirmed = fulfillShopifyOrderSchema.safeParse({
      dispatch_confirmed: false,
      tracking_number: "BD123456",
      tracking_company: "BlueDart",
    });
    expect(unconfirmed.success).toBe(false);

    const valid = fulfillShopifyOrderSchema.safeParse({
      dispatch_confirmed: true,
      tracking_number: "BD123456",
      tracking_company: "BlueDart",
      notify_customer: true,
    });
    expect(valid.success).toBe(true);
  });
});
