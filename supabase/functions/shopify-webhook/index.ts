// Supabase Edge Function: shopify-webhook
// Verifies X-Shopify-Hmac-Sha256 and performs idempotent order upserts.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function verifyHmac(rawBody: string, hmacHeader: string | null, secret: string): Promise<boolean> {
  if (!hmacHeader || !secret) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(rawBody));
  const computed = btoa(String.fromCharCode(...new Uint8Array(sig)));
  return computed === hmacHeader;
}

Deno.serve(async (req) => {
  const rawBody = await req.text();
  const secret = Deno.env.get("SHOPIFY_WEBHOOK_SECRET") ?? "";
  const hmac = req.headers.get("x-shopify-hmac-sha256");

  if (!(await verifyHmac(rawBody, hmac, secret))) {
    return new Response(JSON.stringify({ error: "Invalid HMAC signature" }), { status: 401 });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );
  const payload = JSON.parse(rawBody);
  const eventId = req.headers.get("x-shopify-webhook-id");
  const topic = req.headers.get("x-shopify-topic") ?? "orders/updated";

  await supabase.from("webhook_events").upsert(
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

  const gid = payload.admin_graphql_api_id ?? `gid://shopify/Order/${payload.id}`;
  const createdIso = payload.created_at ?? new Date().toISOString();
  const istDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(createdIso));

  await supabase.from("orders").upsert(
    {
      shopify_order_id: gid,
      shopify_order_number: payload.name ?? `#${payload.order_number}`,
      shopify_created_at: createdIso,
      business_date: istDate,
      customer_name:
        [payload.customer?.first_name, payload.customer?.last_name].filter(Boolean).join(" ") ||
        "Customer",
      customer_email: payload.customer?.email ?? null,
      customer_phone: payload.customer?.phone ?? null,
      currency: payload.currency ?? "INR",
      total_amount: Number(payload.total_price ?? 0),
      shopify_payment_status: String(payload.financial_status ?? "pending").toLowerCase(),
      shopify_fulfillment_status:
        payload.fulfillment_status === "partial"
          ? "partial"
          : String(payload.fulfillment_status ?? "unfulfilled").toLowerCase(),
      is_cancelled: Boolean(payload.cancelled_at),
      cancelled_at: payload.cancelled_at ?? null,
      due_at: new Date(new Date(createdIso).getTime() + 86400000).toISOString(),
    },
    { onConflict: "shopify_order_id" }
  );

  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json" },
  });
});
