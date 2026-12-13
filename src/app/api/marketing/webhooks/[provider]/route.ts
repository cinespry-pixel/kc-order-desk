import { NextResponse } from "next/server";
import { verifyShopifyWebhookSignature } from "@/lib/integrations/shopify";
import { verifyWhatsAppWebhookSignature } from "@/lib/integrations/whatsapp";
import { redactSensitiveFields } from "@/lib/marketing/providers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expected = process.env.WHATSAPP_VERIFY_TOKEN || process.env.META_VERIFY_TOKEN;

  if (
    (provider === "whatsapp" || provider === "instagram" || provider === "facebook") &&
    mode === "subscribe" &&
    expected &&
    token === expected &&
    challenge
  ) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Webhook verification failed" }, { status: 403 });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ provider: string }> }
) {
  const { provider } = await context.params;
  const rawBody = await request.text();

  if (provider === "whatsapp" || provider === "instagram" || provider === "facebook") {
    const sig = request.headers.get("x-hub-signature-256");
    const secret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET || "";
    if (!secret || !verifyWhatsAppWebhookSignature(rawBody, sig, secret)) {
      return NextResponse.json({ error: "Invalid Meta webhook signature" }, { status: 401 });
    }
  } else if (provider === "shopify") {
    const hmac = request.headers.get("x-shopify-hmac-sha256");
    const secret = process.env.SHOPIFY_WEBHOOK_SECRET || process.env.SHOPIFY_CLIENT_SECRET || "";
    if (!secret || !verifyShopifyWebhookSignature(rawBody, hmac, secret)) {
      return NextResponse.json({ error: "Invalid Shopify webhook HMAC" }, { status: 401 });
    }
  }

  let parsedPayload: Record<string, unknown> = {};
  try {
    parsedPayload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    parsedPayload = { raw: rawBody.slice(0, 500) };
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    await admin.from("marketing_api_logs").insert({
      correlation_id: `wh_${Date.now()}`,
      category: "webhook",
      provider,
      endpoint: `/api/marketing/webhooks/${provider}`,
      method: "POST",
      status_code: 200,
      duration_ms: 12,
      request_payload: redactSensitiveFields(parsedPayload),
      response_payload: { received: true },
      status: "ok",
    });
  }

  return NextResponse.json({ ok: true, provider });
}
