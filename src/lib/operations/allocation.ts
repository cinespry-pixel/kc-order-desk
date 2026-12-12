import type { Order, StaffMember } from "@/lib/types";

export interface AllocationCandidate {
  staff: StaffMember;
  openCount: number;
  dailyTarget: number;
}

export interface AllocationDecision {
  orderId: string;
  orderNumber: string;
  staffId: string;
  staffName: string;
}

/**
 * Deterministic balanced workload allocation engine (oldest-order-first).
 * - Excludes cancelled and fully fulfilled Shopify orders.
 * - Includes unfulfilled and partially fulfilled orders.
 * - Preserves existing incomplete assignments (only assigns unassigned orders).
 * - Balances across available, auto-allocate-enabled staff by lowest (open / target) ratio.
 */
export function computeBalancedAllocations(
  orders: Order[],
  staffMembers: StaffMember[],
  options: { maxBatch?: number; targetOverrides?: Record<string, number> } = {}
): AllocationDecision[] {
  const maxBatch = options.maxBatch ?? 200;

  // 1. Eligible unassigned orders, oldest-first
  const eligibleOrders = orders
    .filter(
      (o) =>
        o.internal_status === "unassigned" &&
        !o.assigned_staff_id &&
        !o.is_cancelled &&
        (o.shopify_fulfillment_status === "unfulfilled" ||
          o.shopify_fulfillment_status === "partial")
    )
    .sort(
      (a, b) =>
        new Date(a.shopify_created_at).getTime() -
        new Date(b.shopify_created_at).getTime()
    )
    .slice(0, maxBatch);

  if (eligibleOrders.length === 0) return [];

  // 2. Active staff pool with current incomplete workload
  const pool: AllocationCandidate[] = staffMembers
    .filter(
      (s) =>
        s.is_available &&
        s.auto_allocate_enabled &&
        (s.profile ? s.profile.is_active && s.profile.role_id === "staff" : true)
    )
    .map((s) => {
      const openCount = orders.filter(
        (o) =>
          o.assigned_staff_id === s.id &&
          o.internal_status !== "completed" &&
          !o.is_cancelled &&
          o.shopify_fulfillment_status !== "fulfilled"
      ).length;
      return {
        staff: s,
        openCount,
        dailyTarget: options.targetOverrides?.[s.id] ?? s.daily_target,
      };
    });

  if (pool.length === 0) return [];

  const decisions: AllocationDecision[] = [];
  const seenOrderIds = new Set<string>();

  for (const order of eligibleOrders) {
    if (seenOrderIds.has(order.id)) continue;

    // Select staff with lowest openCount / dailyTarget ratio under max_concurrent_orders
    const available = pool.filter(
      (c) => c.openCount < c.staff.max_concurrent_orders
    );
    if (available.length === 0) break;

    available.sort((a, b) => {
      const ratioA = a.openCount / Math.max(1, a.dailyTarget);
      const ratioB = b.openCount / Math.max(1, b.dailyTarget);
      if (Math.abs(ratioA - ratioB) > 1e-9) return ratioA - ratioB;
      if (a.openCount !== b.openCount) return a.openCount - b.openCount;
      return a.staff.staff_code.localeCompare(b.staff.staff_code);
    });

    const chosen = available[0];
    chosen.openCount += 1;
    seenOrderIds.add(order.id);

    decisions.push({
      orderId: order.id,
      orderNumber: order.shopify_order_number,
      staffId: chosen.staff.id,
      staffName: chosen.staff.profile?.full_name || chosen.staff.staff_code,
    });
  }

  return decisions;
}
