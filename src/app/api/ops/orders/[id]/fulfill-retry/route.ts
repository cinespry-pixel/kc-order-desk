import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { confirmAndFulfillShopifyOrder } from "@/lib/data-repository";
import { INDIAPOST_TRACKING_WEB_URL } from "@/lib/integrations/indiapost";
import {
  appendOpsActivityLog,
  clearFailedShopifyFulfillRetry,
  recordFailedShopifyFulfillRetry,
  transitionOpsOrderStatus,
} from "@/lib/ops-store";

/**
 * Retries ONLY the Shopify fulfillment update for an ALREADY-booked India Post shipment.
 * Never creates a duplicate India Post booking.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  // Managing Director is strictly read-only
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const body = (await request.json().catch(() => null)) as {
    barcode_no?: string;
    order_number?: string;
    notify_customer?: boolean;
  } | null;

  if (!body?.barcode_no) {
    return jsonError("Existing India Post barcode_no is required.", 400);
  }

  try {
    await confirmAndFulfillShopifyOrder(auth.session, id, {
      tracking_company: "India Post",
      tracking_number: body.barcode_no,
      tracking_url: INDIAPOST_TRACKING_WEB_URL,
      notify_customer: body.notify_customer !== false,
    });

    clearFailedShopifyFulfillRetry(id, body.barcode_no);
    transitionOpsOrderStatus({
      order_id: id,
      order_number: body.order_number,
      new_status: "dispatched",
      staff_id: auth.session.user.id,
      staff_name: auth.session.user.full_name,
      platform: "kc_workspace",
      shipment_ref: body.barcode_no,
      note: "Retried Shopify fulfillment successfully without re-booking India Post.",
    });

    return NextResponse.json({ ok: true, barcode_no: body.barcode_no });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Shopify fulfillment retry failed";
    recordFailedShopifyFulfillRetry({
      order_id: id,
      order_number: body.order_number || id,
      barcode_no: body.barcode_no,
      tracking_url: INDIAPOST_TRACKING_WEB_URL,
      error_message: msg,
    });
    appendOpsActivityLog({
      staff_id: auth.session.user.id,
      staff_name: auth.session.user.full_name,
      is_system: false,
      order_id: id,
      order_number: body.order_number || null,
      action: "Retry Shopify fulfillment",
      previous_value: null,
      updated_value: null,
      platform: "kc_workspace",
      shipment_ref: body.barcode_no,
      status: "failure",
      error_message: msg,
    });
    return jsonError(msg, 400);
  }
}
