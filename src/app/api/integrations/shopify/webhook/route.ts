import { NextResponse } from "next/server";
import { isDevFixtureMode } from "@/lib/data-repository";
import {
  mapShopifyFulfillmentStatus,
  mapShopifyPaymentStatus,
  verifyShopifyWebhookSignature,
} from "@/lib/integrations/shopify";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getIstBusinessDate } from "@/lib/timezone";

export async function POST(request: Request) {
  const rawBody = await request.text();
  const hmacHeader = request.headers.get("x-shopify-hmac-sha256");
  const topic = request.headers.get("x-shopify-topic") || "orders/updated";
  const eventId = request.headers.get("x-shopify-webhook-id");
  let secret = process.env.SHOPIFY_WEBHOOK_SECRET || "";
  if (!secret && isDevFixtureMode()) {
    const { readDevState } = await import("@/lib/dev-fixtures");
    const s = readDevState().shopifySecrets;
    secret = s.webhook_secret || s.client_secret || "";
  } else if (!secret) {
    const adminLookup = createSupabaseAdminClient();
    const { data: secData } = await adminLookup
      ?.from("application_settings")
      .select("value")
      .eq("key", "shopify_secrets")
      .maybeSingle() || { data: null };
    const secVal = (secData?.value || {}) as Record<string, string>;
    secret = secVal.webhook_secret || secVal.client_secret || "";
  }

  const signatureValid = secret
    ? verifyShopifyWebhookSignature(rawBody, hmacHeader, secret)
    : false;

  if (!signatureValid) {
    return NextResponse.json({ error: "Invalid Shopify HMAC signature" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const gid = payload.admin_graphql_api_id
    ? String(payload.admin_graphql_api_id)
    : `gid://shopify/Order/${String(payload.id || "")}`;

  if (isDevFixtureMode()) {
    const { readDevState, writeDevState, newUuid } = await import("@/lib/dev-fixtures");
    const state = readDevState();
    const nowIso = new Date().toISOString();

    if (eventId && state.webhookEvents.some((w) => w.external_event_id === eventId)) {
      return NextResponse.json({ ok: true, deduplicated: true });
    }

    state.webhookEvents.unshift({
      id: newUuid(),
      provider: "shopify",
      external_event_id: eventId,
      topic,
      signature_valid: true,
      payload: { order_number: payload.name, topic },
      processed: true,
      error_message: null,
      received_at: nowIso,
      processed_at: nowIso,
    });

    const idx = state.orders.findIndex((o) => o.shopify_order_id === gid);
    if (idx >= 0) {
      state.orders[idx] = {
        ...state.orders[idx],
        shopify_payment_status: mapShopifyPaymentStatus(
          String(payload.financial_status || state.orders[idx].shopify_payment_status)
        ),
        shopify_fulfillment_status: mapShopifyFulfillmentStatus(
          String(payload.fulfillment_status || state.orders[idx].shopify_fulfillment_status)
        ),
        is_cancelled: Boolean(payload.cancelled_at),
        cancelled_at: payload.cancelled_at ? String(payload.cancelled_at) : null,
        updated_at: nowIso,
      };
    }

    writeDevState(state);
    return NextResponse.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return NextResponse.json({ error: "Database unavailable" }, { status: 500 });

  await admin.from("webhook_events").upsert(
    {
      provider: "shopify",
      external_event_id: eventId,
      topic,
      signature_valid: true,
      payload,
      processed: true,
      processed_at: new Date().toISOString(),
    },
    { onConflict: "provider,external_event_id" }
  );

  const createdIso = String(payload.created_at || new Date().toISOString());
  const customer = (payload.customer || {}) as Record<string, unknown>;
  await admin.from("orders").upsert(
    {
      shopify_order_id: gid,
      shopify_order_number: String(payload.name || "#SHOPIFY"),
      shopify_created_at: createdIso,
      business_date: getIstBusinessDate(createdIso),
      customer_name:
        [customer.first_name, customer.last_name].filter(Boolean).join(" ") || "Customer",
      customer_email: customer.email ? String(customer.email) : null,
      customer_phone: customer.phone ? String(customer.phone) : null,
      currency: String(payload.currency || "INR"),
      total_amount: Number(payload.total_price || 0),
      shopify_payment_status: mapShopifyPaymentStatus(String(payload.financial_status || "pending")),
      shopify_fulfillment_status: mapShopifyFulfillmentStatus(
        String(payload.fulfillment_status || "unfulfilled")
      ),
      is_cancelled: Boolean(payload.cancelled_at),
      cancelled_at: payload.cancelled_at ? String(payload.cancelled_at) : null,
      due_at: new Date(new Date(createdIso).getTime() + 24 * 3600000).toISOString(),
    },
    { onConflict: "shopify_order_id" }
  );

  return NextResponse.json({ ok: true });
}
