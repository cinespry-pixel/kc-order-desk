import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/api-helpers";
import { listOrdersForSession } from "@/lib/data-repository";
import { listIndiaPostShipments } from "@/lib/integrations/indiapost-store";
import {
  getAllOpsOrderStates,
  listActiveLocks,
} from "@/lib/ops-store";
import {
  computeOrderSafetyWarnings,
  getIstDateKey,
  mapLegacyStatusToOps,
} from "@/lib/ops-workflow";

export async function GET(request: Request) {
  const auth = await requireApiSession([
    "managing_director",
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const search = (searchParams.get("search") || "").trim().toLowerCase();
  const statusFilter = (searchParams.get("status") || "").trim();
  const paymentFilter = (searchParams.get("payment") || "").trim().toLowerCase();
  const dateFrom = (searchParams.get("dateFrom") || "").trim();
  const dateTo = (searchParams.get("dateTo") || "").trim();
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const pageSize = Math.min(200, Math.max(10, Number(searchParams.get("pageSize") || 50)));

  const [rawOrders, states, locks, shipments] = await Promise.all([
    listOrdersForSession(auth.session),
    Promise.resolve(getAllOpsOrderStates()),
    Promise.resolve(listActiveLocks()),
    Promise.resolve(listIndiaPostShipments()),
  ]);

  const lockMap = new Map(locks.map((l) => [l.order_id, l]));
  const shipmentsByOrder = new Map<string, typeof shipments>();
  for (const s of shipments) {
    if (s.order_id) {
      const list = shipmentsByOrder.get(s.order_id) || [];
      list.push(s);
      shipmentsByOrder.set(s.order_id, list);
    }
  }

  const enriched = rawOrders.map((o) => {
    const ops = states[o.id];
    const processingStatus =
      ops?.processing_status ||
      mapLegacyStatusToOps(
        o.internal_status,
        o.shopify_fulfillment_status,
        o.shopify_payment_status
      );
    const linkedShipments = shipmentsByOrder.get(o.id) || [];
    const trackingNumber =
      o.tracking_number ||
      linkedShipments[0]?.barcode_no ||
      ops?.barcodes?.[0] ||
      null;
    const hasCustomization = Boolean(
      (o.items || []).some((it) =>
        /pre.?pleat|stitch|custom|gift|wrap|fall|pico/i.test(
          `${it.product_title} ${it.variant_title || ""}`
        )
      )
    );
    const warnings = computeOrderSafetyWarnings({
      address1: o.shipping_address?.address1,
      city: o.shipping_address?.city,
      province: o.shipping_address?.province,
      zip: o.shipping_address?.zip,
      phone: o.customer_phone,
      paymentStatus: o.shopify_payment_status,
      fulfillmentStatus: o.shopify_fulfillment_status,
      dueAt: o.due_at,
      hasCustomization,
      customizationVerified: ops?.customization_verified,
      shopifyFulfillPendingRetry: ops?.shopify_fulfill_pending_retry,
    });
    const istDate = getIstDateKey(o.shopify_created_at);

    return {
      ...o,
      ist_date: istDate,
      processing_status: processingStatus,
      packed_item_ids: ops?.packed_item_ids || [],
      customization_verified: Boolean(ops?.customization_verified),
      has_customization: hasCustomization,
      ops_notes: ops?.notes || [],
      barcodes: Array.from(
        new Set([
          ...(ops?.barcodes || []),
          ...linkedShipments.map((s) => s.barcode_no),
          ...(o.tracking_number ? [o.tracking_number] : []),
        ])
      ),
      tracking_number: trackingNumber,
      shipment_count: linkedShipments.length,
      shopify_fulfill_pending_retry: Boolean(ops?.shopify_fulfill_pending_retry),
      shopify_fulfill_error: ops?.shopify_fulfill_error || null,
      last_processed_by_name: ops?.last_processed_by_name || null,
      last_updated_at: ops?.last_updated_at || o.shopify_created_at,
      lock: lockMap.get(o.id) || null,
      warnings,
      is_overdue:
        Boolean(o.due_at) &&
        new Date(o.due_at).getTime() < Date.now() &&
        o.shopify_fulfillment_status !== "fulfilled" &&
        processingStatus !== "delivered" &&
        processingStatus !== "cancelled",
    };
  });

  // Consistent counts across all views
  const todayIst = getIstDateKey(new Date());
  const counts = {
    all: enriched.length,
    today: enriched.filter((o) => o.ist_date === todayIst).length,
    unfulfilled: enriched.filter((o) => o.shopify_fulfillment_status !== "fulfilled" && o.processing_status !== "cancelled").length,
    new_order: enriched.filter((o) => o.processing_status === "new_order").length,
    ready_to_pack: enriched.filter((o) => o.processing_status === "ready_to_pack").length,
    packing: enriched.filter((o) => o.processing_status === "packing").length,
    packed: enriched.filter((o) => o.processing_status === "packed").length,
    ready_to_dispatch: enriched.filter((o) => o.processing_status === "ready_to_dispatch").length,
    indiapost_booked: enriched.filter((o) => o.processing_status === "indiapost_booked").length,
    dispatched: enriched.filter((o) => o.processing_status === "dispatched").length,
    delivered: enriched.filter((o) => o.processing_status === "delivered").length,
    payment_pending: enriched.filter(
      (o) =>
        o.shopify_payment_status === "pending" ||
        o.shopify_payment_status === "partially_paid" ||
        o.processing_status === "payment_pending"
    ).length,
    overdue: enriched.filter((o) => o.is_overdue).length,
    on_hold: enriched.filter((o) => o.processing_status === "on_hold").length,
    issues: enriched.filter(
      (o) =>
        o.processing_status === "address_issue" ||
        o.processing_status === "customer_confirmation_required" ||
        o.processing_status === "delivery_failed" ||
        o.shopify_fulfill_pending_retry
    ).length,
    returned: enriched.filter((o) => o.processing_status === "returned").length,
  };

  const filtered = enriched.filter((o) => {
    if (statusFilter) {
      if (statusFilter === "overdue" && !o.is_overdue) return false;
      if (statusFilter === "payment_pending") {
        const isPay =
          o.shopify_payment_status === "pending" ||
          o.shopify_payment_status === "partially_paid" ||
          o.processing_status === "payment_pending";
        if (!isPay) return false;
      } else if (statusFilter === "unfulfilled") {
        if (o.shopify_fulfillment_status === "fulfilled" || o.processing_status === "cancelled") {
          return false;
        }
      } else if (statusFilter !== "overdue" && statusFilter !== "all") {
        if (o.processing_status !== statusFilter) return false;
      }
    }
    if (paymentFilter && o.shopify_payment_status !== paymentFilter) return false;
    if (dateFrom && o.ist_date < dateFrom) return false;
    if (dateTo && o.ist_date > dateTo) return false;
    if (search) {
      const hay = `${o.shopify_order_number} ${o.customer_name} ${o.customer_phone || ""} ${o.tracking_number || ""} ${o.barcodes.join(" ")} ${o.shipping_address?.city || ""} ${o.shipping_address?.zip || ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return NextResponse.json({
    items,
    total,
    page,
    pageSize,
    counts,
  });
}
