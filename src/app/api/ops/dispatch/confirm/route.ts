import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { confirmAndFulfillShopifyOrder } from "@/lib/data-repository";
import { INDIAPOST_TRACKING_WEB_URL } from "@/lib/integrations/indiapost";
import {
  getIndiaPostShipmentByBarcode,
  saveIndiaPostShipment,
  updateIndiaPostShipmentTracking,
} from "@/lib/integrations/indiapost-store";
import {
  appendOpsActivityLog,
  clearFailedShopifyFulfillRetry,
  recordFailedShopifyFulfillRetry,
  transitionOpsOrderStatus,
} from "@/lib/ops-store";

/**
 * Barcode Dispatch Station confirmation endpoint.
 * - Detects duplicate dispatch scans.
 * - Confirms physical handover to India Post.
 * - ONLY NOW fulfills the Shopify order with tracking number & URL.
 * - If Shopify fulfillment fails, queues retry WITHOUT re-booking India Post.
 */
export async function POST(request: Request) {
  // Managing Director is strictly read-only
  const auth = await requireApiSession(["team_lead", "ecommerce_manager", "staff"]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as {
    barcode_no?: string;
    notify_customer?: boolean;
  } | null;

  const barcode = (body?.barcode_no || "").trim().toUpperCase();
  if (!barcode) return jsonError("Please scan or enter a shipping label barcode.", 400);

  const shipment = getIndiaPostShipmentByBarcode(barcode);
  if (!shipment) {
    return jsonError(`No booked India Post shipment found for barcode ${barcode}.`, 404);
  }

  // Duplicate scan detection
  if (shipment.tracking_status === "Dispatched" && shipment.shopify_fulfilled) {
    appendOpsActivityLog({
      staff_id: auth.session.user.id,
      staff_name: auth.session.user.full_name,
      is_system: false,
      order_id: shipment.order_id || null,
      order_number: shipment.order_number || null,
      action: "Duplicate dispatch scan blocked",
      previous_value: "dispatched",
      updated_value: "dispatched",
      platform: "kc_workspace",
      shipment_ref: barcode,
      status: "failure",
      error_message: `Barcode ${barcode} was already dispatched and fulfilled.`,
    });
    return NextResponse.json(
      {
        ok: false,
        duplicate: true,
        error: `Duplicate scan: ${barcode} is already confirmed as dispatched.`,
        shipment: { ...shipment, label_base64: undefined },
      },
      { status: 409 }
    );
  }

  let shopifyFulfilled = shipment.shopify_fulfilled;
  let shopifyError: string | null = null;

  if (shipment.order_id && !shopifyFulfilled) {
    try {
      await confirmAndFulfillShopifyOrder(auth.session, shipment.order_id, {
        tracking_company: "India Post",
        tracking_number: barcode,
        tracking_url: INDIAPOST_TRACKING_WEB_URL,
        notify_customer: body?.notify_customer !== false,
      });
      shopifyFulfilled = true;
      clearFailedShopifyFulfillRetry(shipment.order_id, barcode);
    } catch (err) {
      shopifyError =
        err instanceof Error ? err.message : "Shopify fulfillment update failed";
      recordFailedShopifyFulfillRetry({
        order_id: shipment.order_id,
        order_number: shipment.order_number || shipment.order_id,
        barcode_no: barcode,
        tracking_url: INDIAPOST_TRACKING_WEB_URL,
        error_message: shopifyError,
      });
    }
  }

  updateIndiaPostShipmentTracking(barcode, "Dispatched");
  saveIndiaPostShipment({
    ...shipment,
    shopify_fulfilled: shopifyFulfilled,
    tracking_status: "Dispatched",
    last_tracked_at: new Date().toISOString(),
  });

  if (shipment.order_id) {
    transitionOpsOrderStatus({
      order_id: shipment.order_id,
      order_number: shipment.order_number,
      new_status: "dispatched",
      staff_id: auth.session.user.id,
      staff_name: auth.session.user.full_name,
      platform: "kc_workspace",
      shipment_ref: barcode,
      note: shopifyFulfilled
        ? `Dispatched via Barcode Station (${barcode}) & Shopify fulfilled.`
        : `Physical dispatch confirmed (${barcode}); Shopify fulfillment queued for retry.`,
    });
  }

  return NextResponse.json({
    ok: true,
    duplicate: false,
    barcode_no: barcode,
    shopify_fulfilled: shopifyFulfilled,
    shopify_error: shopifyError,
    shipment: {
      ...shipment,
      shopify_fulfilled: shopifyFulfilled,
      tracking_status: "Dispatched",
      label_base64: undefined,
    },
  });
}
