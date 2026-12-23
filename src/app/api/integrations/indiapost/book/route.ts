import crypto from "crypto";
import { NextResponse } from "next/server";
import { jsonError, requireApiSession } from "@/lib/api-helpers";
import { confirmAndFulfillShopifyOrder } from "@/lib/data-repository";
import {
  bookUnifiedDomesticArticle,
  INDIAPOST_TRACKING_WEB_URL,
  type IndiaPostDomesticArticleInput,
} from "@/lib/integrations/indiapost";
import {
  getIndiaPostConfig,
  saveIndiaPostShipment,
} from "@/lib/integrations/indiapost-store";
import {
  appendOpsActivityLog,
  checkAndReserveIdempotencyKey,
  clearFailedShopifyFulfillRetry,
  getActiveOrderLock,
  recordFailedShopifyFulfillRetry,
  transitionOpsOrderStatus,
} from "@/lib/ops-store";

export async function POST(request: Request) {
  // Managing Director is strictly read-only — cannot book shipments
  const auth = await requireApiSession([
    "team_lead",
    "ecommerce_manager",
    "staff",
  ]);
  if (!auth.ok) return auth.response;

  const body = (await request.json().catch(() => null)) as
    | (IndiaPostDomesticArticleInput & {
        order_id?: string;
        order_number?: string;
        auto_fulfill_shopify?: boolean;
        confirm_dispatch_now?: boolean;
        weight_confirmed?: boolean;
        idempotency_key?: string;
        platform?: "kc_workspace" | "shopify_admin";
      })
    | null;

  if (!body) {
    return jsonError("Invalid booking payload.", 400);
  }
  const platform = body.platform === "shopify_admin" ? "shopify_admin" : "kc_workspace";

  // Concurrent processing lock check
  if (body.order_id) {
    const activeLock = getActiveOrderLock(body.order_id);
    if (activeLock && activeLock.staff_id !== auth.session.user.id) {
      return jsonError(`Currently being processed by ${activeLock.staff_name}.`, 423);
    }
  }

  // Server-side idempotency to prevent duplicate India Post bookings
  if (body.order_id && body.idempotency_key) {
    const reserved = checkAndReserveIdempotencyKey(body.order_id, body.idempotency_key);
    if (!reserved) {
      return jsonError(
        "Duplicate booking prevented: this booking request was already submitted.",
        409
      );
    }
  }
  if (
    !body.receiver_name ||
    !body.receiver_add_line_1 ||
    !body.receiver_city ||
    !body.receiver_state ||
    !body.receiver_pincode ||
    !body.receiver_mobile_no
  ) {
    return jsonError(
      "Receiver name, address line 1, city, state, 6-digit PIN code, and mobile number are required.",
      400
    );
  }

  try {
    const config = getIndiaPostConfig();
    const bookingRes = await bookUnifiedDomesticArticle(config, {
      article_type: body.article_type,
      physical_weight: Number(body.physical_weight || config.default_weight_grams || 500),
      length: body.length,
      breadth_diameter: body.breadth_diameter,
      height: body.height,
      receiver_name: body.receiver_name,
      receiver_mobile_no: body.receiver_mobile_no,
      receiver_add_line_1: body.receiver_add_line_1,
      receiver_add_line_2: body.receiver_add_line_2,
      receiver_city: body.receiver_city,
      receiver_state: body.receiver_state,
      receiver_pincode: body.receiver_pincode,
      destination_office_id: body.destination_office_id,
      codr_cod: body.codr_cod,
      value_for_codr_cod: body.value_for_codr_cod,
      value_of_insurance: body.value_of_insurance,
      ack: body.ack,
      otp: body.otp,
      pickup_or_dropoff: body.pickup_or_dropoff,
    });

    const barcode = bookingRes.barcode_no || bookingRes.booking?.valid_articles?.[0]?.barcode_no;
    if (!barcode) {
      return jsonError(
        bookingRes.message || "India Post did not return a barcode number.",
        422
      );
    }

    const tariffAmount =
      bookingRes.booking?.valid_articles?.[0]?.calculated_tariff ??
      bookingRes.booking?.summary?.total_tariff_amount;

    const labelSuccess = Boolean(bookingRes.label?.success && bookingRes.label?.data);

    let shopifyFulfilled = false;
    let shopifyFulfillError: string | null = null;
    if (body.order_id) {
      transitionOpsOrderStatus({
        order_id: body.order_id,
        order_number: body.order_number,
        new_status: "indiapost_booked",
        staff_id: auth.session.user.id,
        staff_name: auth.session.user.full_name,
        platform,
        shipment_ref: barcode,
        note: `India Post shipment booked (${barcode}).`,
      });
    }

    if (body.confirm_dispatch_now && body.order_id) {
      // ONLY fulfill Shopify when physical dispatch/handover is explicitly confirmed!
      try {
        await confirmAndFulfillShopifyOrder(auth.session, body.order_id, {
          tracking_company: "India Post",
          tracking_number: barcode,
          tracking_url: INDIAPOST_TRACKING_WEB_URL,
          notify_customer: true,
        });
        shopifyFulfilled = true;
        clearFailedShopifyFulfillRetry(body.order_id, barcode);
        transitionOpsOrderStatus({
          order_id: body.order_id,
          order_number: body.order_number,
          new_status: "dispatched",
          staff_id: auth.session.user.id,
          staff_name: auth.session.user.full_name,
          platform,
          shipment_ref: barcode,
          note: "Shopify fulfillment updated with India Post tracking.",
        });
      } catch (err) {
        shopifyFulfillError =
          err instanceof Error ? err.message : "Shopify fulfillment update failed";
        recordFailedShopifyFulfillRetry({
          order_id: body.order_id,
          order_number: body.order_number || body.order_id,
          barcode_no: barcode,
          tracking_url: INDIAPOST_TRACKING_WEB_URL,
          error_message: shopifyFulfillError,
        });
        appendOpsActivityLog({
          staff_id: auth.session.user.id,
          staff_name: auth.session.user.full_name,
          is_system: false,
          order_id: body.order_id,
          order_number: body.order_number || null,
          action: "Shopify fulfillment update failed after India Post booking",
          previous_value: null,
          updated_value: null,
          platform,
          shipment_ref: barcode,
          status: "failure",
          error_message: shopifyFulfillError,
        });
      }
    }

    const saved = saveIndiaPostShipment({
      id: crypto.randomUUID(),
      order_id: body.order_id,
      order_number: body.order_number,
      barcode_no: barcode,
      article_type: body.article_type || config.default_article_type || "SP_INLAND_PARCEL",
      receiver_name: body.receiver_name,
      receiver_city: body.receiver_city,
      receiver_pincode: body.receiver_pincode,
      receiver_mobile_no: body.receiver_mobile_no,
      physical_weight: Number(body.physical_weight || config.default_weight_grams || 500),
      calculated_tariff: tariffAmount,
      currency: bookingRes.booking?.valid_articles?.[0]?.currency || "INR",
      cod_amount: Number(body.value_for_codr_cod || 0),
      batch_id: bookingRes.booking?.batch_id,
      correlation_id: bookingRes.booking?.correlation_id,
      label_available: labelSuccess,
      label_file_name: bookingRes.label?.file_name || `${barcode}.pdf`,
      label_base64: labelSuccess ? bookingRes.label?.data : undefined,
      shopify_fulfilled: shopifyFulfilled,
      tracking_status: "Booked",
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      shipment: saved,
      label_available: labelSuccess,
      label_download_url: `/api/integrations/indiapost/shipments?barcode=${encodeURIComponent(
        barcode
      )}&download=pdf`,
      label_warning: labelSuccess
        ? null
        : "Booking succeeded! Label PDF was not returned — click 'Regenerate Label' instead of re-booking.",
      shopify_fulfilled: shopifyFulfilled,
      shopify_fulfill_error: shopifyFulfillError,
      raw_booking: {
        barcode_no: barcode,
        calculated_tariff: tariffAmount,
        batch_id: bookingRes.booking?.batch_id,
      },
    });
  } catch (err) {
    return jsonError(
      err instanceof Error ? err.message : "India Post booking failed",
      400
    );
  }
}
