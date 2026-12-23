import type { Order } from "@/lib/types";
import type { IndiaPostShipmentRecord } from "@/lib/integrations/indiapost-store";
import type { OpsOrderState } from "@/lib/ops-store";
import { getIstDateKey, mapLegacyStatusToOps } from "@/lib/ops-workflow";
import { prepareShipmentDraft, type ExceptionType } from "@/lib/shipment-prep";

export interface UnifiedOpsMetrics {
  total_orders: number;
  today_orders: number;
  unfulfilled_orders: number;
  new_orders: number;
  ready_to_pack: number;
  currently_packing: number;
  packed: number;
  ready_to_dispatch: number;
  indiapost_booked: number;
  today_dispatches: number;
  payment_pending: number;
  partial_cod_pending: number;
  overdue_orders: number;
  on_hold: number;
  delivered_orders: number;
  returned_orders: number;
  failed_shipments: number;
  needs_attention_count: number;
  exception_buckets: Record<ExceptionType, number>;
  pending_aging: {
    under_24h: number;
    h24_to_48h: number;
    h48_to_72h: number;
    over_72h: number;
  };
  total_order_value: number;
  payment_pending_value: number;
  total_shipping_cost: number;
  avg_shipping_cost: number;
}

/**
 * SINGLE SOURCE OF TRUTH for ALL counts across:
 * - Overview Dashboard
 * - Sidebar Navigation Badges
 * - Orders Filter Tabs
 * - Business & Dispatch Reports
 * - Needs Attention Queue
 *
 * Guarantees identical definitions and zero mismatches.
 */
export function computeUnifiedOpsMetrics(params: {
  orders: Order[];
  states: Record<string, OpsOrderState>;
  shipments: Array<Omit<IndiaPostShipmentRecord, "label_base64">>;
  now?: Date;
}): UnifiedOpsMetrics {
  const now = params.now ?? new Date();
  const todayIst = getIstDateKey(now);

  const exceptionBuckets: Record<ExceptionType, number> = {
    missing_phone: 0,
    invalid_pincode: 0,
    address_issue: 0,
    pending_non_cod_payment: 0,
    uncertain_cod_amount: 0,
    pending_customization: 0,
    missing_actual_weight: 0,
    overdue: 0,
    failed_indiapost_booking: 0,
    failed_shopify_fulfillment: 0,
    cancelled: 0,
    duplicate_shipment_attempt: 0,
  };

  let todayOrders = 0;
  let unfulfilledOrders = 0;
  let newOrders = 0;
  let readyToPack = 0;
  let currentlyPacking = 0;
  let packed = 0;
  let readyToDispatch = 0;
  let indiapostBooked = 0;
  let paymentPending = 0;
  let partialCodPending = 0;
  let overdueOrders = 0;
  let onHold = 0;
  let deliveredOrders = 0;
  let returnedOrders = 0;
  let failedShipments = 0;
  let needsAttentionCount = 0;
  let totalOrderValue = 0;
  let paymentPendingValue = 0;

  const aging = {
    under_24h: 0,
    h24_to_48h: 0,
    h48_to_72h: 0,
    over_72h: 0,
  };

  for (const order of params.orders) {
    const ops = params.states[order.id];
    const status =
      ops?.processing_status ||
      mapLegacyStatusToOps(
        order.internal_status,
        order.shopify_fulfillment_status,
        order.shopify_payment_status
      );

    totalOrderValue += Number(order.total_amount || 0);

    if (getIstDateKey(order.shopify_created_at) === todayIst) {
      todayOrders++;
    }

    const isCancelled = order.is_cancelled || status === "cancelled";
    const isFulfilled = order.shopify_fulfillment_status === "fulfilled";

    if (!isCancelled && !isFulfilled) {
      unfulfilledOrders++;
      const hrs = (now.getTime() - new Date(order.shopify_created_at).getTime()) / 3600000;
      if (hrs < 24) aging.under_24h++;
      else if (hrs < 48) aging.h24_to_48h++;
      else if (hrs < 72) aging.h48_to_72h++;
      else aging.over_72h++;
    }

    if (status === "new_order") newOrders++;
    if (status === "ready_to_pack") readyToPack++;
    if (status === "packing") currentlyPacking++;
    if (status === "packed") packed++;
    if (status === "ready_to_dispatch") readyToDispatch++;
    if (status === "indiapost_booked") indiapostBooked++;
    if (status === "on_hold") onHold++;
    if (status === "delivered") deliveredOrders++;
    if (status === "returned") returnedOrders++;
    if (status === "delivery_failed") failedShipments++;

    // Canonical payment pending definition (identical across Overview, Sidebar, Reports)
    const isPayPending =
      !isCancelled &&
      (order.shopify_payment_status === "pending" ||
        order.shopify_payment_status === "partially_paid" ||
        order.shopify_payment_status === "authorized");
    if (isPayPending) {
      paymentPending++;
      paymentPendingValue += Number(order.total_amount || 0);
      if (order.shopify_payment_status === "partially_paid") {
        partialCodPending++;
      }
    }

    const isOverdue =
      !isCancelled &&
      !isFulfilled &&
      status !== "delivered" &&
      Boolean(order.due_at) &&
      new Date(order.due_at).getTime() < now.getTime();
    if (isOverdue) {
      overdueOrders++;
    }

    const draft = prepareShipmentDraft(order, ops, { now });
    let hasCriticalException = false;
    for (const ex of draft.exceptions) {
      exceptionBuckets[ex]++;
      if (ex !== "missing_actual_weight") {
        hasCriticalException = true;
      }
    }
    if (hasCriticalException && !isFulfilled) {
      needsAttentionCount++;
    }
  }

  const todayDispatches = params.shipments.filter(
    (s) =>
      getIstDateKey(s.created_at) === todayIst &&
      (s.shopify_fulfilled || s.tracking_status === "Dispatched")
  ).length;

  const totalShippingCost = params.shipments.reduce(
    (sum, s) => sum + Number(s.calculated_tariff || 0),
    0
  );
  const avgShippingCost =
    params.shipments.length > 0 ? totalShippingCost / params.shipments.length : 0;

  return {
    total_orders: params.orders.length,
    today_orders: todayOrders,
    unfulfilled_orders: unfulfilledOrders,
    new_orders: newOrders,
    ready_to_pack: readyToPack,
    currently_packing: currentlyPacking,
    packed,
    ready_to_dispatch: readyToDispatch,
    indiapost_booked: indiapostBooked,
    today_dispatches: todayDispatches,
    payment_pending: paymentPending,
    partial_cod_pending: partialCodPending,
    overdue_orders: overdueOrders,
    on_hold: onHold,
    delivered_orders: deliveredOrders,
    returned_orders: returnedOrders,
    failed_shipments: failedShipments,
    needs_attention_count: needsAttentionCount,
    exception_buckets: exceptionBuckets,
    pending_aging: aging,
    total_order_value: Number(totalOrderValue.toFixed(2)),
    payment_pending_value: Number(paymentPendingValue.toFixed(2)),
    total_shipping_cost: Number(totalShippingCost.toFixed(2)),
    avg_shipping_cost: Number(avgShippingCost.toFixed(2)),
  };
}
